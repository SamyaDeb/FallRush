//! Player cards (docs/28): ranks, missions and prizes on Solana, worked out by this program from finished matches.
//!
//! - **Play counts (rollup).** `submit_input` counts each player's movement inputs per round in `InputBuf::moved`;
//!   the director's mirror keeps how long each round ran; `WRITE_PLAY` copies both into the receipt's spare bytes.
//!   `finalize_match` refuses a completed on-chain match without them.
//! - **`SCORE` (Solana, permissionless).** Reads the committed `Match` and updates the card of each human. The `Match`
//!   marks who was counted, so a match counts once and nobody can leave out a bad one.
//! - **`CLAIM` (Solana).** Signed by the player's wallet (or its session key): a finished mission's prize becomes a mark
//!   on the card. Anyone may pay the fee, nobody else can claim.
//!
//! The rules are those of docs/22 (`tools/indexer/missions.ts`) and docs/23 (`ranks.ts`, `played.ts`); shared cases pin
//! them (`tools/cards/cases.json`). Ops share the `p6` entry point (codes from 20), so the interface file is unchanged.

use anchor_lang::prelude::*;
use solana_sha256_hasher::hashv;

use crate::econ;
use crate::errors::FallRushError;
use crate::p6::{acc, board_put, config, load_match, session_at, BoardEntry};
use crate::sim;
use crate::state::*;

pub const CARD_SEED: &[u8] = b"card";
pub const WEEK_SEED: &[u8] = b"week";

pub mod op {
    /// ER, permissionless: `[match (w), arena, input 0..11]`, after the match completed.
    pub const WRITE_PLAY: u8 = 20;
    /// Game authority, before the match starts: `[config, match (w)]`; the match gives no rank points.
    pub const MARK_UNRANKED: u8 = 21;
    /// Solana, any payer: `[card (w), wallet, system]`.
    pub const INIT_CARD: u8 = 22;
    /// Solana, permissionless: `[match (w), week board (w) or any, card (w)…]`.
    pub const SCORE: u8 = 23;
    /// Solana, the card's wallet or its session key; a = mission (0..=4, 16 = next week card): `[card (w), (st)]`.
    pub const CLAIM: u8 = 24;
    /// Solana, game authority, once per card and only until [`IMPORT_UNTIL`]: `[config, card (w)]`, data = [`Import`].
    pub const IMPORT: u8 = 25;
    /// Solana, any payer; a = week: `[week board (w), system]`.
    pub const OPEN_WEEK: u8 = 26;
    /// Solana, permissionless: `[week board (w), card…]`; puts each card's points of that week on the board.
    pub const SYNC_WEEK: u8 = 27;
}

// ------------------------------------------------------------------ play counts

/// Director phase of a running round (`rush_core::rules::director::phase::ROUND_ACTIVE`).
const ACTIVE: u8 = rush_core::rules::director::phase::ROUND_ACTIVE;
const M14: u64 = 0x3FFF;

/// Four 14-bit counters (one per round; a round has at most 4,500 ticks) in `InputBuf`'s 7 spare bytes.
pub fn moved_get(b: &[u8; 7], r: usize) -> u16 {
    let mut x = [0u8; 8];
    x[..7].copy_from_slice(b);
    (u64::from_le_bytes(x) >> (14 * r) & M14) as u16
}
pub fn moved_add(b: &mut [u8; 7], r: usize, by: i32) {
    let v = (moved_get(b, r) as i32 + by).clamp(0, M14 as i32) as u64;
    let mut x = [0u8; 8];
    x[..7].copy_from_slice(b);
    let n = u64::from_le_bytes(x) & !(M14 << (14 * r)) | v << (14 * r);
    b.copy_from_slice(&n.to_le_bytes()[..7]);
}
/// The round (0-based) whose inputs count now.
pub fn round_of(phase: u8, round: u8) -> Option<usize> {
    if phase == ACTIVE && round >= 1 && round as usize <= ROUNDS { Some(round as usize - 1) } else { None }
}

