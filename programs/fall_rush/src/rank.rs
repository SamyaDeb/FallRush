//! Ranks on Solana (docs/23 §9): one `PlayerRank` per wallet (`["rank", wallet]`) with the points, the best rank of the
//! season, Crowns, and the last matches line by line. Ops 17 and 18 of `p6`.
//!
//! `RECORD_RANK` reads a finished `Match` that is back on Solana. Who went out in which round, the places in the Final and
//! the Crown come from the match itself (the program computed them), and the points are worked out here, with the same
//! rules as `tools/indexer/ranks.ts` (`tests/rank_parity.rs` runs the same cases). One thing the program cannot see: whether
//! a player really played. The game authority says so (the last round each slot played), which is why it must sign.

use anchor_lang::prelude::*;

use crate::econ;
use crate::errors::FallRushError;
use crate::p6::{acc, config, load_match};
use crate::state::*;

pub const RANK_SEED: &[u8] = b"rank";
/// Season 1 starts Monday 2027-01-11 00:00 UTC; matches before it are the pre-season (0), which does not carry over.
pub const SEASON1_AT: i64 = 1_799_625_600;
pub const SEASON_S: i64 = 4 * 7 * 86_400;
pub const TIER: u32 = 400;
pub const LINES: usize = 8;

/// Results, worst to best; `LEFT` = never played, or left in round 1.
pub mod out {
    pub const R1: u8 = 0;
    pub const R2: u8 = 1;
    pub const R3: u8 = 2;
    pub const THIRD: u8 = 3;
    pub const SECOND: u8 = 4;
    pub const CROWN: u8 = 5;
    pub const LEFT: u8 = 255;
}
/// Round 1 pays 10, reaching round 2 another 15, round 3 15, the Final 20, 2nd place 15 (the Crown 50).
pub const RESULT: [i32; 6] = [10, 25, 40, 60, 75, 110];
pub const COST: [i32; 6] = [0, 5, 15, 25, 35, 45];
pub const LEFT_COST: [i32; 6] = [0, 0, 15, 25, 35, 45];
pub const DAILY: i32 = 20;

#[zero_copy]
#[repr(C)]
pub struct RankLine {
    pub match_account: Pubkey,
    pub at: i64,
    pub from: u32,
    pub to: u32,
    pub out: u8,
    pub outlasted: u8,
    pub _pad: [u8; 6],
}

#[account(zero_copy)]
#[repr(C)]
pub struct PlayerRank {
    pub wallet: Pubkey,
    pub points: u32,
    /// Points brought in when the account was made (earned before ranks were kept on Solana).
    pub seeded: u32,
    /// The last day (UTC, days since 1970) that gave the first-match bonus.
    pub day: u32,
    pub season: u16,
    pub crowns: u16,
    pub matches: u16,
    /// The best rank this season (0 Bronze … 5 Ace); it cannot be lost.
    pub best: u8,
    pub line_i: u8,
    pub _pad: [u8; 4],
    pub lines: [RankLine; LINES],
}

const _: () = assert!(core::mem::size_of::<RankLine>() == 56);
const _: () = assert!(core::mem::size_of::<PlayerRank>() == 56 + 56 * LINES);

pub fn tier_of(points: u32) -> u8 {
    (points / TIER).min(5) as u8
}
pub fn season_of(at: i64) -> u16 {
    if at < SEASON1_AT {
        0
    } else {
        ((at - SEASON1_AT) / SEASON_S + 1).min(u16::MAX as i64) as u16
    }
}

/// The new total after a result. `best` = the rank that cannot be lost.
pub fn award(points: u32, best: u8, o: u8, first_today: bool, outlasted: u32) -> u32 {
    let t = tier_of(points) as usize;
    let mut d = match o {
        out::LEFT => -LEFT_COST[t],
        _ if t == 0 => 2 * RESULT[o.min(5) as usize],
        _ => RESULT[o.min(5) as usize] - COST[t],
    };
    if o != out::LEFT {
        if first_today && t <= 2 {
            d += DAILY;
        }
        d += (5 * outlasted.min(5)) as i32;
    }
    (points as i64 + d as i64).max((best.min(5) as u32 * TIER) as i64) as u32
}

/// What counts: the real result, but never past the first round the player did not play (`last` = the last round played).
pub fn out_of(real: u8, last: u8) -> u8 {
    match last {
        0 => out::LEFT,
        1..=3 => real.min(last),
        _ => real,
    }
}

/// Half the points stay at a season's end (none of the pre-season's); the best rank starts again from there.
pub fn roll(p: &mut PlayerRank, now: u16) {
    while p.season < now {
        p.points = if p.season == 0 { 0 } else { p.points / 2 };
        p.best = tier_of(p.points);
        p.crowns = 0;
        p.matches = 0;
        p.season += 1;
        if p.points == 0 {
            p.season = now; // nothing left to halve
        }
    }
}

/// The result of one slot of a completed match.
fn real_out(m: &Match, s: usize) -> u8 {
    if m.champion_slot as usize == s {
        return out::CROWN;
    }
    let x = m.slots[s];
    if x.state == SLOT_ELIMINATED && (1..=3).contains(&x.round) {
        return x.round - 1;
    }
    if m.receipt.placements[1] as usize == s { out::SECOND } else { out::THIRD }
}

