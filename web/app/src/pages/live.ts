// /live/:arena (docs/24 §4.2): watch a match on its map, follow a player, and throw chaos into the Final, in the game's own
// look. The map is drawn from the WorldAcc subscription (rush_core.wasm decodes the same World the program steps).
// Watching needs nothing. The guest wallet is set up only when somebody presses a chaos drop.
import './lobby.css';
import './live.css';
import { api, ARENAS, ER_HTTP, accounts, subscribe, explorer, short, PROGRAM } from '../lib/net';
import { decodeWorldAcc, decodeArena, decodeMatch, DROPS, MATCH_STATUS, TICKS_LINE } from '../lib/decode';
import { CoreWorld, ROUND_MAP } from '../lib/core';
import { LiveBoard, SHELL } from '../lib/board';
import { chainFor, ensureGuest, J, esc } from '../lib/chain';
import { icon, type IconName } from '../lib/icons';
import { restart } from '../lib/motion';
import { qrSvg } from '../lib/qr';
import { ic } from '../lobby/screens';

const DROP_ICON: IconName[] = ['bolt', 'tiles', 'ball', 'wind', 'ring'];
const DROP_SAYS = ['', 'More lids flip', 'Bumpers fall', 'A push of wind', 'The arms speed up'];
const dot = (s: number) => `<span class="v-dot" style="--c:${SHELL[s]}">${s + 1}</span>`;
const out = (href: string, t: string) => `<a class="l-a" target="_blank" rel="noopener" href="${href}">${t}</a>`;

