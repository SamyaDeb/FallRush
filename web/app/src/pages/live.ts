// /live/:arena (docs/24 §4.10): watch a match on its map and bet on it, in the game's own look. The map is drawn from the
// WorldAcc subscription (rush_core.wasm decodes the same World the program steps), the odds come from the Rush Markets.
// Watching needs nothing. The guest wallet gets gas and chips only when somebody asks for chips or places a first bet.
import './lobby.css';
import './live.css';
import { api, ARENAS, ER_HTTP, accounts, subscribe, explorer, short, rush, PROGRAM } from '../lib/net';
import { decodeWorldAcc, decodeArena, decodeMatch, odds, DROPS, DROP_PRICE, MATCH_STATUS, TICKS_LINE } from '../lib/decode';
import { CoreWorld, ROUND_MAP } from '../lib/core';
import { LiveBoard, SHELL } from '../lib/board';
import { chainFor, ensureGuest, J, esc } from '../lib/chain';
import { icon, type IconName } from '../lib/icons';
import { restart } from '../lib/motion';
import { qrSvg } from '../lib/qr';
import { ic } from '../lobby/screens';

const DROP_ICON: IconName[] = ['bolt', 'tiles', 'ball', 'wind', 'ring'];
const DROP_SAYS = ['', 'More lids flip', 'Bumpers fall', 'A push of wind', 'The arms speed up'];
const STAKES = [10, 25, 50, 100, 250];
// the five markets: [tab, question, when it is open]
const MARKET: [string, string, string][] = [
  ['Crown', 'Who wins the Crown?', 'Open until the Final starts'],
  ['Final', 'Who wins the Final?', 'Open while the Final gets ready'],
  ['Round 1', 'Who gets through round 1?', 'Open before round 1 starts'],
  ['Round 2', 'Who gets through round 2?', 'Open between rounds 1 and 2'],
  ['Round 3', 'Who gets through round 3?', 'Open between rounds 2 and 3'],
];
const ORDER = [2, 3, 4, 1, 0];
const num = (n: number) => n.toLocaleString('en-US');
const dot = (s: number, big = false) => `<span class="v-dot ${big ? 'v-bigdot' : ''}" style="--c:${SHELL[s]}">${s + 1}</span>`;
const out = (href: string, t: string) => `<a class="l-a" target="_blank" rel="noopener" href="${href}">${t}</a>`;