// The receipt's spare bytes (`Receipt::_reserved`): kept as raw bytes, so the `Match` layout is the same as before.
const R_VERSION: usize = 0;
const R_SCORED: usize = 2;
const R_START: usize = 4;
const R_TICKS: usize = 8;
const R_MOVED: usize = 16;
pub const PLAY_V1: u8 = 1;
fn r16(r: &Receipt, o: usize) -> u16 {
    u16::from_le_bytes([r._reserved[o], r._reserved[o + 1]])
}
fn w16(r: &mut Receipt, o: usize, v: u16) {
    r._reserved[o..o + 2].copy_from_slice(&v.to_le_bytes());
}
pub fn play_written(r: &Receipt) -> bool {
    r._reserved[R_VERSION] >= PLAY_V1
}
pub fn ticks(r: &Receipt, round: usize) -> u16 {
    r16(r, R_TICKS + 2 * round)
}
pub fn moved(r: &Receipt, slot: usize, round: usize) -> u16 {
    r16(r, R_MOVED + 8 * slot + 2 * round)
}
/// Called by the director's mirror on every phase change: how many ticks each round was active.
pub fn note_phase(r: &mut Receipt, phase: u8, round: u8, tick: u32) {
    let st = u32::from_le_bytes([r._reserved[R_START], r._reserved[R_START + 1], r._reserved[R_START + 2], r._reserved[R_START + 3]]);
    let set = |r: &mut Receipt, v: u32| r._reserved[R_START..R_START + 4].copy_from_slice(&v.to_le_bytes());
    if phase == ACTIVE {
        set(r, tick);
    } else if st != 0 && round >= 1 && round as usize <= ROUNDS {
        w16(r, R_TICKS + 2 * (round as usize - 1), tick.saturating_sub(st).min(u16::MAX as u32) as u16);
        set(r, 0);
    }
}
/// A completed match the program simulated from the first round needs its play counts before it leaves the rollup.
pub fn play_missing(m: &Match) -> bool {
    m.status == MatchStatus::Completed && sim::chain_all(m) && !play_written(&m.receipt)
}

// ------------------------------------------------------------------ one player's result

/// How far a player came: 0..=2 = out in round 1..=3, 3 = third, 4 = second, 5 = Crown.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Play {
    pub out: u8,
    pub rounds: u8,
    pub final_: bool,
    pub crown: bool,
    /// Really played at least round 1: moved for 10 % of the time, and for 3 s (or 10 %) of the last round that counts.
    pub ok: bool,
}

pub fn really_played(r: &Receipt, slot: usize, last_round: usize) -> bool {
    let (mut t, mut m) = (0u32, 0u32);
    let mut i = 0;
    while i < last_round {
        t += ticks(r, i) as u32;
        m += moved(r, slot, i) as u32;
        i += 1;
    }
    let (lt, lm) = (ticks(r, last_round - 1) as u32, moved(r, slot, last_round - 1) as u32);
    t > 0 && m * 10 >= t && (lm >= 90 || lm * 10 >= lt)
}

/// The last round this player really played, looking back from the round they went out in (0 = none).
pub fn last_played(r: &Receipt, slot: usize, end: usize) -> u8 {
    (1..=end).rev().find(|&e| really_played(r, slot, e)).unwrap_or(0) as u8
}

/// What counts: the real result, but never past the first round the player did not play. Somebody who leaves in round 3
/// keeps the rounds they reached (docs/23 §5; `outOf` in `tools/indexer/ranks.ts`).
pub fn play_of(m: &Match, s: usize) -> Play {
    let sl = &m.slots[s];
    let crown = m.champion_slot as usize == s;
    let out_early = sl.state == SLOT_ELIMINATED && sl.round <= 3;
    let final_ = crown || (m.current_round >= 4 && !out_early);
    let rounds = if crown { 4 } else if final_ { 3 } else { sl.round.saturating_sub(1).min(3) };
    let out = if crown {
        5
    } else if final_ {
        if m.receipt.placements[1] as usize == s { 4 } else { 3 }
    } else {
        rounds.min(2)
    };
    let end = (rounds as usize + 1).min(ROUNDS).min((m.current_round as usize).max(1));
    let last = last_played(&m.receipt, s, end);
    let out = if last >= 4 { out } else { out.min(last) };
    Play { out, rounds: rounds.min(out), final_: out >= 3, crown: out == 5, ok: last > 0 }
}

// ------------------------------------------------------------------ time (UTC days, Monday weeks, 4-week seasons)

pub const DAY: i64 = 86_400;
pub const WEEK: i64 = 7 * DAY;
/// Monday 1970-01-05, and Season 1's Monday (2027-01-11 00:00 UTC; before it: the pre-season, number 0).
pub const MONDAY0: i64 = 4 * DAY;
pub const SEASON1: i64 = 1_799_625_600;
/// Old progress can be brought over only until one week into Season 1. After that no key can add to a card by hand.
pub const IMPORT_UNTIL: i64 = SEASON1 + WEEK;
pub fn day_of(at: i64) -> u32 {
    at.div_euclid(DAY) as u32
}
pub fn week_of(at: i64) -> u32 {
    (at - MONDAY0).div_euclid(WEEK) as u32
}
pub fn season_of(at: i64) -> u32 {
    if at < SEASON1 { 0 } else { ((at - SEASON1) / (4 * WEEK)) as u32 + 1 }
}

// ------------------------------------------------------------------ rank points (docs/23 §4)

pub const TIER: i32 = 400;
pub const TOP_TIER: i32 = 5;
const RESULT: [i32; 6] = [10, 25, 40, 60, 75, 110];
const COST: [i32; 6] = [0, 5, 15, 25, 35, 45];
const LEFT: [i32; 6] = [0, 0, -15, -25, -35, -45];
pub fn tier_of(pts: i32) -> i32 {
    (pts / TIER).clamp(0, TOP_TIER)
}
/// The new total: `best` = the highest tier of the season, which is never lost.
pub fn award(pts: i32, best: i32, x: &Play, first_today: bool, outlasted: i32) -> i32 {
    let t = tier_of(pts) as usize;
    let d = if !x.ok {
        LEFT[t]
    } else {
        let r = RESULT[x.out.min(5) as usize];
        (if t == 0 { 2 * r } else { r - COST[t] }) + (if first_today && t <= 2 { 20 } else { 0 }) + (5 * outlasted).min(25)
    };
    (pts + d).max(best * TIER)
}

