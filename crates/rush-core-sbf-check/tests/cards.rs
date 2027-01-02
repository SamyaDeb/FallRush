//! Player cards (docs/28) on the real `fall_rush.so`: a whole 4-round match with a player who moves and one who does
//! not, play counts into the receipt, the finalize guard, scoring, claims by wallet and session key, import, boards.
//! Needs the v3 file and LiteSVM 0.18 (docs/26 "Checks"): `cargo test --release -p rush-core-sbf-check --test cards`.

use litesvm::LiteSVM;
use solana_sdk::account::Account;
use solana_sdk::hash::hashv;
use solana_sdk::instruction::{AccountMeta, Instruction};
use solana_sdk::message::Message;
use solana_sdk::pubkey::Pubkey;
use solana_sdk::signature::{Keypair, Signer};
use solana_sdk::transaction::Transaction;

const PID: Pubkey = Pubkey::from_str_const("4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4");
const SYS: Pubkey = Pubkey::from_str_const("11111111111111111111111111111111");
const SESSION: Pubkey = Pubkey::from_str_const("KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5");
const ARENA_ID: u8 = 7;
const M_STATUS: usize = 26;
const M_FLAGS: usize = 27;
const M_VRF: usize = 170;
const M_CHAMPION: usize = 294;
const R: usize = 295; // receipt
const R_MASK: usize = R + 4;
const R_WALLETS: usize = R + 209;
const R_PLACES: usize = R + 593;
const R_SPARE: usize = R + 801;
const M_DONE_AT: usize = R_SPARE + 288 + 16;
const ST_DEALT: u8 = 2;
const W_TICK: usize = 128;
const W_PHASE: usize = 138;
const W_ROUND: usize = 139;
const W_ROUND_PHASE: usize = 199;
const SEASON1: i64 = 1_799_625_600;

fn d8(pre: &str, name: &str) -> [u8; 8] {
    hashv(&[format!("{pre}:{name}").as_bytes()]).to_bytes()[..8].try_into().unwrap()
}
fn pda(seeds: &[&[u8]], prog: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(seeds, prog).0
}
fn w(k: Pubkey) -> AccountMeta {
    AccountMeta::new(k, false)
}
fn ro(k: Pubkey) -> AccountMeta {
    AccountMeta::new_readonly(k, false)
}
fn card_of(k: &Pubkey) -> Pubkey {
    pda(&[b"card", k.as_ref()], &PID)
}

struct T {
    svm: LiteSVM,
    auth: Keypair,
    arena: Pubkey,
    world: Pubkey,
    log: Pubkey,
    maps: [Pubkey; 5],
    inputs: [Pubkey; 12],
    m: Pubkey,
    slot: u64,
}