export function live(root: HTMLElement, params: string[]) {
  let stop = false;
  const unsub: (() => void)[] = [];
  const top = document.getElementById('top')!, foot = document.getElementById('foot')!, title = document.title;
  top.style.display = foot.style.display = 'none'; document.title = 'Live bets, Fall Rush';
  root.innerHTML = `<div class="lb lv" id="lv"><div class="v-top"><a class="l-back" href="${__LOBBY__ ? '/' : 'https://fallrush.fun/'}" ${__LOBBY__ ? 'data-link' : ''} aria-label="Back to the lobby">${ic('back')}</a><h1 class="l-h2">Live bets</h1><div class="v-arenas" id="pick"></div><span class="l-sp"></span><div id="me" class="v-me"></div><button class="l-b2 v-qr" id="qr" aria-expanded="false">On my phone</button></div>
    <div class="v-body" id="v-body"><div class="l-p l-cut v-empty"><b class="l-h2" id="v-wait">Finding the arenas</b></div></div>
    <div class="l-p v-pop" id="qrbox" hidden></div><div id="v-toast" role="status"></div></div>`;
  const leave = () => { stop = true; unsub.forEach((f) => f()); top.style.display = foot.style.display = ''; document.title = title; };
  const say0 = (t: string, s: string) => { root.querySelector('#v-body')!.innerHTML = `<div class="l-p l-cut v-empty"><b class="l-h2">${t}</b><span class="l-s">${s}</span><button class="l-b2" id="again">Try again</button></div>`; (root.querySelector('#again') as HTMLElement).onclick = () => location.reload(); };
  (async () => {
    const s = await api('/status').catch(() => null);
    if (stop) return;
    // beta audit: only arenas (the Classic room server gs3 has no on-chain arena: it showed as a dead "arena 0" pill)
    const servers = (s?.servers ?? []).filter((x: any) => x.arena != null && !x.classic);
    const id = params[0] != null ? Number(params[0]) : servers.find((x: any) => x.inMatch || /^(rounds_1_3|onchain_match|start_sim|start_final|final|sealed_reveal)$/.test(x.keeper?.stage))?.arena ?? servers[0]?.arena ?? 2;
    const A = ARENAS[id];
    if (!A) return say0('No arena with that number', 'Open the live page from the lobby to see the arenas that are on.');
    root.querySelector('#pick')!.innerHTML = servers.length > 1 ? servers.map((x: any) => `<a class="l-p" href="/live/${Number(x.arena)}" data-link ${x.arena === id ? 'aria-current="page"' : ''}>Arena ${Number(x.arena)}</a>`).join('') : '';
    const qr = root.querySelector('#qr') as HTMLElement, qrbox = root.querySelector('#qrbox') as HTMLElement;
    qrbox.innerHTML = `<div class="v-code">${qrSvg(`${location.origin}/live/${id}`, 148)}</div><b class="l-h3">Scan to bet on your phone</b><span class="l-s">It opens arena ${id}. Your phone gets its own free chips.</span>`;
    qr.onclick = () => { qrbox.hidden = !qrbox.hidden; qr.setAttribute('aria-expanded', String(!qrbox.hidden)); };
    root.querySelector('#v-body')!.innerHTML = `
      <section class="v-map l-p l-cut"><div class="v-head"><div class="v-rounds" id="rounds">${ROUND_MAP.map((n, i) => `<span data-r="${i + 1}"><b>${i + 1}</b><i>${n}</i></span>`).join('')}</div><b class="l-h3" id="phase">Connecting</b></div>
        <div class="v-stage"><canvas id="cv" aria-label="Live map. Press a player to bet on it"></canvas></div>
        <div class="v-rank" id="rank" aria-label="The order right now"></div><p class="l-s v-tip" id="tip"></p></section>
      <section class="v-drops l-p l-cut"><div class="v-dh"><b class="l-h3">Chaos drops</b><span class="l-s" id="dropinfo">Only in the Final</span></div><div class="v-dl" id="drops"></div></section>
      <aside class="v-side"><div class="l-p l-cut v-bets"><div class="v-tabs" id="tabs" role="group" aria-label="What to bet on"></div>
          <div class="v-q"><b class="l-h2" id="q">Bets open with the next match</b><span class="l-s" id="qs">Pick a player, then press Bet.</span></div><div id="yourbet"></div>
          <div class="v-stake"><span class="l-s">Bet</span><div class="v-stakes" role="group" aria-label="Chips per bet">${STAKES.map((n) => `<button data-stk="${n}" aria-pressed="${n === STAKES[0]}">${n}</button>`).join('')}</div><span class="l-s">chips</span><input id="amt" type="hidden" value="${STAKES[0]}"></div>
          <div id="markets"></div><p class="l-s v-how">Everyone who picks right shares the whole pool. Nobody takes a cut.</p></div>
        <div class="l-p v-log"><b class="l-h3">What happened</b><div class="feed" id="feed"></div></div>
        <details class="l-p v-proof"><summary>Proof on Solana</summary><div id="classic"></div><div id="chip"></div></details></aside>
      <div class="v-sheet" id="sheet" hidden><div class="l-p l-cut v-card" role="dialog" aria-modal="true" aria-label="Bet on this player"><button class="l-x" id="sheetx" aria-label="Close">${ic('close')}</button><div id="sheetbody"></div></div></div>`;
    const $ = (q: string) => root.querySelector(q) as HTMLElement;
    // live board: the viewer's pick (follow / your bet) glows, the camera follows it, its moments buzz the phone
    const board = new LiveBoard($('#cv') as HTMLCanvasElement);
    let pick: number | null = null, sheetSlot: number | null = null;
    const pickKey = () => `fr-pick-${id}-${arena?.match ?? ''}`;
    const setPick = (s: number | null) => { pick = s; try { s == null ? localStorage.removeItem(pickKey()) : localStorage.setItem(pickKey(), String(s)); } catch { /* private mode */ } };
    const oddsOf = (m: any, sl: number) => odds({ pool: BigInt(m.pool), stake: m.stake.map((x: string) => BigInt(x)) } as any, sl);
    const oddsFor = (sl: number): string | null => {
      for (const m of (state?.markets ?? []) as any[]) {
        if (m.status !== 1 || (m.k === 0 && sealed?.open)) continue;
        const o = oddsOf(m, sl); if (o) return 'x' + o.toFixed(1);
      }
      return null;
    };
    let stake = STAKES[0], tab = -1, chosen = '', match0 = '';
    const setStake = (n: number) => { stake = n; ($('#amt') as HTMLInputElement).value = String(n); root.querySelectorAll<HTMLElement>('[data-stk]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.stk) === n))); };
    const closeSheet = () => { sheetSlot = null; $('#sheet').hidden = true; };
    const button = (k: number, sl: number) => root.querySelector(`#markets button[data-k="${k}"][data-o="${sl}"]`) as HTMLButtonElement | null;
    const isHuman = (sl: number) => ((humans >> sl) & 1) === 1;
    const renderSheet = () => {
      if (sheetSlot == null) return;
      const sl = sheetSlot, row = board.rank.find((r) => r.slot === sl), can = (k: number) => { const b = button(k, sl); return !!b && !b.disabled; }, ms = ((state?.markets ?? []) as any[]).filter((m) => m.status === 1).sort((a, b) => Number(can(b.k)) - Number(can(a.k)) || ORDER.indexOf(a.k) - ORDER.indexOf(b.k));
      const html = `<div class="v-who">${dot(sl, true)}<div class="l-col"><b class="l-h2">${isHuman(sl) ? 'Real player' : 'Bot'} ${sl + 1}</b><span class="l-s">${row ? `${row.state === 'out' ? 'Out' : row.state === 'q' || row.state === 'done' ? 'Through to the next round' : 'Still in'}${row.metric ? `, ${esc(row.metric)}` : ''}` : 'Not in this round'}</span></div><button class="l-b2" id="sfollow">${pick === sl ? 'Stop following' : 'Follow'}</button></div>
        <div class="v-stake"><span class="l-s">Bet</span><div class="v-stakes">${STAKES.map((n) => `<button data-stk="${n}" aria-pressed="${n === stake}">${n}</button>`).join('')}</div><span class="l-s">chips</span></div>
        ${ms.map((m) => { const open = can(m.k), o = oddsOf(m, sl); return `<div class="v-srow ${open ? '' : 'v-off'}"><span class="l-col"><b>${MARKET[m.k][1]}</b><span class="l-s">${open ? 'Open now' : marketOpen(state, m.k) ? 'One moment' : MARKET[m.k][2]}</span></span><b class="v-x">${o ? 'x' + o.toFixed(1) : ''}</b>${open ? `<button class="l-b1" data-sk="${m.k}">Bet</button>` : ic('lock', 20)}</div>`; }).join('') || '<p class="l-s">Bets open with the next match.</p>'}`;
      const el = $('#sheetbody'); if ((el as any)._h === html) return; (el as any)._h = html; el.innerHTML = html;
    };
    const openSheet = (sl: number) => { sheetSlot = sl; $('#sheet').hidden = false; renderSheet(); $('#sheetx').focus(); try { navigator.vibrate?.(8); } catch { /* */ } };
    $('#sheet').onclick = (e) => {
      const t = e.target as HTMLElement, b = t.closest('button');
      if (t === $('#sheet') || b?.id === 'sheetx') return closeSheet();
      if (!b || sheetSlot == null) return;
      if (b.id === 'sfollow') { setPick(pick === sheetSlot ? null : sheetSlot); renderSheet(); }
      else if (b.dataset.stk) { setStake(Number(b.dataset.stk)); renderSheet(); }
      else if (b.dataset.sk) { const mb = button(Number(b.dataset.sk), sheetSlot); if (mb && !mb.disabled) { mb.click(); closeSheet(); } }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (!qrbox.hidden) qr.click(); else if (sheetSlot != null) closeSheet(); };
    addEventListener('keydown', onKey); unsub.push(() => removeEventListener('keydown', onKey));
    ($('#cv') as HTMLCanvasElement).addEventListener('click', (e) => { const sl = board.hit(e.offsetX, e.offsetY); if (sl != null) openSheet(sl); });
    $('#rank').onclick = (e) => { const b = (e.target as HTMLElement).closest('[data-slot]') as HTMLElement | null; if (b) openSheet(Number(b.dataset.slot)); };
    $('.v-bets > .v-stake').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-stk]'); if (b) setStake(Number(b.dataset.stk)); };
    $('#tabs').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) { tab = Number(b.dataset.t); chosen = match0; drawTabs(); } };
    let rankAt = 0, rankWas = '';
    const renderRank = () => {
      const h = board.rank.filter((r) => r.state !== 'out').map((r, i) => `<button class="${pick === r.slot ? 'v-mine' : ''} ${r.state === 'q' || r.state === 'done' ? 'v-thru' : ''}" data-slot="${r.slot}">${dot(r.slot)}<span>${board.round >= 0 && board.round < 3 && !r.metric.startsWith('#') ? `${i + 1}. ` : ''}${esc(r.metric.replace('#', ''))}</span></button>`).join('');
      if (h !== rankWas) { rankWas = h; $('#rank').innerHTML = h; } // never rebuilt under a finger that is pressing it
      $('#tip').textContent = pick != null ? `You follow ${pick + 1}. Press any player to bet.` : 'Press a player on the map to bet.';
    };
    const moment = (sl: number, kind: string) => {
      if (sl !== pick) return;
      const pat: Record<string, number[]> = { qualified: [40, 60, 40, 60, 120], out: [220], star: [18], bonk: [30, 40, 30] };
      try { navigator.vibrate?.(pat[kind] ?? 20); } catch { /* */ }
      if (kind === 'qualified') toast(`Your pick, player ${sl + 1}, is through`, 'check');
      if (kind === 'out') toast(`Your pick, player ${sl + 1}, is out`, 'bolt');
    };
    const yourBet = (html: string) => { $('#yourbet').innerHTML = `<div class="v-your">${ic('check', 20)}<span>${html}</span></div>`; };
    let toastT = 0;
    const toast = (html: string, i: IconName) => { $('#v-toast').innerHTML = `<div class="l-p l-cut">${icon(i)}<span>${html}</span></div>`; clearTimeout(toastT); toastT = window.setTimeout(() => { const e = root.querySelector('#v-toast'); if (e) e.innerHTML = ''; }, 3600); };
    const feed = (t: string) => { const d = document.createElement('div'); d.innerHTML = `<time>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><span>${t}</span>`; $('#feed').prepend(d); while ($('#feed').children.length > 80) $('#feed').lastChild!.remove(); };
    const [cw, lobby, chainW] = await Promise.all([CoreWorld.create('CrumbleShelf'), CoreWorld.create('Lobby'),
      CoreWorld.createChain().catch(() => null)]); // fullchain: one handle whose map follows the World (lobby → the 4 round maps); null on a pre-fullchain wasm
    // a full on-chain match: a start_sim World (version 2), or the World itself in rounds 1–3 (hybrid: lobby until the Final)
    const allOnChain = (x: typeof wa) => !!x && (x.world[0] === 2 || (x.round >= 1 && x.round <= 3));
    let wa: ReturnType<typeof decodeWorldAcc> | null = null, humans = 0, lastPhase = '', bannerUntil = 0, banner = '', wsState = '';
    let state: any = null, arena: ReturnType<typeof decodeArena> | null = null, match: ReturnType<typeof decodeMatch> | null = null;
    if (stop) return; // beta audit: left the page during the awaits: never open the World socket (it reconnected forever)
    let off = () => {}, heard = 0;
    /** The World comes through a socket that only pushes changes, so it is also read once (an idle arena pushes nothing). */
    const tune = () => {
      off(); heard = Date.now(); off = subscribe(A.world, (d) => { heard = Date.now(); wa = decodeWorldAcc(d); }, (st) => { wsState = st; });
      accounts(ER_HTTP, [A.world]).then(([d]) => { const w = d && decodeWorldAcc(d); if (w && (!wa || w.tick !== wa.tick)) wa = w; }).catch(() => { /* the socket will fill it */ });
    };
    tune(); unsub.push(() => off());

    // ---- chips. Somebody who has some is ready at once; a new viewer asks for them, or gets them with the first bet
    let ready = false, getting: Promise<boolean> | null = null, trouble = '', meWas = '';
    const drawMe = () => {
      const h = getting ? '<span class="l-s">Getting your chips</span>' : trouble ? `<span class="l-s l-r" title="${esc(trouble)}">No chips yet</span><button class="l-b2" id="retry">Try again</button>` : state?.chips ? `${ic('bet', 22)}<b class="l-h2" id="v-chips">${num(Math.floor(Number(state.chips.balance) / 1e6))}</b><span class="l-s">chips</span>` : state ? '<button class="l-b2 v-get" id="retry">Get free chips</button>' : '';
      if (h === meWas) return; meWas = h; $('#me').innerHTML = h; const b = root.querySelector<HTMLElement>('#retry'); if (b) b.onclick = () => void need();
    };
    const need = (): Promise<boolean> => getting ??= (async () => {
      trouble = ''; queueMicrotask(drawMe);
      try { const g = await ensureGuest(() => {}, id); ready = !g.error; if (g.error) trouble = g.error; else { const st = await J(c.econ('state', '{}')).catch(() => null); if (st?.ok) state = st; if (g.note) { feed(esc(g.note)); toast(esc(g.note), 'chip'); } } }
      catch (e: any) { trouble = String(e?.message ?? e); }
      if (trouble) { toast('Your chips did not come. Try again.', 'bolt'); feed(`<span class="l-r">No chips:</span> ${esc(trouble.slice(0, 140))}`); }
      getting = null; if (!stop) drawMe(); return ready;
    })();
    let c: any;
    try { c = await chainFor(id); } catch { if (!stop) say0('The live page could not connect', 'The game\'s chain code did not load.'); return; }
    if (stop) return;

    // ---- chaos drops
    $('#drops').innerHTML = [1, 2, 3, 4].map((k) => `<button data-drop="${k}" title="${DROP_SAYS[k]}" disabled><span class="ring" style="--p:1"><span>${icon(DROP_ICON[k])}</span></span><span class="l-col"><b>${DROPS[k]}</b><span class="l-s">${DROP_PRICE[k]} chips</span></span></button>`).join('');
    $('#drops').onclick = async (e) => {
      const b = (e.target as HTMLElement).closest('button[data-drop]') as HTMLButtonElement | null;
      if (!b) return;
      b.disabled = true; const name = DROPS[Number(b.dataset.drop)];
      if (!ready && !(await need())) return;
      const r = await J(c.econ('drop', JSON.stringify({ kind: Number(b.dataset.drop) })));
      if (stop) return;
      feed(r.ok ? `<b>You</b> dropped <b>${name}</b>. ${out(explorer('tx', r.sig, true), 'Proof')}` : `<span class="l-r">Drop not taken:</span> ${esc(String(r.error).slice(0, 120))}`);
      if (r.ok) { restart(b.querySelector('.ring'), 'flash'); yourBet(`You dropped <b>${name}</b>`); } else { restart(b, 'shake'); toast('That drop did not go through. Your chips are safe.', 'bolt'); }
    };

    // ---- bets
    $('#markets').onclick = async (e) => {
      const b = (e.target as HTMLElement).closest('button[data-k]') as HTMLButtonElement | null;
      if (!b) return;
      const k = Number(b.dataset.k), o = Number(b.dataset.o), amt = stake; // what was picked when the button was pressed
      b.disabled = true; b.textContent = '…'; hold.add(b);
      const done = (ms: number) => setTimeout(() => { hold.delete(b); b.textContent = 'Bet'; paintMarkets(); }, ms);
      if (!ready) { toast('Getting your free chips first', 'chip'); if (!(await need())) return done(0); if (stop) return; if (!marketOpen(state, k)) { toast('This bet just closed. The next one opens soon.', 'bolt'); return done(0); } }
      if (k === 0 && sealed?.open) {
        // P6: the Champion market is sealed: the pick goes to the private book (MagicBlock TEE), the stake + a commitment
        // to the public rollup; nobody (not even us) can read the pick until the market closes
        if (!attested) { attested = true; J(c.econ('teeAttest', JSON.stringify({ base: '/chain/' }))).then((a) => { feed(a.ok ? 'This browser checked the private book that keeps secret bets' : `The private book was not checked: ${esc(String(a.error).slice(0, 80))}`); }).catch(() => {}); }
        const r = await J(c.econ('sealedBet', JSON.stringify({ outcome: o, amount: amt })));
        if (stop) return;
        feed(r.ok ? `<b>You</b> bet ${amt} in secret on the Crown. ${r.pick?.ok ? '' : 'Your browser opens this bet itself, so keep the page open. '}${out(explorer('tx', r.sig, true), 'Proof')}` : `<span class="l-r">Bet not taken:</span> ${esc(String(r.error).slice(0, 120))}`);
        if (r.ok) { setPick(o); yourBet(`<b>${amt} on player ${o + 1}</b> to win the Crown`); } else { restart(b, 'shake'); toast('That bet did not go through. Your chips are safe.', 'bolt'); }
        return done(1200);
      }
      const r = await J(c.econ('bet', JSON.stringify({ k, outcome: o, amount: amt })));
      if (stop) return;
      // beta audit: a confirmation timeout is not a refusal (the bet may have landed): say so and hold the button,
      // so nobody bets twice by accident
      const unsure = !r.ok && /unconfirmed/i.test(String(r.error));
      feed(r.ok ? `<b>You</b> bet ${amt} on player ${o + 1}: ${MARKET[k][1].toLowerCase()} ${out(explorer('tx', r.sig, true), 'Proof')}` : unsure ? 'Your bet was sent but not confirmed yet. Wait a moment before you bet again.' : `<span class="l-r">Bet not taken:</span> ${esc(String(r.error).slice(0, 120))}`);
      if (unsure) { toast('Bet sent, waiting for the answer', 'chip'); return done(6000); }
      if (r.ok) { setPick(o); yourBet(`<b>${amt} on player ${o + 1}</b>. ${MARKET[k][1]}`); } else { restart(b, 'shake'); toast('That bet did not go through. Your chips are safe.', 'bolt'); }
      done(1200);
    };
    // P7: the markets are built once per (market set, outcome set) and then updated in place, so the odds bars animate
    // and nothing jumps; the buttons keep the data-k / data-o hooks
    const hold = new Set<HTMLButtonElement>();
    let mSig = '', ms: any[] = [], slots: number[] = [], tabsWas = '';
    /** My sealed bets on this player: only this browser knows them. */
    const secret = (sl: number) => ((sealed?.mine ?? []) as any[]).filter((x) => x.saved?.outcome === sl && x.state < 2).reduce((a, x) => a + Number(x.amount) / 1e6, 0);
    const drawTabs = () => {
      const h = ORDER.slice(0, 3).concat(0, 1).filter((k) => ms.some((m) => m.k === k)).map((k) => { return `<button data-t="${k}" aria-pressed="${k === tab}" class="${marketOpen(state, k) ? 'v-open' : ''}">${MARKET[k][0]}</button>`; }).join('');
      if (h !== tabsWas) { tabsWas = h; $('#tabs').innerHTML = h; }
      root.querySelectorAll<HTMLElement>('#markets > [data-m]').forEach((e) => (e.hidden = Number(e.dataset.m) !== tab));
      const m = ms.find((x) => x.k === tab), open = !!m && marketOpen(state, tab); $('.v-bets').classList.toggle('v-none', !m); $('.v-bets').classList.toggle('v-over', !!m && m.status >= 2);
      $('#q').textContent = m ? MARKET[tab][1] : 'Bets open with the next match';
      const mine = m ? (m.mine ?? []).reduce((a: number, x: string) => a + Number(x) / 1e6, 0) : 0, hidden = tab === 0 ? Array.from({ length: 12 }, (_, i) => secret(i)).reduce((a, x) => a + x, 0) : 0;
      $('#qs').innerHTML = !m ? 'Watch this one, or come back in a minute.' : `<b class="${open ? 'l-g' : ''}">${open ? 'Open now' : m.status >= 2 ? 'Finished' : 'Closed'}</b> <span>${num(Number(BigInt(m.pool) / 1000000n))} chips in the pool${mine ? `, ${num(mine)} are yours` : ''}${hidden ? `, and ${num(hidden)} of yours in secret` : ''}. ${open || m.status >= 2 ? '' : MARKET[tab][2] + '.'}</span>`;
    };
    const paintMarkets = () => {
      const sig = ms.map((m) => m.k).join(',') + '|' + slots.join(',');
      if (sig !== mSig) {
        mSig = sig; hold.clear();
        $('#markets').innerHTML = ms.map((m) => `<div data-m="${m.k}"><p class="l-s v-sealed" data-sl hidden></p><div class="v-rows">${slots.map((sl) => `<div class="mrow" data-row="${sl}">${dot(sl)}<span class="l-col"><span class="v-nm">${isHuman(sl) ? 'Player' : 'Bot'}</span><span class="oddsbar"><i></i></span></span><b class="v-x"></b><button class="v-bet" data-k="${m.k}" data-o="${sl}" aria-label="Bet on player ${sl + 1}" disabled>Bet</button></div>`).join('')}</div></div>`).join('');
      }
      for (const m of ms) {
        const el = root.querySelector(`#markets > [data-m="${m.k}"]`) as HTMLElement | null;
        if (!el) continue;
        const open = marketOpen(state, m.k), pool = BigInt(m.pool);
        for (const row of el.querySelectorAll<HTMLElement>('.mrow')) {
          const sl = Number(row.dataset.row), st = BigInt(m.stake[sl] ?? '0'), o = oddsOf(m, sl), mine = Number(m.mine?.[sl] ?? 0) / 1e6 + (m.k === 0 ? secret(sl) : 0), won = m.status >= 2 && ((m.winners >> sl) & 1) === 1;
          (row.querySelector('.oddsbar i') as HTMLElement).style.width = pool > 0n ? `${Number((st * 1000n) / pool) / 10}%` : '0';
          (row.querySelector('.v-x') as HTMLElement).textContent = o ? 'x' + o.toFixed(1) : '';
          (row.querySelector('.v-nm') as HTMLElement).textContent = won ? 'Won' : mine ? `You: ${num(mine)}` : isHuman(sl) ? 'Player' : 'Bot';
          row.classList.toggle('win', won); row.classList.toggle('v-mine', mine > 0);
          const b = row.querySelector('button') as HTMLButtonElement; if (!hold.has(b)) b.disabled = !open;
        }
        if (m.k === 0) {
          const x = sealed?.escrow, sc = el.querySelector('[data-sl]') as HTMLElement, mine = (sealed?.mine ?? []) as any[]; sc.hidden = !x;
          if (x) sc.innerHTML = `${ic('lock', 18)}<span>${x.state >= 2 ? `The secret bets are open: ${x.nRevealed} of ${x.n}.` : `Nobody sees your pick until the Final starts. ${mine.length ? '' : x.n === 1 ? '1 secret bet so far.' : x.n ? `${x.n} secret bets so far.` : ''}`}${mine.length && x.state === 1 ? ' Keep this page open.' : ''}</span>`;
        }
      }
      drawTabs();
    };
    /** The tab follows the bets that are open, until the viewer picks one; the next match starts over. */
    const follow = () => { if (chosen === match0 && chosen && ms.some((m) => m.k === tab)) return; tab = ORDER.find((k) => ms.some((m) => m.k === k) && marketOpen(state, k)) ?? (ms.some((m) => m.k === tab && m.status === 1) ? tab : 0); };

    let prevBets = -1, prevDrops = -1, sealed: any = null, attested = false, selfRevealAt = 0, wasSealedOpen = false, auto = false;
    let ended = '', pollN = 0, holes = 0, fails = 0, st: any = s;
    const poll = async () => {
      try {
        const now = await J(c.econ('state', '{}')), sl = await J(c.econ('sealedState', '{}')).catch(() => null);
        if (stop) return;
        // the public rollup sometimes answers one read with nothing: keep what is on the screen, unless it stays away
        if (!now?.ok || !now.world) throw new Error('no answer');
        const hole = (state && ((state.chips && !now.chips) || now.markets.some((m: any, i: number) => m.status < 0 && state.markets[i]?.status >= 0) || (sealed?.escrow && !sl?.escrow)));
        if (hole && holes++ < 4) throw new Error('a read came back empty'); holes = 0; state = now; sealed = sl;
        // a socket can go quiet without closing: the map would stand still while the match goes on
        if (wa && now.world && now.world.tick !== wa.tick && Date.now() - heard > 6000) tune();
        if (!auto) { auto = true; if (state?.chips) void need(); } // has chips from before: renew the session quietly
        if (sealed?.escrow) {
          if (wasSealedOpen && sealed.escrow.state >= 2) feed(`The secret bets were opened: ${sealed.escrow.nRevealed} of ${sealed.escrow.n}`);
          wasSealedOpen = sealed.escrow.state === 1;
          // commit-reveal fallback: if my pick is still unrevealed a few seconds into the reveal window, reveal it myself
          const mineOpen = (sealed.mine ?? []).filter((x: any) => x.state === 0 && x.saved);
          if (sealed.escrow.state === 2 && mineOpen.length && Date.now() / 1000 > sealed.escrow.closedAt + 6 && Date.now() > selfRevealAt + 4000) {
            selfRevealAt = Date.now();
            const rv = await J(c.econ('sealedReveal', '{}'));
            if ((rv.revealed ?? []).some((x: any) => x.ok)) feed('Your browser opened your secret bet');
          }
        }
        // /status only every 4th poll (~10 s): it is the indexer's server list, not the live match state
        if (pollN++ % 4 === 3) st = await api('/status').catch(() => st);
        const sv = st?.servers?.find((x: any) => x.arena === id);
        const ad = (await accounts(ER_HTTP, [A.arena]))[0];
        if (!ad && arena) throw new Error('a read came back empty');
        arena = ad ? decodeArena(ad) : null;
        humans = arena?.humanMask ?? 0;
        const md = arena && arena.match !== '11111111111111111111111111111111' ? (await accounts(ER_HTTP, [arena.match]))[0] : null;
        if (stop) return;
        match = md ? decodeMatch(md) : null; match0 = arena?.match ?? '';
        if (pick == null) { try { const v = localStorage.getItem(pickKey()); if (v != null) pick = Number(v); } catch { /* */ } }
        const roundOn = !!wa && wa.round >= 1 && wa.round <= 4 && arena?.status === 2, full = roundOn && allOnChain(wa), finalOn = roundOn && wa!.round === 4;
        const rp = wa ? (wa.roundPhase < 3 ? 'Get ready' : wa.roundPhase === 3 ? 'RUSH!' : 'Round over') : '';
        // after the Final the server is still "in a match" for half a minute, and its own round counter says 1
        if (roundOn && wa!.round === 4 && wa!.roundPhase > 3) ended = match0; else if (sv && !sv.inMatch || (ended && match && match0 !== ended)) ended = '';
        const r = full || finalOn ? wa!.round : sv?.inMatch && !ended ? Number(sv.round) : 0;
        $('#phase').textContent = full || finalOn ? rp : sv?.inMatch && !ended ? (r ? 'On now' : 'Starting') : sv?.up ? 'Next match soon' : 'This arena is resting';
        $('#lv').classList.toggle('v-on', r > 0); root.querySelectorAll<HTMLElement>('#rounds > span').forEach((e) => { const n = Number(e.dataset.r); e.className = n === r ? 'v-now' : r && n < r ? 'v-past' : ''; });
        $('#classic').innerHTML = match ? `Match ${out(explorer('address', arena!.match, true), short(arena!.match))}: ${MATCH_STATUS[match.status]?.toLowerCase() ?? ''}` : 'No match account yet';
        const ph = `${r}-${finalOn || full ? wa?.roundPhase : ''}`;
        if (ph !== lastPhase) { if (r && ph.split('-')[0] !== lastPhase.split('-')[0]) feed(`Round ${r}: <b>${ROUND_MAP[r - 1]}</b>`); else if (!r && lastPhase) feed('The match is over'); lastPhase = ph; }
        // markets
        const all = (state.markets ?? []) as any[], nb = all.reduce((a, m) => a + (m.nBets ?? 0), 0);
        if (prevBets >= 0 && nb > prevBets) feed(nb - prevBets === 1 ? 'A new bet came in' : `${nb - prevBets} new bets came in`);
        prevBets = nb;
        slots = match ? match.slots.map((x, i) => (x === 1 || x === 2) && i < match!.players ? i : -1).filter((i) => i >= 0) : [];
        ms = all.filter((m) => m.status >= 1); follow(); paintMarkets(); renderSheet(); drawMe();
        const dq = state.drops;
        if (dq && prevDrops >= 0 && dq.count > prevDrops) { const b = dq.buys[dq.count - 1], who = b.by === state.wallet ? 'You' : 'Somebody'; banner = `${DROPS[b.kind]}!`; bannerUntil = Date.now() + 2500; if (who !== 'You') feed(`Somebody dropped <b>${DROPS[b.kind]}</b>`); toast(`${who} dropped ${DROPS[b.kind]}!`, DROP_ICON[b.kind] ?? 'bolt'); restart(root.querySelector(`button[data-drop="${b.kind}"] .ring`), 'flash'); }
        if (dq) prevDrops = dq.count;
        const why = dropOpen(state), cool = state.drops && state.drops.count > 0 && state.world ? Math.max(0, state.drops.lastTick + 150 - state.world.tick) / 150 : 0;
        root.querySelectorAll<HTMLButtonElement>('button[data-drop]').forEach((b) => { b.disabled = !!why || (Number(b.dataset.drop) === 4 && !sweeperOnSale(state)); (b.querySelector('.ring') as HTMLElement).style.setProperty('--p', (1 - cool).toFixed(3)); });
        $('.v-drops').classList.toggle('v-open', !why); const n = 3 - (state.drops?.count ?? 0);
        $('#dropinfo').textContent = why ?? `Open now, ${n} left. It hits everyone.`;
      } catch { if (!stop && !state && ++fails > 1) { $('#phase').textContent = 'No connection. Trying again'; } }
      // beta audit: ~14 rollup reads per poll: 2.5 s while visible, 30 s in a background tab (20 tabs hit the public RPC)
      if (!stop) setTimeout(poll, document.hidden ? 30_000 : 2500);
    };
    void poll();
    let chipAt = 0;
    const frame = () => {
      if (stop) return;
      if (wa) {
        const full = chainW && allOnChain(wa), w = full ? chainW! : wa.round === 4 ? cw : lobby;
        if (w.set(wa.world)) {
          board.draw(w, { dark: true, humans, pick, idle: !arena || arena.status !== 2 ? 'NEXT MATCH SOON' : undefined, odds: oddsFor, onMoment: moment, banner: Date.now() < bannerUntil ? banner : undefined });
          if (Date.now() - rankAt > 300) { rankAt = Date.now(); renderRank(); }
        }
        // beta audit: rebuilt at most twice a second (every frame made its links unclickable and cost battery)
        if (Date.now() - chipAt > 2000) { chipAt = Date.now(); const h = `The map is read from the account ${out(explorer('address', A.world, true), short(A.world))} on MagicBlock's rollup, step ${wa.tick}${wsState === 'live' ? '' : ' (connecting again)'}. The ${out(explorer('address', PROGRAM), 'Fall Rush program')} ${allOnChain(wa) ? 'works out every round' : 'works out the Final'}; ${TICKS_LINE}.`; if (($('.v-proof') as HTMLDetailsElement).open || !$('#chip').innerHTML) $('#chip').innerHTML = h; }
      }
      requestAnimationFrame(frame);
    };
    frame();
  })().catch((e) => { console.warn('[live]', e); if (!stop) say0('The live page could not open', 'Check your connection.'); });
  return leave;
}
// the program's windows, mirrored exactly from ChainEconomy.MarketOpen / DropOpen (C#); the program decides, the UI greys out
function marketOpen(st: any, k: number): boolean {
  const m = st?.match, w = st?.world, mk = st?.markets?.[k];
  if (!m || !mk || mk.status !== 1 || mk.match !== m.pda) return false;
  const final = (m.flags & 0x40) !== 0;
  // either flag = the arena runs this match's Final (0x40 hybrid start_final, 0x20 full start_sim), as ChainEconomy.ChainRuns
  const live = (m.flags & 0x60) !== 0 && w && w.round === 4 && w.roundPhase < 3;
  if (m.status >= 5) return false;
  if (k === 0) return !(m.round >= 4 || final) || !!live;
  if (k === 1) return !!live;
  const r = k - 1;
  return r === 1 ? m.round === 0 && m.status <= 2 : m.round === r - 1 && m.status === 4;
}
function dropOpen(st: any): string | null {
  const m = st.match, w = st.world, d = st.drops;
  if (!w || !m || (m.flags & 0x60) === 0 || w.round !== 4 || w.roundPhase !== 3) return 'Throw trouble into the Final. Opens when it starts.';
  if (d && d.count >= 3) return 'All 3 drops of this Final are used';
  if (d && d.count > 0 && w.tick < d.lastTick + 150) return `Ready again in ${Math.ceil((d.lastTick + 150 - w.tick) / 30)} s`;
  return null;
}
function sweeperOnSale(st: any) { return st.world && st.world.tick - st.world.roundStart >= 600; }