// ------------------------------------------------------------------ the card

#[zero_copy]
#[repr(C)]
pub struct DayRow {
    pub day: u32,
    pub m: u16,
    pub r: u16,
    pub h: u16,
    pub _pad: u16,
}
#[zero_copy]
#[repr(C)]
pub struct WeekRow {
    pub week: u32,
    pub gain: i32,
}

pub const STARTED: u8 = 1;
pub const IMPORTED: u8 = 2;

/// One per wallet, PDA `["card", wallet]`, 256 B with the discriminator.
#[account(zero_copy)]
#[repr(C)]
pub struct PlayerCard {
    pub wallet: Pubkey,
    /// `completed_at` of the newest match counted, and when the points last changed (ties: who was there first).
    pub last_at: i64,
    pub pts_at: i64,
    // ranks
    pub season: u32,
    pub pts: i32,
    pub season_matches: u32,
    pub season_crowns: u32,
    pub prev_season: u32,
    pub prev_pts: i32,
    pub rank_day: u32,
    // missions (lifetime)
    pub stamps: u32,
    pub matches: u32,
    pub rounds: u32,
    pub finals: u32,
    pub crowns: u32,
    /// Bit = mission (0..=4) already claimed; bit = item ([`item`]) owned.
    pub claimed: u32,
    pub owned: u32,
    pub cards_claimed: u32,
    pub socks: u32,
    /// The two newest days / weeks, so matches counted a little out of order still land where they belong.
    pub days: [DayRow; 2],
    pub weeks: [WeekRow; 2],
    /// The surprise draw of week card n at `(n - 1) % 8`, fixed by a match's VRF seed the moment the card fills up.
    pub roll: [u16; 8],
    /// What the one-time import brought over from the old server record (not provable from matches).
    pub imported_matches: u32,
    pub imported_owned: u32,
    pub best: u8,
    pub prev_best: u8,
    pub flags: u8,
    pub bump: u8,
    pub _pad: [u8; 4],
    pub _reserved: [u8; 64],
}
const _: () = assert!(core::mem::size_of::<PlayerCard>() == 248);

/// Item numbers = the order of `ITEMS` in `tools/indexer/missions.ts`.
pub mod item {
    pub const TITLE_FRESH: u8 = 0;
    pub const TITLE_FINALIST: u8 = 1;
    pub const PUFF_MINT: u8 = 6;
    pub const CONFETTI_STAR: u8 = 9;
    pub const TUMBLE: u8 = 11;
    pub const SOCK: u8 = 12;
    /// What a week card can hold.
    pub const SURPRISES: [u8; 7] = [2, 3, 4, 5, 7, 8, 10];
}
pub const STAMPS_PER_CARD: u32 = 5;
pub const WEEK_CARD: u64 = 16;

pub fn roll_of(seed: &[u8; 32], wallet: &Pubkey, n: u32) -> u16 {
    let h = hashv(&[b"fallrush-week-card", seed, wallet.as_ref(), &n.to_le_bytes()]).to_bytes();
    u16::from_le_bytes([h[0], h[1]])
}

impl PlayerCard {
    /// Brings the card to the season of a match: half the points stay, none from the pre-season.
    fn roll_season(&mut self, now: u32) {
        if self.flags & STARTED == 0 {
            self.flags |= STARTED;
            self.season = now;
        }
        while self.season < now {
            self.prev_season = self.season;
            self.prev_pts = self.pts;
            self.prev_best = self.best;
            self.pts = if self.season == 0 { 0 } else { self.pts / 2 };
            self.best = tier_of(self.pts) as u8;
            self.season_matches = 0;
            self.season_crowns = 0;
            // nothing left to halve: go straight to the season
            self.season = if self.pts == 0 { now } else { self.season + 1 };
        }
    }
    fn day_row(&mut self, d: u32) -> Option<&mut DayRow> {
        let i = if self.days[0].day == d { 0 } else if self.days[1].day == d { 1 } else {
            let old = (self.days[1].day < self.days[0].day) as usize;
            if d < self.days[old].day {
                return None;
            }
            self.days[old] = DayRow { day: d, m: 0, r: 0, h: 0, _pad: 0 };
            old
        };
        Some(&mut self.days[i])
    }
    fn week_row(&mut self, w: u32) -> Option<&mut WeekRow> {
        let i = if self.weeks[0].week == w { 0 } else if self.weeks[1].week == w { 1 } else {
            let old = (self.weeks[1].week < self.weeks[0].week) as usize;
            if w < self.weeks[old].week {
                return None;
            }
            self.weeks[old] = WeekRow { week: w, gain: 0 };
            old
        };
        Some(&mut self.weeks[i])
    }
    pub fn gain_of(&self, w: u32) -> i32 {
        self.weeks.iter().find(|x| x.week == w).map(|x| x.gain).unwrap_or(0)
    }