/// The best counted result of a wallet in this match (one wallet in two slots counts once), `None` = it did not play here.
fn result_of(m: &Match, last: &[u8], w: &Pubkey) -> Option<u8> {
    let mut best: Option<u8> = None;
    for s in 0..12 {
        if m.receipt.human_mask >> s & 1 == 0 || m.receipt.wallets[s] != *w {
            continue;
        }
        let o = out_of(real_out(m, s), last[s]);
        best = Some(match best {
            None | Some(out::LEFT) => o,
            Some(b) if o == out::LEFT => b,
            Some(b) => b.max(o),
        });
    }
    best
}

/// `INIT_RANK` (Solana, game authority; a = points to start with, b = the last bonus day | Crowns << 32 | matches << 48):
/// `[config, rank (w), wallet, system]`. Once per wallet.
#[inline(never)]
pub fn op_init<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], a: u64, b: u64) -> Result<()> {
    let cfg = config(acc(accs, 0)?)?;
    keq!(signer.key(), cfg.game_authority, FallRushError::Unauthorized);
    let (target, wallet, system) = (acc(accs, 1)?, acc(accs, 2)?, acc(accs, 3)?);
    require!(target.owner != &crate::ID, FallRushError::AlreadyJoined);
    require!(a <= 1_000_000, FallRushError::Overflow);
    let w = wallet.key();
    let (k, bump) = econ::pda(&[RANK_SEED, w.as_ref()]);
    keq!(k, target.key(), FallRushError::Unauthorized);
    econ::create_pda(&signer.to_account_info(), target, system, &[RANK_SEED, w.as_ref(), &[bump]], 8 + core::mem::size_of::<PlayerRank>() as u64, &crate::ID)?;
    target.try_borrow_mut_data()?[..8].copy_from_slice(PlayerRank::DISCRIMINATOR);
    let l = AccountLoader::<PlayerRank>::try_from(target)?;
    let mut p = l.load_mut()?;
    p.wallet = w;
    p.points = a as u32;
    p.seeded = a as u32;
    p.best = tier_of(p.points);
    p.day = b as u32;
    p.crowns = (b >> 32) as u16;
    p.matches = (b >> 48) as u16;
    p.season = season_of(Clock::get()?.unix_timestamp);
    Ok(())
}

/// `RECORD_RANK` (Solana, game authority; data[0..12] = the last round each slot really played, 0 = none):
/// `[config, match, player ranks (w)…]`. Safe to repeat: a match already in the record is skipped.
#[inline(never)]
pub fn op_record<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], data: [u8; 32]) -> Result<()> {
    let cfg = config(acc(accs, 0)?)?;
    keq!(signer.key(), cfg.game_authority, FallRushError::Unauthorized);
    let mi = acc(accs, 1)?;
    require!(mi.owner == &crate::ID, FallRushError::ReceiptNotReady); // undelegated: back on Solana
    let m = load_match(mi)?;
    require!(
        m.status == MatchStatus::Completed && m.receipt.flags & econ::rflag::WRITTEN != 0 && m.receipt.trust & econ::trust::ALL_PROGRAM != 0,
        FallRushError::ReceiptNotReady
    );
    let (mk, at, last) = (mi.key(), m.completed_at, &data[..12]);
    let (season, day) = (season_of(at), (at / 86_400) as u32);
    for info in accs.iter().skip(2) {
        let l = AccountLoader::<PlayerRank>::try_from(info)?;
        let mut p = l.load_mut()?;
        if p.lines.iter().any(|x| x.match_account == mk) {
            continue;
        }
        let i = p.line_i as usize % LINES; // the oldest line
        require!(p.lines[i].at == 0 || at > p.lines[i].at, FallRushError::AlreadyRecorded);
        let w = p.wallet;
        let Some(o) = result_of(&m, last, &w) else { return err!(FallRushError::Unauthorized) };
        roll(&mut p, season);
        // real players who went out in an earlier round (or place), each wallet once
        let mut beaten = 0u32;
        if o != out::LEFT {
            for s in 0..12 {
                let x = m.receipt.wallets[s];
                if m.receipt.human_mask >> s & 1 == 0 || x == w || (0..s).any(|k| m.receipt.human_mask >> k & 1 == 1 && m.receipt.wallets[k] == x) {
                    continue;
                }
                if matches!(result_of(&m, last, &x), Some(y) if y != out::LEFT && y < o) {
                    beaten += 1;
                }
            }
        }
        let from = p.points;
        let to = award(from, p.best, o, p.day != day, beaten);
        p.points = to;
        p.best = p.best.max(tier_of(to));
        if o != out::LEFT {
            p.day = day;
            p.matches = p.matches.saturating_add(1);
        }
        if o == out::CROWN {
            p.crowns = p.crowns.saturating_add(1);
        }
        p.lines[i] = RankLine { match_account: mk, at, from, to, out: o, outlasted: beaten as u8, _pad: [0; 6] };
        p.line_i = ((i + 1) % LINES) as u8;
    }
    Ok(())
}