impl T {
    fn new() -> T {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let mut svm = LiteSVM::new();
        svm.add_program(PID, &std::fs::read(root.join("programs/target/deploy/fall_rush.so")).expect("cargo build-sbf first")).unwrap();
        let auth = Keypair::new();
        svm.airdrop(&auth.pubkey(), 100_000_000_000).unwrap();
        let mut cfg = d8("account", "GameConfig").to_vec();
        cfg.push(1);
        cfg.push(Pubkey::find_program_address(&[b"config"], &PID).1);
        cfg.extend_from_slice(auth.pubkey().as_ref());
        cfg.extend_from_slice(auth.pubkey().as_ref());
        cfg.extend_from_slice(&1u16.to_le_bytes());
        cfg.extend_from_slice(&[0u8; 32]);
        cfg.extend_from_slice(&1u16.to_le_bytes());
        cfg.extend_from_slice(&[0u8; 32]);
        cfg.push(0);
        cfg.extend_from_slice(&0u64.to_le_bytes());
        svm.set_account(pda(&[b"config"], &PID), Account { lamports: 10_000_000, data: cfg, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
        let arena = pda(&[b"arena", &[ARENA_ID]], &PID);
        let world = pda(&[b"world", arena.as_ref()], &PID);
        let log = pda(&[b"events", arena.as_ref()], &PID);
        // the real map blobs, each in its arena slot (deal map id 0..3, the lobby in slot 4)
        let maps: [Pubkey; 5] = core::array::from_fn(|_| Pubkey::new_unique());
        for stem in ["CrumbleShelf", "StarScramble", "GooTower", "BlockPartyDash", "Lobby"] {
            let blob = std::fs::read(root.join(format!("maps/{stem}.mapblob"))).unwrap();
            let id = rush_core::mapblob::MapView::new(&blob).unwrap().map_id();
            let k = if id < 4 { id as usize } else { 4 };
            let mut d = vec![0u8; 80];
            d[..8].copy_from_slice(b"FRMAPBLB");
            d[8..40].copy_from_slice(auth.pubkey().as_ref());
            d[40..44].copy_from_slice(&(blob.len() as u32).to_le_bytes());
            d[44] = 1;
            d[45] = id;
            d[48..80].copy_from_slice(&hashv(&[&blob]).to_bytes());
            d.extend_from_slice(&blob);
            svm.set_account(maps[k], Account { lamports: 1_000_000_000, data: d, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
        }
        let inputs: [Pubkey; 12] = core::array::from_fn(|s| pda(&[b"input", &[ARENA_ID], &[s as u8]], &PID));
        for (s, k) in inputs.iter().enumerate() {
            let mut d = vec![0u8; 8 + 240];
            d[..8].copy_from_slice(&d8("account", "InputBuf"));
            d[8..40].copy_from_slice(arena.as_ref());
            d[8 + 104] = s as u8;
            svm.set_account(*k, Account { lamports: 10_000_000, data: d, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
        }
        let mut ld = vec![0u8; 8 + 40 + 400 * 16];
        ld[..8].copy_from_slice(&d8("account", "EventLog"));
        ld[8..40].copy_from_slice(arena.as_ref());
        svm.set_account(log, Account { lamports: 100_000_000, data: ld, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
        let mut t = T { svm, auth, arena, world, log, maps, inputs, m: Pubkey::default(), slot: 1000 };
        t.svm.warp_to_slot(t.slot);
        t.m = t.create_match();
        t
    }

    fn send(&mut self, ixs: &[Instruction], signers: &[&Keypair]) -> Result<u64, String> {
        let mut lim = vec![2u8];
        lim.extend_from_slice(&1_400_000u32.to_le_bytes());
        let mut all = vec![Instruction { program_id: Pubkey::from_str_const("ComputeBudget111111111111111111111111111111"), accounts: vec![], data: lim }];
        all.extend_from_slice(ixs);
        let tx = Transaction::new(signers, Message::new(&all, Some(&signers[0].pubkey())), self.svm.latest_blockhash());
        let r = self.svm.send_transaction(tx).map(|m| m.compute_units_consumed).map_err(|e| format!("{:?} {}", e.err, e.meta.logs.join(" | ").chars().rev().take(400).collect::<String>().chars().rev().collect::<String>()));
        self.svm.expire_blockhash();
        r
    }

    fn create_match(&mut self) -> Pubkey {
        let id: [u8; 16] = Pubkey::new_unique().to_bytes()[..16].try_into().unwrap();
        let mut data = d8("global", "create_match").to_vec();
        data.extend_from_slice(&id);
        data.extend_from_slice(&[7u8; 32]);
        data.push(12);
        let m = pda(&[b"match", &id], &PID);
        let ix = Instruction { program_id: PID, accounts: vec![AccountMeta::new(self.auth.pubkey(), true), AccountMeta::new(pda(&[b"config"], &PID), false), AccountMeta::new(m, false), AccountMeta::new_readonly(SYS, false)], data };
        let a = self.auth.insecure_clone();
        self.send(&[ix], &[&a]).unwrap();
        m
    }

    /// Arena in LOBBY for `self.m`: real maps, the InputBufs, all bots, 1 part, 10 ms slots.
    fn write_arena(&mut self, status: u8) {
        let mut d = vec![0u8; 1432];
        d[..8].copy_from_slice(&d8("account", "Arena"));
        d[8..40].copy_from_slice(self.auth.pubkey().as_ref());
        d[40..72].copy_from_slice(self.m.as_ref());
        for (k, mk) in self.maps.iter().enumerate() {
            d[72 + 32 * k..104 + 32 * k].copy_from_slice(mk.as_ref());
        }
        for (s, ik) in self.inputs.iter().enumerate() {
            d[1000 + 32 * s..1032 + 32 * s].copy_from_slice(ik.as_ref());
        }
        d[1408] = ARENA_ID;
        d[1409] = status;
        d[1410] = 1; // parts
        d[1426] = 10; // slot_ms
        self.svm.set_account(self.arena, Account { lamports: 100_000_000, data: d, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
    }

    /// A WorldAcc left over from an earlier match: stale director phase / round / round phase (ENDED).
    fn write_stale_world(&mut self) {
        let mut d = vec![0u8; 2256];
        d[..8].copy_from_slice(&d8("account", "WorldAcc"));
        d[8..40].copy_from_slice(self.arena.as_ref());
        d[W_TICK..W_TICK + 4].copy_from_slice(&9000u32.to_le_bytes());
        d[W_PHASE] = 11;
        d[139] = 4;
        d[W_ROUND_PHASE] = 4; // ENDED
        self.svm.set_account(self.world, Account { lamports: 100_000_000, data: d, owner: PID, executable: false, rent_epoch: 0 }).unwrap();
    }

    fn patch_match(&mut self, f: impl FnOnce(&mut Vec<u8>)) {
        let mut a = self.svm.get_account(&self.m).unwrap();
        f(&mut a.data);
        self.svm.set_account(self.m, a).unwrap();
    }

    fn start_sim(&mut self) -> Result<u64, String> {
        let ix = Instruction {
            program_id: PID,
            accounts: vec![AccountMeta::new_readonly(self.auth.pubkey(), true), AccountMeta::new(self.arena, false), AccountMeta::new(self.world, false), AccountMeta::new(self.m, false), AccountMeta::new_readonly(self.maps[4], false)],
            data: d8("global", "start_sim").to_vec(),
        };
        let a = self.auth.insecure_clone();
        self.send(&[ix], &[&a])
    }

    /// One `crank(budget)` (permissionless: a stranger pays), 100 ms of rollup time later (always due).
    fn wtick(&self) -> u32 {
        let d = self.svm.get_account(&self.world).unwrap().data;
        u32::from_le_bytes(d[W_TICK..W_TICK + 4].try_into().unwrap())
    }

    fn crank(&mut self, payer: &Keypair) -> Result<u64, String> {
        self.slot += 10;
        self.svm.warp_to_slot(self.slot);
        let mut accounts = vec![AccountMeta::new(self.arena, false), AccountMeta::new(self.world, false), AccountMeta::new(self.log, false), AccountMeta::new(self.m, false)];
        accounts.extend(self.maps.iter().map(|k| AccountMeta::new_readonly(*k, false)));
        accounts.extend(self.inputs.iter().map(|k| AccountMeta::new_readonly(*k, false)));
        let mut data = d8("global", "crank").to_vec();
        data.extend_from_slice(&6000u32.to_le_bytes());
        self.send(&[Instruction { program_id: PID, accounts, data }], &[payer])
    }


    fn p6(&mut self, signer: &Keypair, o: u8, a: u64, d: [u8; 32], accs: Vec<AccountMeta>) -> Result<u64, String> {
        let mut data = d8("global", "p6").to_vec();
        data.push(o);
        data.extend_from_slice(&a.to_le_bytes());
        data.extend_from_slice(&0u64.to_le_bytes());
        data.extend_from_slice(&d);
        let mut accounts = vec![AccountMeta::new(signer.pubkey(), true)];
        accounts.extend(accs);
        self.send(&[Instruction { program_id: PID, accounts, data }], &[signer])
    }
    fn wallet(&mut self) -> Keypair {
        let k = Keypair::new();
        self.svm.airdrop(&k.pubkey(), 10_000_000_000).unwrap();
        k
    }
    fn wb(&self, off: usize) -> u8 {
        self.svm.get_account(&self.world).unwrap().data[off]
    }
    fn mdata(&self) -> Vec<u8> {
        self.svm.get_account(&self.m).unwrap().data
    }
    fn u16_at(&self, o: usize) -> u16 {
        let d = self.mdata();
        u16::from_le_bytes([d[o], d[o + 1]])
    }
    fn clock(&mut self, at: i64) {
        let mut c: solana_sdk::clock::Clock = self.svm.get_sysvar();
        c.unix_timestamp = at;
        self.svm.set_sysvar(&c);
    }
    /// A card field (offset after the discriminator).
    fn card_u32(&self, k: &Pubkey, off: usize) -> u32 {
        let d = self.svm.get_account(&card_of(k)).unwrap().data;
        u32::from_le_bytes(d[8 + off..12 + off].try_into().unwrap())
    }
}
const C_PTS: usize = 52;
const C_STAMPS: usize = 76;
const C_MATCHES: usize = 80;
const C_CLAIMED: usize = 96;
const C_OWNED: usize = 100;

#[test]
fn cards_from_a_whole_match() {
    let t0 = std::time::Instant::now();
    let mut t = T::new();
    let (mover, idler, stranger) = (t.wallet(), t.wallet(), t.wallet());
    t.write_arena(1);
    t.write_stale_world();
    // seats 0 (moves) and 3 (never moves)
    let mut a = t.svm.get_account(&t.arena).unwrap();
    for (s, k) in [(0usize, mover.pubkey()), (3, idler.pubkey())] {
        a.data[232 + 32 * s..264 + 32 * s].copy_from_slice(k.as_ref());
        a.data[616 + 32 * s..648 + 32 * s].copy_from_slice(k.as_ref());
        let mut ib = t.svm.get_account(&t.inputs[s]).unwrap();
        ib.data[40..72].copy_from_slice(k.as_ref());
        t.svm.set_account(t.inputs[s], ib).unwrap();
    }
    a.data[1412] = 0b1001;
    t.svm.set_account(t.arena, a).unwrap();
    t.patch_match(|d| { d[M_STATUS] = ST_DEALT; d[M_VRF..M_VRF + 32].copy_from_slice(&[9u8; 32]); });

    // unranked: the authority only
    let (auth, cfg, mk) = (t.auth.insecure_clone(), pda(&[b"config"], &PID), t.m);
    assert!(t.p6(&stranger, 21, 0, [0; 32], vec![ro(cfg), w(mk)]).unwrap_err().contains("Unauthorized"));
    let plain = t.svm.get_account(&mk).unwrap();
    t.p6(&auth, 21, 0, [0; 32], vec![ro(cfg), w(mk)]).unwrap();
    assert_eq!(t.mdata()[M_FLAGS] & 1, 1);
    t.svm.set_account(mk, plain).unwrap();

    t.start_sim().unwrap();
    assert!(t.p6(&auth, 21, 0, [0; 32], vec![ro(cfg), w(mk)]).unwrap_err().contains("InvalidStatus"), "not after the start");
    // the whole match; the mover sends a batch every 3 ticks, and every fourth batch twice
    let (mut latched, mut active, mut last, mut cranks, mut sent) = ([0u16; 4], [0u16; 4], u32::MAX, 0u32, 0u32);
    let mut input_cu = 0;
    while t.wb(W_PHASE) < 11 {
        let tick = t.wtick();
        if tick != last {
            let d = t.svm.get_account(&t.world).unwrap().data;
            if d[W_PHASE] == 6 && last != u32::MAX {
                let r = d[W_ROUND] as usize - 1;
                active[r] += 1;
                latched[r] += (d[192] & 1 == 1 && (d[144] | d[145]) != 0) as u16;
            }
            last = tick;
            if tick % 3 == 0 {
                let v = if tick % 2 == 0 { 100u8 } else { 0 }; // moves for half of the batches
                let mut data = d8("global", "submit_input").to_vec();
                data.push(0);
                data.extend_from_slice(&(tick + 2).to_le_bytes());
                data.extend_from_slice(&[v, v, 0, 1, v, v, 0, 1, v, v, 0, 1]);
                let ix = Instruction { program_id: PID, accounts: vec![AccountMeta::new_readonly(mover.pubkey(), true), w(t.inputs[0]), ro(t.world), ro(PID)], data };
                input_cu = input_cu.max(t.send(&[ix.clone()], &[&mover]).unwrap());
                sent += 1;
                if sent % 4 == 0 {
                    t.send(&[ix], &[&mover]).unwrap();
                }
            }
        }
        t.crank(&stranger).unwrap();
        cranks += 1;
        assert!(cranks < 80_000, "no end: phase {} round {} tick {}", t.wb(W_PHASE), t.wb(W_ROUND), t.wtick());
    }
    let d = t.mdata();
    assert_eq!(d[M_STATUS], 5);
    println!("match done: {} ticks, {cranks} cranks, {:?}; submit_input max {input_cu} CU", t.wtick(), t0.elapsed());

    // the result cannot leave the rollup without the play counts
    // (any executable stands in for the Magic program: the call gets past our checks, then the CPI fails)
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    t.svm.add_program(Pubkey::from_str_const("Magic11111111111111111111111111111111111111"), &std::fs::read(root.join("programs/target/deploy/fall_rush.so")).unwrap()).unwrap();
    let fin = |t: &mut T| {
        let ix = Instruction { program_id: PID, accounts: vec![AccountMeta::new(auth.pubkey(), true), ro(cfg), w(mk), ro(Pubkey::from_str_const("Magic11111111111111111111111111111111111111")), w(Pubkey::from_str_const("MagicContext1111111111111111111111111111111"))], data: d8("global", "finalize_match").to_vec() };
        t.send(&[ix], &[&auth]).unwrap_err()
    };
    let e = fin(&mut t);
    assert!(e.contains("PlayMissing"), "{e}");
    let mut accs = vec![w(mk), ro(t.arena)];
    accs.extend(t.inputs.iter().map(|k| ro(*k)));
    let cu = t.p6(&stranger, 20, 0, [0; 32], accs).unwrap();
    println!("WRITE_PLAY {cu} CU");
    assert!(!fin(&mut t).contains("PlayMissing"));
    for r in 0..4 {
        let (got, ticks) = (t.u16_at(R_SPARE + 16 + 2 * r), t.u16_at(R_SPARE + 8 + 2 * r));
        println!("round {}: moved {got} (latched {}), active {ticks} (seen {})", r + 1, latched[r], active[r]);
        assert!((got as i32 - latched[r] as i32).abs() <= 6 && (ticks as i32 - active[r] as i32).abs() <= 1 && ticks > 300);
        assert_eq!(t.u16_at(R_SPARE + 16 + 24 + 2 * r), 0, "the idle seat");
    }

    // what WRITE_RECEIPT adds (tested in econ.rs)
    let champion = d[M_CHAMPION];
    let keys = [(0usize, mover.pubkey()), (3, idler.pubkey())];
    let at = SEASON1 + 3600;
    t.patch_match(|d| {
        d[R] |= 1;
        d[R_MASK] = 0b1001;
        for (s, k) in keys {
            d[R_WALLETS + 32 * s..R_WALLETS + 32 + 32 * s].copy_from_slice(k.as_ref());
        }
        d[R_PLACES] = champion;
        d[M_DONE_AT..M_DONE_AT + 8].copy_from_slice(&at.to_le_bytes());
    });
    t.clock(at + 60);
    let week = ((at - 4 * 86_400) / (7 * 86_400)) as u32;
    let wb = pda(&[b"week", &week.to_le_bytes()], &PID);
    t.p6(&stranger, 26, week as u64, [0; 32], vec![w(wb), ro(SYS)]).unwrap();
    assert!(t.p6(&stranger, 26, week as u64 + 2, [0; 32], vec![w(pda(&[b"week", &(week + 2).to_le_bytes()], &PID)), ro(SYS)]).is_err());
    let (cm, ci) = (card_of(&mover.pubkey()), card_of(&idler.pubkey()));
    for (c, k) in [(cm, mover.pubkey()), (ci, idler.pubkey())] {
        t.p6(&stranger, 22, 0, [0; 32], vec![w(c), ro(k), ro(SYS)]).unwrap();
        assert!(t.p6(&stranger, 22, 0, [0; 32], vec![w(c), ro(k), ro(SYS)]).is_err(), "once");
    }
    let cs = card_of(&stranger.pubkey());
    t.p6(&stranger, 22, 0, [0; 32], vec![w(cs), ro(stranger.pubkey()), ro(SYS)]).unwrap();
    assert!(t.p6(&stranger, 23, 0, [0; 32], vec![w(mk), w(wb), w(cs)]).is_err(), "a card that was not in the match");
    assert!(t.p6(&mover, 24, 4, [0; 32], vec![w(cm)]).unwrap_err().contains("NotEarned"), "nothing counted yet");
    let cu = t.p6(&stranger, 23, 0, [0; 32], vec![w(mk), w(wb), w(cm), w(ci)]).unwrap();
    println!("SCORE, 2 cards: {cu} CU");
    let pts = t.card_u32(&mover.pubkey(), C_PTS);
    assert!(pts >= 40, "Bronze: double points and the first match of the day, got {pts}");
    assert_eq!((t.card_u32(&mover.pubkey(), C_MATCHES), t.card_u32(&idler.pubkey(), C_MATCHES), t.card_u32(&idler.pubkey(), C_PTS)), (1, 0, 0));
    let bd = t.svm.get_account(&wb).unwrap().data;
    assert!(bd[32..64] == *mover.pubkey().as_ref() && bd[64..72] == (pts as i64).to_le_bytes() && bd[72..104] == [0; 32], "only the mover is on the board");
    // the same match again changes nothing
    t.p6(&auth, 23, 0, [0; 32], vec![w(mk), w(wb), w(cm), w(ci)]).unwrap();
    assert_eq!((t.card_u32(&mover.pubkey(), C_PTS), t.card_u32(&mover.pubkey(), C_MATCHES)), (pts, 1));
    t.p6(&stranger, 27, 0, [0; 32], vec![w(wb), ro(cm), ro(ci)]).unwrap();
    assert_eq!(t.svm.get_account(&wb).unwrap().data, bd);

    // claims: nobody else, not even the game authority; the wallet, or its session key while it is valid
    for k in [&stranger, &auth, &idler] {
        assert!(t.p6(k, 24, 4, [0; 32], vec![w(cm)]).unwrap_err().contains("Unauthorized"));
    }
    let token = |t: &mut T, signer: &Pubkey, until: i64| {
        let k = pda(&[b"session_token_v2", PID.as_ref(), signer.as_ref(), mover.pubkey().as_ref()], &SESSION);
        let mut d = d8("account", "SessionTokenV2").to_vec();
        for x in [&mover.pubkey(), &PID, signer, &mover.pubkey()] {
            d.extend_from_slice(x.as_ref());
        }
        d.extend_from_slice(&until.to_le_bytes());
        t.svm.set_account(k, Account { lamports: 10_000_000, data: d, owner: SESSION, executable: false, rent_epoch: 0 }).unwrap();
        k
    };
    let sk = t.wallet();
    let st = token(&mut t, &sk.pubkey(), at);
    assert!(t.p6(&sk, 24, 4, [0; 32], vec![w(cm), ro(st)]).is_err(), "expired");
    let st = token(&mut t, &sk.pubkey(), at + 9999);
    let cu = t.p6(&sk, 24, 4, [0; 32], vec![w(cm), ro(st)]).unwrap();
    println!("CLAIM {cu} CU");
    assert_eq!((t.card_u32(&mover.pubkey(), C_OWNED), t.card_u32(&mover.pubkey(), C_CLAIMED)), (1 << 11, 1 << 4), "Tumble");
    assert!(t.p6(&mover, 24, 4, [0; 32], vec![w(cm)]).unwrap_err().contains("AlreadyClaimed"));
    assert!(t.p6(&mover, 24, 16, [0; 32], vec![w(cm)]).unwrap_err().contains("NotEarned"));

    // old progress: the authority, once, until a week into Season 1
    let mut im = [0u8; 32];
    im[0] = 4;
    im[12] = 5;
    assert!(t.p6(&stranger, 25, 0, im, vec![ro(cfg), w(cm)]).unwrap_err().contains("Unauthorized"));
    let s0 = t.card_u32(&mover.pubkey(), C_STAMPS);
    t.p6(&auth, 25, 0, im, vec![ro(cfg), w(cm)]).unwrap();
    assert_eq!((t.card_u32(&mover.pubkey(), C_MATCHES), t.card_u32(&mover.pubkey(), C_STAMPS)), (5, s0 + 5));
    assert!(t.p6(&auth, 25, 0, im, vec![ro(cfg), w(cm)]).unwrap_err().contains("AlreadyClaimed"));
    t.p6(&mover, 24, 16, [0; 32], vec![w(cm)]).unwrap();
    t.clock(SEASON1 + 7 * 86_400);
    assert!(t.p6(&auth, 25, 0, im, vec![ro(cfg), w(ci)]).unwrap_err().contains("ImportClosed"));
    println!("all in {:?}", t0.elapsed());
}