    /// One finished match. `friends` = another real player took part; `outlasted` = real players who went out earlier.
    pub fn score(&mut self, x: &Play, at: i64, ranked: bool, friends: bool, outlasted: i32, seed: &[u8; 32]) {
        let day = day_of(at);
        if x.ok {
            self.matches = self.matches.saturating_add(1);
            self.rounds = self.rounds.saturating_add(x.rounds as u32);
            self.finals = self.finals.saturating_add(x.final_ as u32);
            self.crowns = self.crowns.saturating_add(x.crown as u32);
            let mut stamps = 0;
            if let Some(d) = self.day_row(day) {
                let was = *d;
                d.m = d.m.saturating_add(1);
                d.r = d.r.saturating_add(x.rounds as u16);
                d.h = d.h.saturating_add(friends as u16);
                // today's missions: 2 matches, survive a round, play with another person
                stamps = (was.m < 2 && d.m >= 2) as u32 + (was.r < 1 && d.r >= 1) as u32 + (was.h < 1 && d.h >= 1) as u32;
            }
            for _ in 0..stamps {
                self.stamps = self.stamps.saturating_add(1);
                if self.stamps % STAMPS_PER_CARD == 0 {
                    let n = self.stamps / STAMPS_PER_CARD;
                    self.roll[(n as usize - 1) % 8] = roll_of(seed, &self.wallet, n);
                }
            }
        }
        let s = season_of(at);
        if ranked && (self.flags & STARTED == 0 || s >= self.season) {
            self.roll_season(s);
            let was = self.pts;
            self.pts = award(was, self.best as i32, x, day > self.rank_day, outlasted);
            if x.ok {
                self.rank_day = self.rank_day.max(day);
                self.season_matches += 1;
                self.season_crowns += x.crown as u32;
            }
            self.best = self.best.max(tier_of(self.pts) as u8);
            if self.pts != was {
                self.pts_at = at;
            }
            let gain = self.pts - was;
            if let Some(w) = self.week_row(week_of(at)) {
                w.gain = w.gain.saturating_add(gain);
            }
        }
        self.last_at = self.last_at.max(at);
    }

    /// A finished mission's prize: the item number, now owned.
    pub fn claim(&mut self, mission: u64) -> Result<u8> {
        let it = if mission == WEEK_CARD {
            let n = self.cards_claimed + 1;
            require!(self.stamps / STAMPS_PER_CARD >= n, FallRushError::NotEarned);
            let mut left = [0u8; 7];
            let mut k = 0;
            for i in item::SURPRISES {
                if self.owned >> i & 1 == 0 {
                    left[k] = i;
                    k += 1;
                }
            }
            self.cards_claimed = n;
            if k == 0 { item::SOCK } else { left[self.roll[(n as usize - 1) % 8] as usize % k] }
        } else {
            let (have, goal, it) = match mission {
                0 => (self.matches, 3, item::TITLE_FRESH),
                1 => (self.rounds, 1, item::PUFF_MINT),
                2 => (self.rounds, 5, item::CONFETTI_STAR),
                3 => (self.finals, 1, item::TITLE_FINALIST),
                4 => (self.matches, 1, item::TUMBLE),
                _ => return err!(FallRushError::NotEarned),
            };
            require!(self.claimed >> mission & 1 == 0, FallRushError::AlreadyClaimed);
            require!(have >= goal, FallRushError::NotEarned);
            self.claimed |= 1 << mission;
            it
        };
        if it == item::SOCK {
            self.socks += 1;
        }
        self.owned |= 1 << it;
        Ok(it)
    }