export function live(root: HTMLElement, params: string[]) {
  let stop = false;
  const unsub: (() => void)[] = [];
  const top = document.getElementById('top')!, foot = document.getElementById('foot')!, title = document.title;
  top.style.display = foot.style.display = 'none'; document.title = 'Watch live, Fall Rush';
  root.innerHTML = `<div class="lb lv" id="lv"><div class="v-top"><a class="l-back" href="${__LOBBY__ ? '/' : 'https://fallrush.fun/'}" ${__LOBBY__ ? 'data-link' : ''} aria-label="Back to the lobby">${ic('back')}</a><h1 class="l-h2">Watch live</h1><div class="v-arenas" id="pick"></div><span class="l-sp"></span><button class="l-b2 v-qr" id="qr" aria-expanded="false">On my phone</button></div>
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
    qrbox.innerHTML = `<div class="v-code">${qrSvg(`${location.origin}/live/${id}`, 148)}</div><b class="l-h3">Watch on your phone</b><span class="l-s">It opens arena ${id}. You can throw chaos drops from there too.</span>`;
    qr.onclick = () => { qrbox.hidden = !qrbox.hidden; qr.setAttribute('aria-expanded', String(!qrbox.hidden)); };
    root.querySelector('#v-body')!.innerHTML = `
      <section class="v-map l-p l-cut"><div class="v-head"><div class="v-rounds" id="rounds">${ROUND_MAP.map((n, i) => `<span data-r="${i + 1}"><b>${i + 1}</b><i>${n}</i></span>`).join('')}</div><b class="l-h3" id="phase">Connecting</b></div>
        <div class="v-stage"><canvas id="cv" aria-label="Live map. Press a player to follow them"></canvas></div>
        <div class="v-rank" id="rank" aria-label="The order right now"></div><p class="l-s v-tip" id="tip"></p></section>
      <section class="v-drops l-p l-cut"><div class="v-dh"><b class="l-h3">Chaos drops</b><span class="l-s" id="dropinfo">Only in the Final</span></div><div class="v-dl" id="drops"></div></section>
      <aside class="v-side"><div class="l-p l-cut v-who2"><div class="v-q"><b class="l-h2" id="q">The next match starts soon</b><span class="l-s" id="qs">The players show up here.</span></div><div class="v-rows" id="players"></div></div>
        <div class="l-p v-log"><b class="l-h3">What happened</b><div class="feed" id="feed"></div></div>
        <details class="l-p v-proof"><summary>Proof on Solana</summary><div id="classic"></div><div id="chip"></div></details></aside>`;
    const $ = (q: string) => root.querySelector(q) as HTMLElement;
    // live board: the player the viewer follows glows, the camera follows it, its moments buzz the phone
    const board = new LiveBoard($('#cv') as HTMLCanvasElement);
    let pick: number | null = null;
    const pickKey = () => `fr-pick-${id}-${arena?.match ?? ''}`;
    const setPick = (s: number | null) => { pick = s; try { s == null ? localStorage.removeItem(pickKey()) : localStorage.setItem(pickKey(), String(s)); } catch { /* private mode */ } };
    const isHuman = (sl: number) => ((humans >> sl) & 1) === 1;
    const toggle = (sl: number) => { setPick(pick === sl ? null : sl); rankWas = ''; renderRank(); try { navigator.vibrate?.(8); } catch { /* */ } };
    const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (!qrbox.hidden) qr.click(); };
    addEventListener('keydown', onKey); unsub.push(() => removeEventListener('keydown', onKey));
    ($('#cv') as HTMLCanvasElement).addEventListener('click', (e) => { const sl = board.hit(e.offsetX, e.offsetY); if (sl != null) toggle(sl); });
    $('#rank').onclick = $('#players').onclick = (e: MouseEvent) => { const b = (e.target as HTMLElement).closest('[data-slot]') as HTMLElement | null; if (b) toggle(Number(b.dataset.slot)); };
    let rankAt = 0, rankWas = '', rowsWas = '', slots: number[] = [], match0 = '';
    const renderRank = () => {
      const h = board.rank.filter((r) => r.state !== 'out').map((r, i) => `<button class="${pick === r.slot ? 'v-mine' : ''} ${r.state === 'q' || r.state === 'done' ? 'v-thru' : ''}" data-slot="${r.slot}">${dot(r.slot)}<span>${board.round >= 0 && board.round < 3 && !r.metric.startsWith('#') ? `${i + 1}. ` : ''}${esc(r.metric.replace('#', ''))}</span></button>`).join('');
      if (h !== rankWas) { rankWas = h; $('#rank').innerHTML = h; } // never rebuilt under a finger that is pressing it
      $('#tip').textContent = pick != null ? `You follow player ${pick + 1}. Press them again to stop.` : 'Press a player to follow them.';
      renderPlayers();
    };
    /** Everybody who started this match: who is still in, and who the viewer follows. */
    const renderPlayers = () => {
      const on = board.round >= 0 && arena?.status === 2, row = (sl: number) => board.rank.find((r) => r.slot === sl), isOut = (sl: number) => match?.slots[sl] === 3 || (on && row(sl)?.state === 'out');
      const left = slots.filter((sl) => !isOut(sl)).length, won = match?.status === 5 && match.champion < 12 ? match.champion : -1;
      $('#q').textContent = !slots.length ? (won >= 0 ? `Player ${won + 1} won the last match` : 'The next match starts soon') : pick != null ? `You follow player ${pick + 1}` : 'Who do you cheer for?';
      $('#qs').textContent = !slots.length ? (won >= 0 ? `${isHuman(won) ? 'A real player' : 'A bot'} this time. The next one starts soon.` : 'The players show up here.') : `${left} of ${slots.length} still in. Press a player to follow them on the map.`;
      const h = slots.map((sl) => { const r = on ? row(sl) : undefined, st = isOut(sl) ? 'Out' : !r ? '' : r.state === 'q' || r.state === 'done' ? 'Through' : 'Still in'; return `<button class="v-pl ${pick === sl ? 'v-mine' : ''} ${st === 'Out' ? 'v-gone' : ''}" data-slot="${sl}" aria-pressed="${pick === sl}">${dot(sl)}<span class="l-col"><b>${isHuman(sl) ? 'Real player' : 'Bot'}</b><span class="v-nm ${st === 'Through' ? 'l-g' : ''}">${pick === sl ? 'You follow' + (st ? ', ' + st.toLowerCase() : '') : st}</span></span></button>`; }).join('');
      if (h !== rowsWas) { rowsWas = h; $('#players').innerHTML = h; }
    };
    const moment = (sl: number, kind: string) => {
      if (sl !== pick) return;
      const pat: Record<string, number[]> = { qualified: [40, 60, 40, 60, 120], out: [220], star: [18], bonk: [30, 40, 30] };
      try { navigator.vibrate?.(pat[kind] ?? 20); } catch { /* */ }
      if (kind === 'qualified') toast(`Player ${sl + 1} is through`, 'check');
      if (kind === 'out') toast(`Player ${sl + 1} is out`, 'bolt');
    };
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

    // ---- the guest wallet: a viewer gets one with the first chaos drop. The program takes test chips for a drop, and the
    // day's free ones are collected here without a word: there is nothing to buy and nothing to win with them
    let ready = false, getting: Promise<string> | null = null;
    const need = (): Promise<string> => getting ??= (async () => {
      let bad = '';
      try { const g = await ensureGuest(() => {}, id); ready = !g.error; bad = g.error ?? ''; }
      catch (e: any) { bad = String(e?.message ?? e); }
      getting = null; return bad;
    })();
    let c: any;
    try { c = await chainFor(id); } catch { if (!stop) say0('The live page could not connect', 'The game\'s chain code did not load.'); return; }
    if (stop) return;

    // ---- chaos drops
    $('#drops').innerHTML = [1, 2, 3, 4].map((k) => `<button data-drop="${k}" disabled><span class="ring" style="--p:1"><span>${icon(DROP_ICON[k])}</span></span><span class="l-col"><b>${DROPS[k]}</b><span class="l-s">${DROP_SAYS[k]}</span></span></button>`).join('');
    $('#drops').onclick = async (e) => {
      const b = (e.target as HTMLElement).closest('button[data-drop]') as HTMLButtonElement | null;
      if (!b) return;
      b.disabled = true; const name = DROPS[Number(b.dataset.drop)];
      if (!ready) { toast('Getting your drop ready', 'bolt'); const bad = await need(); if (stop) return; if (!ready) { toast('That did not work. Try again.', 'bolt'); feed(`<span class="l-r">Drop not ready:</span> ${esc(bad.slice(0, 120))}`); return; } }
      const r = await J(c.econ('drop', JSON.stringify({ kind: Number(b.dataset.drop) })));
      if (stop) return;
      feed(r.ok ? `<b>You</b> dropped <b>${name}</b>. ${out(explorer('tx', r.sig, true), 'Proof')}` : `<span class="l-r">Drop not taken:</span> ${esc(String(r.error).slice(0, 120))}`);
      if (r.ok) restart(b.querySelector('.ring'), 'flash'); else { restart(b, 'shake'); toast(/insufficient|chips|balance/i.test(String(r.error)) ? 'You used all your drops for today.' : 'That drop did not go through.', 'bolt'); }
    };

    let prevDrops = -1, warm = false;
    let ended = '', pollN = 0, holes = 0, fails = 0, st: any = s;
    const poll = async () => {
      try {
        const now = await J(c.econ('state', '{}'));
        if (stop) return;
        // the public rollup sometimes answers one read with nothing: keep what is on the screen, unless it stays away
        if (!now?.ok || !now.world) throw new Error('no answer');
        if (state?.drops && !now.drops && holes++ < 4) throw new Error('a read came back empty'); holes = 0; state = now;
        if (!warm) { warm = true; if (state.chips) void need(); } // dropped chaos before: be ready, so the first press lands in time
        // a socket can go quiet without closing: the map would stand still while the match goes on
        if (wa && now.world && now.world.tick !== wa.tick && Date.now() - heard > 6000) tune();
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
        slots = match && match.status < 5 ? match.slots.map((x, i) => x !== 0 && i < match!.players ? i : -1).filter((i) => i >= 0) : [];
        renderPlayers();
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
          board.draw(w, { dark: true, humans, pick, idle: !arena || arena.status !== 2 ? 'NEXT MATCH SOON' : undefined, onMoment: moment, banner: Date.now() < bannerUntil ? banner : undefined });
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
// the program's window, mirrored from ChainEconomy.DropOpen (C#); the program decides, the UI greys out
function dropOpen(st: any): string | null {
  const m = st.match, w = st.world, d = st.drops;
  if (!w || !m || (m.flags & 0x60) === 0 || w.round !== 4 || w.roundPhase !== 3) return 'Throw trouble into the Final. Opens when it starts.';
  if (d && d.count >= 3) return 'All 3 drops of this Final are used';
  if (d && d.count > 0 && w.tick < d.lastTick + 150) return `Ready again in ${Math.ceil((d.lastTick + 150 - w.tick) / 30)} s`;
  return null;
}
function sweeperOnSale(st: any) { return st.world && st.world.tick - st.world.roundStart >= 600; }