    /// The old server record, once. Little endian: matches u32, rounds u32, finals u16, crowns u16, stamps u16,
    /// cards claimed u16, claimed u32, owned u32, points u16 (pre-season only), best tier u8, socks u8,
    /// season Crowns u16, season matches u16. `a` = today and this week: points gained this week i32, then today's
    /// matches, rounds and matches with others (u8 each), and bit 0 of the last byte = today's first-match bonus is used.
    pub fn import(&mut self, d: &[u8; 32], a: u64, now: i64) -> Result<()> {
        require!(now < IMPORT_UNTIL, FallRushError::ImportClosed);
        require!(self.flags & IMPORTED == 0, FallRushError::AlreadyClaimed);
        let u16_ = |o: usize| u16::from_le_bytes([d[o], d[o + 1]]) as u32;
        let u32_ = |o: usize| u32::from_le_bytes([d[o], d[o + 1], d[o + 2], d[o + 3]]);
        self.flags |= IMPORTED;
        self.imported_matches = u32_(0);
        self.imported_owned = u32_(20);
        self.matches = self.matches.saturating_add(u32_(0));
        self.rounds = self.rounds.saturating_add(u32_(4));
        self.finals += u16_(8);
        self.crowns += u16_(10);
        self.stamps += u16_(12);
        self.cards_claimed += u16_(14);
        self.claimed |= u32_(16);
        self.owned |= u32_(20);
        self.socks += d[27] as u32;
        let full = self.stamps / STAMPS_PER_CARD;
        for n in self.cards_claimed + 1..=full.min(self.cards_claimed + 8) {
            self.roll[(n as usize - 1) % 8] = roll_of(&[0; 32], &self.wallet, n);
        }
        if season_of(now) == 0 {
            self.roll_season(0);
            self.pts = self.pts.saturating_add(u16_(24) as i32);
            self.best = self.best.max(d[26].min(TOP_TIER as u8)).max(tier_of(self.pts) as u8);
            self.season_crowns += u16_(28);
            self.season_matches += u16_(30);
            if let Some(w) = self.week_row(week_of(now)) {
                w.gain = w.gain.saturating_add(a as u32 as i32);
            }
        }
        let t = a.to_le_bytes();
        if t[4] > 0 {
            if let Some(x) = self.day_row(day_of(now)) {
                x.m = x.m.saturating_add(t[4] as u16);
                x.r = x.r.saturating_add(t[5] as u16);
                x.h = x.h.saturating_add(t[6] as u16);
            }
        }
        if t[7] & 1 == 1 {
            self.rank_day = self.rank_day.max(day_of(now));
        }
        Ok(())
    }
}

pub const WEEK_TOP: usize = 20;
/// The public top 20 of one Monday-to-Sunday week (points gained). Only matches completed in that week can change it.
#[account(zero_copy)]
#[repr(C)]
pub struct WeekBoard {
    pub week: u32,
    pub _pad: u32,
    pub starts_at: i64,
    pub ends_at: i64,
    pub top: [BoardEntry; WEEK_TOP],
}
const _: () = assert!(core::mem::size_of::<WeekBoard>() == 24 + 40 * WEEK_TOP);

// ------------------------------------------------------------------ ops

pub fn dispatch<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], o: u8, a: u64, data: [u8; 32]) -> Result<()> {
    match o {
        op::WRITE_PLAY => op_write_play(accs),
        op::MARK_UNRANKED => op_mark_unranked(signer, accs),
        op::INIT_CARD => op_init_card(signer, accs),
        op::SCORE => op_score(accs),
        op::CLAIM => op_claim(signer, accs, a),
        op::IMPORT => op_import(signer, accs, a, data),
        op::OPEN_WEEK => op_open_week(signer, accs, a),
        op::SYNC_WEEK => op_sync_week(accs),
        _ => err!(FallRushError::InvalidSlot),
    }
}

#[inline(never)]
fn op_write_play<'info>(accs: &'info [AccountInfo<'info>]) -> Result<()> {
    let mi = acc(accs, 0)?;
    let mut m = load_match(mi)?;
    let al = AccountLoader::<sim::Arena>::try_from(acc(accs, 1)?)?;
    let ar = al.load()?;
    keq!(ar.match_account, mi.key(), FallRushError::BadArenaState);
    require!(m.status == MatchStatus::Completed && sim::chain_all(&m), FallRushError::InvalidStatus);
    for s in 0..sim::N {
        let info = acc(accs, 2 + s)?;
        keq!(info.key(), ar.inputs[s], FallRushError::InvalidSlot);
        let ib = AccountLoader::<sim::InputBuf>::try_from(info)?;
        let ib = ib.load()?;
        for r in 0..ROUNDS {
            let v = if ar.human_mask >> s & 1 == 1 { moved_get(&ib.moved, r) } else { 0 };
            w16(&mut m.receipt, R_MOVED + 8 * s + 2 * r, v);
        }
    }
    m.receipt._reserved[R_VERSION] = PLAY_V1;
    m.exit(&crate::ID)
}

#[inline(never)]
fn op_mark_unranked<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>]) -> Result<()> {
    keq!(signer.key(), config(acc(accs, 0)?)?.game_authority, FallRushError::Unauthorized);
    let mut m = load_match(acc(accs, 1)?)?;
    // decided before anybody plays: a result can never be taken off the record afterwards
    require!(!sim::chain_final(&m) && m.current_round == 0, FallRushError::InvalidStatus);
    m.flags |= sim::MATCH_UNRANKED;
    m.exit(&crate::ID)
}

#[inline(never)]
fn op_init_card<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>]) -> Result<()> {
    let (card, w, system) = (acc(accs, 0)?, acc(accs, 1)?.key(), acc(accs, 2)?);
    let (k, bump) = econ::pda(&[CARD_SEED, w.as_ref()]);
    keq!(k, card.key(), FallRushError::Unauthorized);
    require!(card.owner != &crate::ID, FallRushError::AlreadyJoined);
    econ::create_pda(&signer.to_account_info(), card, system, &[CARD_SEED, w.as_ref(), &[bump]], 8 + core::mem::size_of::<PlayerCard>() as u64, &crate::ID)?;
    let mut d = card.try_borrow_mut_data()?;
    d[..8].copy_from_slice(PlayerCard::DISCRIMINATOR);
    let c: &mut PlayerCard = bytemuck::from_bytes_mut(&mut d[8..8 + core::mem::size_of::<PlayerCard>()]);
    c.wallet = w;
    c.bump = bump;
    Ok(())
}

#[inline(never)]
fn op_score<'info>(accs: &'info [AccountInfo<'info>]) -> Result<()> {
    let mi = acc(accs, 0)?;
    let mut m = load_match(mi)?; // owned by us again: back on Solana, final
    let r = &m.receipt;
    require!(
        m.status == MatchStatus::Completed && sim::chain_all(&m) && r.flags & econ::rflag::WRITTEN != 0 && play_written(r) && ticks(r, 0) > 0,
        FallRushError::ReceiptNotReady
    );
    let ranked = m.flags & sim::MATCH_UNRANKED == 0;
    let seed = if r.flags & econ::rflag::SEEDED != 0 { r.capsule_seed } else { m.vrf_seed };
    let mut plays = [Play::default(); 12];
    for s in 0..12 {
        if r.human_mask >> s & 1 == 1 {
            plays[s] = play_of(&m, s);
        }
    }
    let wi = acc(accs, 1)?;
    let board = if ranked && wi.owner == &crate::ID { Some(AccountLoader::<WeekBoard>::try_from(wi)?) } else { None };
    let mut scored = r16(&m.receipt, R_SCORED);
    for info in accs.iter().skip(2) {
        let l = AccountLoader::<PlayerCard>::try_from(info)?;
        let mut c = l.load_mut()?;
        let s = match (0..12).find(|&s| m.receipt.human_mask >> s & 1 == 1 && m.receipt.wallets[s] == c.wallet) {
            Some(s) => s,
            None => return err!(FallRushError::InvalidSlot),
        };
        if scored >> s & 1 == 1 {
            continue;
        }
        scored |= 1 << s;
        let x = plays[s];
        // (a wallet that sits in two seats is not its own friend)
        let others = || (0..12).filter(|&o| plays[o].ok && m.receipt.wallets[o] != c.wallet);
        let (friends, outlasted) = (others().count() > 0, others().filter(|&o| plays[o].out < x.out).count() as i32);
        c.score(&x, m.completed_at, ranked, friends, outlasted, &seed);
        if let Some(b) = &board {
            let mut b = b.load_mut()?;
            require!(b.week == week_of(m.completed_at), FallRushError::NotInSeason);
            let g = c.gain_of(b.week) as i64;
            board_put(&mut b.top, &c.wallet, g);
        }
    }
    w16(&mut m.receipt, R_SCORED, scored);
    m.exit(&crate::ID)
}

#[inline(never)]
fn op_claim<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], a: u64) -> Result<()> {
    let l = AccountLoader::<PlayerCard>::try_from(acc(accs, 0)?)?;
    let mut c = l.load_mut()?;
    econ::acts_for(&signer.key(), &c.wallet, session_at(accs, 1)?.as_ref())?;
    c.claim(a).map(|_| ())
}

#[inline(never)]
fn op_import<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], a: u64, data: [u8; 32]) -> Result<()> {
    keq!(signer.key(), config(acc(accs, 0)?)?.game_authority, FallRushError::Unauthorized);
    let l = AccountLoader::<PlayerCard>::try_from(acc(accs, 1)?)?;
    let mut c = l.load_mut()?;
    c.import(&data, a, Clock::get()?.unix_timestamp)
}

#[inline(never)]
fn op_open_week<'info>(signer: &Signer<'info>, accs: &'info [AccountInfo<'info>], a: u64) -> Result<()> {
    let (board, system) = (acc(accs, 0)?, acc(accs, 1)?);
    let week = a as u32;
    let cur = week_of(Clock::get()?.unix_timestamp);
    require!(a <= u32::MAX as u64 && (week + 1 == cur || week == cur || week == cur + 1), FallRushError::NotInSeason);
    let wb = week.to_le_bytes();
    let (k, bump) = econ::pda(&[WEEK_SEED, &wb]);
    keq!(k, board.key(), FallRushError::Unauthorized);
    require!(board.owner != &crate::ID, FallRushError::AlreadyJoined);
    econ::create_pda(&signer.to_account_info(), board, system, &[WEEK_SEED, &wb, &[bump]], 8 + core::mem::size_of::<WeekBoard>() as u64, &crate::ID)?;
    let mut d = board.try_borrow_mut_data()?;
    d[..8].copy_from_slice(WeekBoard::DISCRIMINATOR);
    let b: &mut WeekBoard = bytemuck::from_bytes_mut(&mut d[8..8 + core::mem::size_of::<WeekBoard>()]);
    b.week = week;
    b.starts_at = MONDAY0 + week as i64 * WEEK;
    b.ends_at = b.starts_at + WEEK;
    Ok(())
}

#[inline(never)]
fn op_sync_week<'info>(accs: &'info [AccountInfo<'info>]) -> Result<()> {
    let l = AccountLoader::<WeekBoard>::try_from(acc(accs, 0)?)?;
    let mut b = l.load_mut()?;
    for info in accs.iter().skip(1) {
        let c = AccountLoader::<PlayerCard>::try_from(info)?;
        let c = c.load()?;
        // a week older than the card remembers stays as it was written
        if c.weeks.iter().any(|x| x.week == b.week) {
            let g = c.gain_of(b.week) as i64;
            board_put(&mut b.top, &c.wallet, g);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn blank() -> Match {
        let mut data = Match::DISCRIMINATOR.to_vec();
        data.resize(8 + Match::INIT_SPACE, 0);
        let mut m = Match::try_deserialize(&mut &data[..]).unwrap();
        m.receipt = Receipt::default();
        m.status = MatchStatus::Completed;
        m.flags = sim::MATCH_SIM_STARTED;
        m.player_count = 12;
        m.current_round = 4;
        m
    }
    fn card(w: u8) -> PlayerCard {
        let mut c: PlayerCard = bytemuck::Zeroable::zeroed();
        c.wallet = Pubkey::new_from_array([w; 32]);
        c
    }

    #[test]
    fn counters_pack_four_rounds() {
        let mut b = [0u8; 7];
        for (r, n) in [(0usize, 4500), (1, 1), (2, 16383), (3, 777)] {
            for _ in 0..n {
                moved_add(&mut b, r, 1);
            }
        }
        moved_add(&mut b, 1, -1);
        moved_add(&mut b, 1, -1); // never below 0
        moved_add(&mut b, 2, 1); // never over the top
        assert_eq!([0, 1, 2, 3].map(|r| moved_get(&b, r)), [4500, 0, 16383, 777]);
    }

    #[test]
    fn round_lengths_from_phase_changes() {
        let mut r = Receipt::default();
        for (ph, round, tick) in [(5, 1, 90), (ACTIVE, 1, 200), (7, 1, 3200), (8, 1, 3380), (5, 2, 3600), (ACTIVE, 2, 3700), (7, 2, 5000), (ACTIVE, 4, 9000), (9, 4, 10500), (10, 4, 10600)] {
            note_phase(&mut r, ph, round, tick);
        }
        assert_eq!([0, 1, 2, 3].map(|i| ticks(&r, i)), [3000, 1300, 0, 1500]);
    }

    /// The server's own code counted these 900 matches (tools/cards/cases.ts): every card must come out the same.
    #[test]
    fn same_as_the_server() {
        let v: serde_json::Value = serde_json::from_str(include_str!("../../../tools/cards/cases.json")).unwrap();
        let mut cards: Vec<PlayerCard> = (0..9).map(|i| card(i as u8 + 1)).collect();
        let (mut top, mut n) = (0, 0);
        for (k, c) in v.as_array().unwrap().iter().enumerate() {
            let i = |x: &serde_json::Value| x.as_i64().unwrap();
            let mut m = blank();
            m.completed_at = i(&c["at"]);
            m.champion_slot = i(&c["champion"]) as u8;
            for s in 0..12 {
                let e = i(&c["elim"][s]) as u8;
                m.slots[s] = SlotResult { state: if e > 0 { SLOT_ELIMINATED } else { SLOT_ALIVE }, round: if e > 0 { e } else { 4 }, placement: 0, reason: 0 };
                m.receipt.placements[s] = i(&c["placements"][s]) as u8;
                if i(&c["wallets"][s]) >= 0 {
                    m.receipt.human_mask |= 1 << s;
                }
                for r in 0..4 {
                    w16(&mut m.receipt, R_MOVED + 8 * s + 2 * r, i(&c["moved"][s][r]) as u16);
                }
            }
            for r in 0..4 {
                w16(&mut m.receipt, R_TICKS + 2 * r, i(&c["ticks"][r]) as u16);
            }
            let hs: Vec<usize> = (0..12).filter(|&s| m.receipt.human_mask >> s & 1 == 1).collect();
            let ps: Vec<Play> = (0..12).map(|s| if hs.contains(&s) { play_of(&m, s) } else { Play::default() }).collect();
            for &s in &hs {
                let w = i(&c["wallets"][s]) as usize;
                let oth: Vec<usize> = hs.iter().copied().filter(|&o| o != s && ps[o].ok).collect();
                let o = oth.iter().filter(|&&o| ps[o].out < ps[s].out).count() as i32;
                cards[w].score(&ps[s], m.completed_at, c["ranked"].as_bool().unwrap(), !oth.is_empty(), o, &[7; 32]);
            }
            for w in c["want"].as_array().unwrap() {
                let x = &cards[i(&w["w"]) as usize];
                let lif = [x.matches, x.rounds, x.finals, x.crowns, x.stamps].map(|a| a as i64);
                assert_eq!(lif, ["m", "r", "f", "c", "stamps"].map(|a| i(&w[a])), "missions, match {k}, wallet {}", w["w"]);
                if i(&w["season"]) >= 0 {
                    let wk = x.weeks.iter().max_by_key(|q| q.week).unwrap().gain as i64;
                    let got = [x.pts as i64, x.best as i64, x.season as i64, wk, x.season_crowns as i64, x.season_matches as i64];
                    assert_eq!(got, ["pts", "best", "season", "gain", "crowns", "played"].map(|a| i(&w[a])), "ranks, match {k}, wallet {}", w["w"]);
                }
                top = top.max(x.pts);
                n += 1;
            }
        }
        assert!(n > 900 && top >= 2400, "cases reach every rank: {n} results, top {top}");
    }

    #[test]
    fn claims_once_and_only_when_earned() {
        let mut c = card(1);
        assert!(c.claim(4).is_err());
        let x = Play { out: 0, rounds: 0, final_: false, crown: false, ok: true };
        c.score(&x, SEASON1, true, false, 0, &[1; 32]);
        assert_eq!(c.claim(4).unwrap(), item::TUMBLE);
        assert!(c.claim(4).is_err() && c.claim(0).is_err() && c.claim(1).is_err() && c.claim(5).is_err() && c.claim(WEEK_CARD).is_err());
        // an idle match earns nothing
        let before = c.matches;
        c.score(&Play { ok: false, ..x }, SEASON1 + 1, true, false, 0, &[1; 32]);
        assert_eq!(c.matches, before);
        // full week cards: seven different surprises, then socks
        c.stamps = 5 * 9;
        let mut got: Vec<u8> = (0..9).map(|_| c.claim(WEEK_CARD).unwrap()).collect();
        assert!(c.claim(WEEK_CARD).is_err());
        assert_eq!(got.split_off(7), [item::SOCK, item::SOCK]);
        got.sort();
        assert_eq!(got, item::SURPRISES);
    }

    #[test]
    fn late_matches_land_on_their_own_day_and_week() {
        let win = Play { out: 2, rounds: 2, final_: false, crown: false, ok: true };
        let t = SEASON1 + WEEK + 10 * 3600;
        let (mut a, mut b) = (card(1), card(1));
        for at in [t - DAY, t, t + 60] { a.score(&win, at, true, false, 0, &[1; 32]); }
        for at in [t, t - DAY, t + 60] { b.score(&win, at, true, false, 0, &[1; 32]); }
        assert_eq!((a.stamps, a.matches), (b.stamps, b.matches));
        assert!(a.gain_of(week_of(t)) > 0 && b.gain_of(week_of(t - DAY)) > 0);
        // a match of a finished season never changes the new one
        let mut c = card(1);
        c.score(&win, SEASON1 + 1, true, false, 0, &[1; 32]);
        let p = c.pts;
        c.score(&win, SEASON1 - 1, true, false, 0, &[1; 32]);
        assert_eq!((c.pts, c.matches), (p, 2));
    }

    #[test]
    fn import_once_and_not_for_ever() {
        let mut d = [0u8; 32];
        d[0] = 9; d[4] = 3; d[12] = 11; d[14] = 1; d[16] = 1 << 4;
        d[20..24].copy_from_slice(&(1u32 << item::TUMBLE).to_le_bytes());
        d[24..26].copy_from_slice(&500u16.to_le_bytes());
        d[28..30].copy_from_slice(&2u16.to_le_bytes());
        d[30..32].copy_from_slice(&7u16.to_le_bytes());
        let a = u64::from_le_bytes([0xf1, 0xff, 0xff, 0xff, 1, 1, 0, 1]); // -15 points this week; today 1 match, 1 round
        let mut c = card(3);
        c.import(&d, a, SEASON1 - 5).unwrap();
        assert_eq!((c.season_crowns, c.season_matches, c.gain_of(week_of(SEASON1 - 5)), c.rank_day), (2, 7, -15, day_of(SEASON1 - 5)));
        assert_eq!(c.days.iter().find(|x| x.day == day_of(SEASON1 - 5)).map(|x| (x.m, x.r, x.h)), Some((1, 1, 0)));
        assert_eq!((c.matches, c.stamps, c.pts, c.best), (9, 11, 500, 1));
        assert!(c.import(&d, 0, SEASON1 - 4).is_err() && c.claim(4).is_err());
        assert!(c.claim(WEEK_CARD).is_ok() && c.claim(WEEK_CARD).is_err() && c.claim(0).is_ok());
        assert!(card(4).import(&d, 0, IMPORT_UNTIL).is_err());
        let x = Play { out: 0, rounds: 0, final_: false, crown: false, ok: true };
        c.score(&x, SEASON1 + 5, true, false, 0, &[1; 32]);
        assert_eq!((c.season, c.pts, c.prev_pts), (1, 40, 500), "pre-season points do not carry over");
    }
}
