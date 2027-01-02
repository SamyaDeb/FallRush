// The lobby (docs/24 §5–6), the front page of fallrush.fun (also at /lobby). Only in builds with LOBBY=1.
// It shows at once, downloads the game behind itself, and START hands over to the real game through the address options
// Unity already reads (?quickplay, server, room, preset, name). No wallet, gas or chips before START.
import './lobby.css';
import { api } from '../lib/net';
import { chainFor, ensureGuest, esc, wallet } from '../lib/chain';
import { download, joined, start, type Build } from '../lobby/unity';
import { phone, phoneScreen, upright, view } from '../lib/phone';
import { place } from '../lib/turn';
import { onTilt, setTilt, takeTilt, tilting, wakeTilt } from '../lib/tilt';
import { getBoard, getMissions, getRank, guestWallet, load, mission, putOn, save, wearing, LOOKS, type Board, type Line, type Missions, type Rank } from '../lobby/data';
import * as S from '../lobby/screens';
import { card, postUrl, words } from '../lobby/share';
import { mute, muted, sound } from '../lobby/sound';
import * as B from '../lobby/booth';
import { caption, develop, fileOf, flatShot, linkOf, POSE, type Won } from '../lobby/rankcard';
import { Profile, type PTab } from '../lobby/profile';
import pPosterViolet from '../lobby/img/poster-violet.webp';
import pPosterOcean from '../lobby/img/poster-ocean.webp';
import pPosterSunset from '../lobby/img/poster-sunset.webp';
import type { Colour, LobbyScene } from '../lobby/scene';
import type { Walk } from '../lobby/walk';

const { ic, em, RUSHLINGS, ARENAS, TUMBLE } = S;
const POSTER: Record<Colour, string> = { violet: pPosterViolet, ocean: pPosterOcean, sunset: pPosterSunset };
const COLOURS: [Colour, string, string][] = [['violet', 'Violet', '#7E4DFF'], ['ocean', 'Ocean', '#25A6F5'], ['sunset', 'Sunset', '#FF9150']];
const KEY = { colour: 'fr.lobby.colour', worn: 'fr.lobby.worn', name: 'fr.lobby.name', walked: 'fr.lobby.walked', saw: 'fr.lobby.saw', played: 'fr.lobby.played', shown: 'fr.lobby.shown', seat: 'fr.lobby.seat' };
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const cleanName = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16); // GameSettings.CleanName
const cleanCode = (s: string | null) => { const c = (s ?? '').trim().toUpperCase(); return /^[A-Z0-9]{4,8}$/.test(c) ? c : null; }; // the server makes 6, the game takes 4 to 8

const HOME = location.pathname.startsWith('/lobby') ? '/lobby' : '/';
type State = 'idle' | 'queued' | 'opening' | 'playing';
type Screen = 'lobby' | 'match' | 'rank' | 'board' | 'rushlings' | 'missions' | 'result' | 'chest' | 'guide' | 'poster' | 'profile' | 'rankup';

export function lobby(root: HTMLElement) {
  const ua = navigator.userAgent;
  const gl2 = (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c; } catch { return false; } })();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q0 = new URLSearchParams(location.search);
  // a reload in the middle of a match: go back into it (the game keeps its seat in sessionStorage)
  const back = q0.get('quickplay') === '1' && q0.get('server') ? { server: q0.get('server')!, room: cleanCode(q0.get('room')) } : null;
  const invite = cleanCode(q0.get('room'));

  let colour = (COLOURS.find((c) => c[0] === load(KEY.colour))?.[0] ?? 'violet') as Colour;
  let worn = Math.max(0, Math.min(RUSHLINGS.length - 1, Number(load(KEY.worn)) || 0));
  let name = cleanName(load(KEY.name) ?? '');
  let mode: S.Mode = invite && !back ? { kind: 'join', code: invite } : { kind: 'quick' };
  let state: State = 'idle', screen: Screen = 'lobby', panel = false, turn = 0;
  let scene: LobbyScene | null = null, build: Promise<Build> | null = null, ready = false, gone = false, walking: Walk | null = null;
  let practice = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // the live game allows it only there; a newer build says so itself
  const stop = new AbortController();
  // what the server knows about this player
  let me = '', feat: any = null, rank: Rank | null = null, mis: Missions | null = null, boards: Record<string, Board | null | undefined> = {}, tab = 'season';
  let kind = 'rushling', sel = worn, seeing = 'tumble', line: Line | null = null, up = false;
  // the chest: what waits in line, which one is open, how often it was pressed
  // a new rank: who it is for, the poster, and where Continue goes
  type Pic = { blob: Blob; url: string; text: string; file: string; link?: string }; // link: a page whose picture X shows under the post
  let won: Won | null = null, print: Pic | null = null, printing: Promise<void> = Promise.resolve(), rose = false, riseTurn = 0, counted = false, onward: Screen = 'result', no3d = false;
  let pictures: HTMLImageElement[] = [];
  let boxes: S.Box[] = [], boxAt = 0, hits = 0, out = false, flat = false, err = '', boxTurn = 0, claimed: Promise<unknown> = Promise.resolve(), picture: Pic | null = null;
  // the poster booth: what is picked, and the picture under the words
  let poster: B.Poster = { bg: 0, who: -1, pose: 0, text: B.LINES[0] }, shot: HTMLCanvasElement | null = null, shotOf = '', shotTurn = 0;

  // the profile, and an address that asks for a screen (/?open=profile, board, key: the old /me and /season end there)
  const prof = new Profile(() => me, () => { if (!gone && screen === 'profile') paint(); });
  let wanted = q0.get('open'), onAir: number[] = [], airT = 0;

  const top = document.getElementById('top')!, foot = document.getElementById('foot')!, title = document.title;
  top.style.display = foot.style.display = 'none';
  document.title = 'Fall Rush';
  const nav = (k: Screen, i: Parameters<typeof ic>[0], t: string) => `<button data-go="${k}" id="l-n-${k}">${ic(i)}${t}</button>`;
  root.innerHTML = `<div class="lb" id="lb"><canvas id="unity-canvas" tabindex="-1"></canvas><div class="l-over" id="l-over">
    <div class="l-gl l-wait" id="l-gl"><img class="l-hero" id="l-hero" alt=""></div>
    <div class="l-ui" id="l-ui"><div id="l-home" class="l-home">
      <div class="l-tl"><button class="l-me l-p l-cut" id="l-me" data-go="profile" aria-label="Your profile"></button>
        <button class="l-do l-p" data-way="create">${ic('users')}<b class="l-h3">Play with friends</b>${ic('next', 18)}</button><button class="l-do l-p" id="l-prac" data-way="practice">${ic('shield')}<b class="l-h3">Practice</b>${ic('next', 18)}</button><button class="l-do l-p" id="l-how" ${phone ? 'data-walk' : 'data-go="guide"'}>${ic('help')}<b class="l-h3">How to play</b><span class="l-s l-g" id="l-new">New? Start here</span>${ic('next', 18)}</button></div>
      <div class="l-colours" role="group" aria-label="Lobby colour">${COLOURS.map((c) => `<button data-colour="${c[0]}" aria-label="${c[1]}" title="${c[1]}"><i style="background:${c[2]}"></i></button>`).join('')}<button id="l-gear" data-open="set" aria-label="Settings" title="Settings">${ic('gear')}</button></div>
      <div class="l-cards"><button class="l-card l-cut" id="l-mission" data-go="missions" hidden></button>
        <button class="l-card l-cut l-season" id="l-season" data-go="board" hidden><span class="l-pic" style="background-image:url(${S.BG.star})"></span><span class="l-row"><b class="l-h3" id="l-sname"></b><span class="l-s l-nw">${ic('clock', 16)}<span id="l-left"></span></span></span></button>
        <button class="l-card l-cut l-mkc" id="l-poster" data-go="poster" hidden>${ic('pic', 34)}<span class="l-col"><b class="l-h3">Make a poster</b><span class="l-s">Your Rushling, your words</span></span></button></div>
      <div class="l-foot"></div>
      <div class="l-play">
        <button class="l-mode l-card l-cut" id="l-mode" data-go="match"><span class="l-pic" id="l-mpic"><b class="l-h3" id="l-mt"></b></span><span class="l-row"><span class="l-s" id="l-ms"></span>${ic('swap', 20)}</span></button>
        <button class="l-b1 l-cut l-start" id="l-start"><span id="l-st">START</span><i class="l-load" id="l-load"></i></button><button class="l-b2 l-sm" data-go="poster">Make a poster</button>
      </div>
      <nav class="l-nav" aria-label="Lobby">${nav('rank', 'rank', 'RANK')}${nav('board', 'board', 'LEADERBOARD')}${nav('rushlings', 'suit', 'RUSHLINGS')}${nav('missions', 'mission', 'MISSIONS')}<a href="/live" data-link id="l-n-live">${ic('watch')}WATCH LIVE<i class="l-air" id="l-air" hidden></i></a></nav>
      <div class="l-panel l-p" id="l-panel" role="dialog" aria-label="Settings" hidden></div><div id="l-pt"></div></div>
      <div id="l-screen" hidden></div><div id="l-share" hidden></div>
      <div class="l-note l-p l-cut" id="l-note" role="status" hidden><span id="l-nt"></span><button class="l-b2" id="l-cancel" hidden>Cancel</button><button class="l-b2" id="l-link" hidden>Copy link</button></div>
    </div></div></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const lb = $('#lb'), gl = $('#l-gl'), ui = $('#l-ui');
  const marks: Record<string, number> = {}, t0 = performance.now();
  (window as any).__fr = { t0, marks };
  const mark = (k: string) => { marks[k] = Math.round(performance.now() - t0); };
  const html = (e: HTMLElement, h: string) => { if ((e as any)._h !== h) { (e as any)._h = h; e.innerHTML = h; } }; // the same picture is not drawn twice

  // ---- drawing
  const note = (s: string, bad = false) => { const n = root.querySelector<HTMLElement>('#l-note'); if (!n) return; n.hidden = !s; n.classList.toggle('l-bad', bad); n.classList.remove('l-quiet'); $('#l-nt').textContent = s; $('#l-link').hidden = true; };
  const ranks = () => feat?.ranks !== false && !!rank;
  const hasTumble = () => !!mis?.owned.some((x) => x.item === 'char.tumble');
  const look = () => (worn === TUMBLE && mis && !hasTumble() ? 0 : worn);
  /** Everything the server says is yours and still in its chest. */
  const waiting = (): S.Box[] => [...(mis?.chest ?? []).map(S.boxOf), ...(mis?.missions ?? []).filter((x) => x.state === 'ready' && !mis!.chest.some((c) => c.id === x.id)).map((x) => S.boxOf({ id: x.id, item: x.item, kind: LOOKS.find((l) => l.id === x.item)?.kind ?? (x.item === 'char.tumble' ? 'character' : ''), name: x.prize }))];
  const modeText = (): [string, string, string] => mode.kind === 'quick' ? ['QUICK MATCH', `${ranks() ? 'Ranked, ' : ''}4 rounds, 12 players`, S.BG.cap]
    : mode.kind === 'create' ? ['PRIVATE ROOM', 'You get a link to share', S.BG.gate] : mode.kind === 'join' ? [`ROOM ${mode.code}`, 'Join your friends', S.BG.gate] : ['PRACTICE', ARENAS[mode.map][0], ARENAS[mode.map][3]];
  const draw = () => {
    lb.dataset.colour = colour; lb.dataset.state = state;
    gl.style.backgroundImage = `url(${POSTER[colour]})`;
    for (const b of root.querySelectorAll<HTMLElement>('button[data-colour]')) b.setAttribute('aria-pressed', String(b.dataset.colour === colour));
    const r = RUSHLINGS[look()];
    $<HTMLImageElement>('#l-hero').src = r[2];
    html($('#l-me'), `<span class="l-av" style="background-image:url(${r[2]})"></span><span class="l-col"><b class="l-h3" id="l-name">${esc(name || 'Guest')}</b>${ranks() ? `<span class="l-s"><span class="l-y">${S.full(rank!)}</span><span class="l-pts">${rank!.pts.toLocaleString('en-US')} points</span></span>${S.bar(S.fill(rank!))}` : `<span class="l-s">${r[0]}</span>`}</span>${ranks() ? em(rank!.tier, 62) : ''}`);
    for (const k of ['rank', 'board'] as const) $('#l-n-' + k).hidden = !ranks();
    $('#l-n-missions').hidden = feat?.missions === false;
    const n = waiting().length, card = $('#l-mission'), t = mis?.missions.find((x) => x.id === 'tumble'); card.hidden = !feat?.missions;
    html(card, n ? `<img src="${S.CHEST}" alt=""><span class="l-col"><b class="l-h3">Your chest is ready</b><span class="l-s l-y">${n === 1 ? 'Open it' : `${n} prizes to open`}</span></span>` : `<img src="${RUSHLINGS[TUMBLE][2]}" alt=""><span class="l-col"><b class="l-h3">${hasTumble() ? 'Missions' : 'Get Tumble'}</b><span class="l-s">${hasTumble() ? 'Tumble is yours. See what is next.' : t?.state === 'claimed' ? 'He waits in your chest' : S.howTo('char.tumble', mis)}</span></span>`);
    if (n) { card.dataset.chest = 'all'; delete card.dataset.go; } else { card.dataset.go = 'missions'; delete card.dataset.chest; }
    html($('#l-n-missions'), `${ic('mission')}MISSIONS${n ? `<span class="l-pill">${n}</span>` : ''}`);
    { const [a, b, c] = modeText(); $('#l-mt').textContent = a; $('#l-ms').textContent = b; $('#l-mpic').style.backgroundImage = `url(${c})`; $('#l-prac').hidden = !practice; $('#l-new').hidden = !!load(KEY.walked) || !!rank?.matches; }
    const st = root.querySelector('#l-st'); if (st) st.textContent = state === 'idle' ? 'START' : 'STARTING';
    $('#l-cancel').hidden = state !== 'queued';
    for (const b of ui.querySelectorAll<HTMLButtonElement>('.l-home [data-go],.l-home [data-chest],.l-home [data-way],.l-home [data-open],#l-start')) b.disabled = state !== 'idle';
  };
  /** Draws the open screen again, and keeps the focus and the scroll where they were. Only a screen that opens (enter) moves in. */
  const paint = (enter = false) => {
    const el = $('#l-screen'); el.classList.toggle('l-enter', enter); if (screen === 'lobby') { el.hidden = true; html(el, ''); return; }
    const at = (document.activeElement as HTMLElement | null)?.closest('#l-screen') ? [...(document.activeElement as HTMLElement).attributes].find((a) => a.name.startsWith('data-')) : null, y = el.querySelector('.l-rows')?.scrollTop ?? 0;
    const img = RUSHLINGS[look()][2];
    html(el, screen === 'match' ? S.match(mode, ranks() ? rank : null, practice) : screen === 'rank' ? S.rank(rank!) : screen === 'board' ? S.board(boards[tab], tab, { name, img }) : screen === 'rushlings' ? S.rushlings(kind, sel, look(), mis)
      : screen === 'missions' ? S.missions(mis, S.NEW, seeing) : screen === 'guide' ? S.guide(ranks() ? rank : null, /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'https://fallrush.fun/guide' : '/guide') : screen === 'profile' ? prof.html({ name, img, rank: ranks() ? rank : null, me }) : screen === 'poster' ? B.booth(poster, hasTumble(), !scene, B.rude(poster.text)) : screen === 'result' ? S.result(rank!, line!, mis, waiting().length, up, counted) : screen === 'rankup' ? S.rankup(won!, rose, print, img, !scene, phone, muted()) : S.chest(boxes[boxAt], boxAt, boxes.length, hits, out, flat, muted(), err));
    if (screen === 'poster') { const i = $<HTMLInputElement>('#l-pl'); if (i.value !== poster.text) i.value = poster.text; void drawPoster(); }
    el.hidden = false; const rows = el.querySelector('.l-rows'); if (rows) rows.scrollTop = y;
    if (at) el.querySelector<HTMLElement>(`[${at.name}="${CSS.escape(at.value)}"]`)?.focus();
  };
  const open = (k: Screen) => {
    if ((k === 'rank' || k === 'board' || k === 'result') && !ranks()) k = 'lobby'; if (k === 'chest' && !boxes.length) k = 'lobby'; if (k === 'rankup' && !won) k = 'lobby';
    const from = screen; screen = k; if (from === 'profile') prof.hide(); if (panel) settings(false); unshare(); boxTurn++; riseTurn++;
    if (k === 'rushlings') { kind = 'rushling'; sel = look(); } if (k === 'missions') seeing = mis?.missions.find((x) => x.state === 'ready')?.id ?? 'tumble';
    $('#l-note').classList.toggle('l-quiet', k !== 'lobby'); // on a small window an old note would cover the screen
    $('#l-home').hidden = k !== 'lobby'; if (k !== 'lobby') point(null);
    // the 3D scene runs only where it is seen
    if (scene) { const on = k === 'lobby' || k === 'rushlings' || k === 'chest' || k === 'rankup'; if (from === 'chest') scene.unbox(); if (from === 'rankup') scene.ground(); if (on) { const live = from === 'lobby' || from === 'rushlings'; scene[live && k !== 'chest' ? 'glide' : 'shift'](k === 'rushlings' && !lb.classList.contains('l-small') ? 0.2 : 0); if (from !== 'lobby' && from !== 'rushlings' && !(from === 'chest' && !flat)) scene.mount(gl, 'idle'); scene.wear(look(), RUSHLINGS[look()][2]); } else scene.pause(); }
    if (k === 'chest') { boxAt = 0; newBox(); }
    if (k === 'poster') { if (from === 'rushlings' && kind === 'rushling' && (sel < TUMBLE || hasTumble())) poster.who = sel; else if (poster.who < 0) poster.who = look(); }
    paint(true); draw();
    if (k === 'lobby') { if (from !== 'lobby') ui.querySelector<HTMLElement>(from === 'profile' ? '#l-me' : `#l-n-${from}`)?.focus({ preventScroll: true }); hint(); }
    else if (k === 'chest') ui.querySelector<HTMLElement>('[data-press="1"]')?.focus({ preventScroll: true });
    else if (k !== 'result' && k !== 'rankup') ui.querySelector<HTMLElement>('.l-back')?.focus({ preventScroll: true });
    if (k === 'profile') prof.open(); if (k === 'board') void loadBoard(); if (k === 'rank' || k === 'missions') void refresh();
    if (k === 'result' && !counted) setTimeout(() => { const a = root.querySelector<SVGElement>('.l-arc'), c = root.querySelector<HTMLElement>('#l-count'); if (a) a.style.strokeDashoffset = a.dataset.to!; if (c) countUp(c); }, 60);
  };
  const countUp = (e: HTMLElement) => { const a = +e.dataset.from!, b = +e.dataset.to!, t = performance.now() + 350, f = () => { const k = calm ? 1 : Math.max(0, Math.min(1, (performance.now() - t) / 1200)); e.textContent = Math.round(a + (b - a) * (1 - (1 - k) ** 3)).toLocaleString('en-US'); if (k < 1 && e.isConnected) requestAnimationFrame(f); }; f(); };
  const settings = (on: boolean) => {
    panel = on; const el = $('#l-panel'); el.hidden = !on; lb.classList.toggle('l-opened', on);
    if (!on) { ui.querySelector<HTMLElement>('#l-gear')?.focus(); return; }
    html(el, ''); html(el, `<div class="l-ph"><b class="l-h2">Settings</b><button class="l-x" data-close aria-label="Close">${ic('close')}</button></div>
      <form id="l-nf"><b class="l-h3">Your name</b><input id="l-ni" maxlength="16" autocomplete="off" spellcheck="false" aria-label="Your name" placeholder="Guest" value="${esc(name)}"><button class="l-b2">Save</button><p class="l-s">Other players see it. Up to 16 letters.</p></form>
      <button class="l-set" ${phone ? 'data-walk' : 'data-go="guide"'}>${ic('help')}<b class="l-h3">How to play</b></button><button class="l-set" data-go="profile">${ic('me')}<b class="l-h3">Your profile and wallet</b></button><a class="l-set" href="/arenas" data-link>${ic('shield')}<b class="l-h3">How it works on Solana</b></a>
      ${phone ? S.tiltKey() : ''}<p class="l-s">Sound and camera settings are in the game${phone ? ': the three lines at the top right' : ''}.</p>`);
    $('#l-ni').focus();
  };

  // ---- two pointers, each shown once: START on the first visit, the rank after the first match that counted
  const point = (k: 'start' | 'rank' | null) => { const e = root.querySelector<HTMLElement>('#l-pt'); if (!e) return; e.innerHTML = !k ? '' : `<div class="l-point l-cut l-at-${k}"><span class="l-col"><b class="l-h2">${k === 'start' ? 'Press START to play' : 'This is your rank'}</b><span class="l-s">${k === 'start' ? '12 players. Every round, some go out.' : `Get further, earn points. ${rank?.nextTier ? `${rank.nextTier} starts at ${((rank.tier + 1) * 400).toLocaleString('en-US')}.` : ''}`}</span></span><button data-seen="${k}" aria-label="Close">${ic('close', 20)}</button></div>`; };
  const hint = () => { const saw = load(KEY.saw) ?? ''; if (state !== 'idle' || screen !== 'lobby') return; if (!saw.includes('start') && !rank?.matches) point('start'); else if (!saw.includes('rank') && ranks() && rank!.matches) point('rank'); };
  const seen = (k: string) => { save(KEY.saw, `${load(KEY.saw) ?? ''} ${k}`); point(null); };

  // ---- the walkthrough: real keys, in the lobby's own 3D, while the game downloads
  const learn = async (then: () => void) => {
    if (walking || state !== 'idle') return; state = 'queued'; point(null); if (panel) settings(false); draw(); $('#l-cancel').hidden = true;
    const box = document.createElement('div'); box.className = 'l-walk'; box.innerHTML = '<div class="l-wui"></div>'; if (phone) box.classList.add('l-thumbs'); $('#l-over').append(box); const w = box.firstElementChild as HTMLElement;
    const fit = () => { const v = view(), k = phone ? parseFloat(document.documentElement.style.getPropertyValue('--ph-u')) || v.h / 592 : Math.max(0.5, Math.min(1.7, Math.min(v.w / 1280, v.h / 720))); w.style.cssText = `width:${v.w / k}px;height:${v.h / k}px;transform:scale(${k});--l:${phone ? v.l / k : 0}px;--r:${phone ? v.r / k : 0}px`; }; fit(); addEventListener('resize', fit);
    const end = () => { if (!box.isConnected) return; removeEventListener('resize', fit); walking?.free(); walking = null; box.remove(); save(KEY.walked, '1'); state = 'idle'; if (gone) return; if (scene && screen === 'lobby') scene.mount(gl, 'idle'); draw(); then(); };
    const say = (i: number, done: boolean) => { w.innerHTML = phone ? S.walkTouch(i, done) : S.walk(i, done); box.dataset.step = String(done ? 4 : i); if (done) w.querySelector<HTMLElement>('.l-b1')?.focus(); };
    try {
      const { Walk } = await import('../lobby/walk'); if (gone) return;
      scene?.pause(); say(0, false);
      walking = new Walk(box, look() === TUMBLE ? 0 : look(), say, (k, on) => { for (const e of box.querySelectorAll<HTMLElement>('[data-key]')) if (e.dataset.key === k) e.classList.toggle('l-down', on); }); (window as any).__fr.walk = walking; if (phone) thumbs(box, w, walking);
      box.onclick = (e) => { if ((e.target as HTMLElement).closest('[data-skip]')) { e.stopPropagation(); end(); } };
    } catch (e) { console.warn('[lobby] no walkthrough:', e); end(); }
  };

  /** The quick guide on a phone: the stick is at the bottom left, JUMP and DIVE are buttons, a drag on the right looks around. */
  const thumbs = (box: HTMLElement, w: HTMLElement, k: Walk) => {
    const lean = () => { if (!box.isConnected) return; if (tilting()) { const [x] = takeTilt(); k.look = Math.max(-0.9, Math.min(0.9, k.look + x * 0.026)); k.looking = true; } requestAnimationFrame(lean); }; lean(); // try it here
    const layer = document.createElement('div'); layer.className = 'l-pads'; layer.style.cssText = w.style.cssText; layer.innerHTML = S.pad; w.after(layer);
    const same = () => { layer.style.cssText = w.style.cssText; }; new MutationObserver(same).observe(w, { attributes: true, attributeFilter: ['style'] });
    const stick = layer.querySelector<HTMLElement>('.l-stick')!, knob = stick.querySelector('u') as HTMLElement, who = new Map<number, string>(); let last = 0;
    const at = (e: PointerEvent) => { const u = view().h / (w.clientHeight || 1), [x, y] = place(e.clientX, e.clientY); return [x / u, y / u]; }; // in the guide's own units
    const key = (c: string, on: boolean) => layer.querySelector(`[data-key="${c}"]`)!.classList.toggle('l-down', on);
    const rest = () => { k.stick = [0, 0]; knob.style.transform = ''; stick.classList.remove('l-held', 'l-runs'); };
    // it stays in its place, as in the game (TouchControls.cs: 112 wide, the cap goes 70, a thumb up to 190 beside it holds it)
    const steer = (x: number, y: number) => { const dx = x - stick.offsetLeft - 112, dy = y - stick.offsetTop - 112, n = Math.hypot(dx, dy), m = Math.min(1, 70 / (n || 1)), f = n < 10 ? 0 : m / 70; k.stick = [dx * f, dy * f]; knob.style.transform = `translate(${dx * m}px,${dy * m}px) scale(1.06)`; stick.classList.toggle('l-runs', !!f); stick.querySelector('.l-way')!.setAttribute('transform', `rotate(${(Math.atan2(dx, -dy) * 180) / Math.PI})`); };
    box.style.touchAction = 'none';
    box.onpointerdown = (e) => {
      const t = e.target as HTMLElement; if (t.closest('[data-skip],[data-tilt]')) return; const c = t.closest<HTMLElement>('[data-key]')?.dataset.key, [x, y] = at(e), used = [...who.values()];
      if (c) { who.set(e.pointerId, c); key(c, true); k.press(c); }
      else if (x <= stick.offsetLeft + 302 && y >= stick.offsetTop - 78 && !used.includes('stick')) { who.set(e.pointerId, 'stick'); stick.classList.add('l-held'); steer(x, y); }
      else if (!used.includes('look')) { who.set(e.pointerId, 'look'); last = x; k.looking = true; }
      try { box.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    };
    box.onpointermove = (e) => {
      const h = who.get(e.pointerId); if (!h) return; const [x, y] = at(e);
      if (h === 'stick') steer(x, y);
      else if (h === 'look') { k.look = Math.max(-0.9, Math.min(0.9, k.look + (x - last) * 0.004)); last = x; }
    };
    box.onpointerup = box.onpointercancel = (e) => { const h = who.get(e.pointerId); if (!h) return; who.delete(e.pointerId); if (h === 'stick') rest(); else if (h === 'look') k.looking = false; else key(h, false); };
  };

  // ---- the server's numbers
  const refresh = async () => {
    const f = feat ?? await api('/features').catch(() => null); if (gone || state === 'playing') return; feat = f;
    const [r, m] = await Promise.all([f?.ranks ? getRank(me) : null, f?.missions && me ? getMissions(me) : null]); if (gone || (state as State) === 'playing') return;
    if (r) { rank = r; if (r.tier < 6 && load(KEY.seat) === '1') save(KEY.seat, '0'); } if (m) { mis = m; if (scene) scene.wear(look(), RUSHLINGS[look()][2]); }
    draw(); $('#l-poster').hidden = false; if (screen !== 'lobby' && screen !== 'result' && screen !== 'chest' && screen !== 'rankup') paint();
    if (rank) { $('#l-sname').textContent = rank.season.name; $('#l-left').textContent = S.left(rank.season).replace('Season 1 starts in ', 'Season 1 in '); $('#l-season').hidden = false; }
  };
  /** Is a match running that people can watch? Asked while the lobby is on screen, never while you play. */
  const ON = /^(deal|start_sim|rounds_1_3|onchain_match|start_final|final|sealed_reveal)$/;
  const air = async () => {
    if (gone || state === 'playing') return;
    if (!document.hidden && screen === 'lobby') { const s = await api('/status').catch(() => null); if (gone || (state as State) === 'playing') return; onAir = (s?.servers ?? []).filter((x: any) => x.up && x.arena != null && !x.classic && (x.inMatch || (x.keeper?.alive && ON.test(x.keeper.stage)))).map((x: any) => x.arena); const d = root.querySelector<HTMLElement>('#l-air'); if (d) { d.hidden = !onAir.length; $('#l-n-live').title = onAir.length ? 'A match is on now' : 'Watch the next match'; } }
    airT = window.setTimeout(air, 20_000);
  };
  const loadBoard = async () => { const t = tab; if (boards[t] === undefined) paint(); const b = await getBoard(t, me); if (gone) return; boards[t] = b; if (screen === 'board' && tab === t) paint(); };
  /** The result came while the match still ran: when it is on the player's card on Solana, the link to it appears. */
  const saved = async (m: string) => {
    for (let i = 0; i < 150 && !gone; i++) {
      await wait(6000); if (gone || state !== 'idle') return;
      const r = await getRank(me); if (!r || gone) continue; rank = r; draw();
      const l = r.log.find((x) => x.m === m); if (l?.live) continue;
      if (l && line?.m === m) { line = l; if (screen === 'result' && !up) { counted = true; paint(); } } return; // no line: the match was stopped, nothing was counted
    }
  };
  /** After a quick match: the server reads the result from the running match, so it comes seconds after you are out. */
  const watchResult = async () => {
    const p = (() => { try { return JSON.parse(load(KEY.played) ?? 'null'); } catch { return null; } })() as { t: number; m: string } | null;
    if (!p || !ranks() || !me) return;
    const clear = () => { try { localStorage.removeItem(KEY.played); } catch { /* none */ } };
    for (let i = 0; !gone; i++) {
      const l = rank!.log[0];
      if (l && l.m !== p.m && l.at > p.t) {
        while ((screen === 'chest' || screen === 'rankup') && !gone) await wait(500); // never over an open chest
        if (state !== 'idle' || gone) return; clear(); line = l; up = Math.min(5, rank!.tier) > Math.min(5, Math.floor(l.from / 400)) || (rank!.tier === 6 && load(KEY.seat) !== '1'); if (rank!.tier === 6) save(KEY.seat, '1'); /* a seat in the top 10 is shown once, not after every match */ note(''); mis = (await getMissions(me)) ?? mis; if (gone || (state as State) !== 'idle') return; counted = false;
        if (up) ranked({ from: Math.min(5, Math.floor(l.from / 400)), tier: rank!.tier, name: S.full(rank!), pts: rank!.pts, season: rank!.season.name, out: l.out, by: B.rude(name) ? '' : name });
        if (l.live) void saved(l.m); open('result'); if (up) { await wait(calm ? 1200 : 2600); if (!gone && up && screen === 'result' && (state as State) === 'idle') void ascend('result'); } return;
      }
      if (Date.now() - p.t > 15 * 60_000) { clear(); note(''); return; }
      if (state === 'idle' && screen === 'lobby' && !$('#l-note').classList.contains('l-bad')) note('You can play again. Your points are on their way');
      await wait(4000); if (gone || state !== 'idle') return;
      rank = (await getRank(me)) ?? rank; draw();
    }
  };

  // ---- START: wait for the download, find a server, start the game behind the lobby, fall through the hatch
  const back2idle = (why: string, bad = true) => { state = 'idle'; if (scene) scene.mode = 'idle'; draw(); note(why, bad); };
  const findServer = async (): Promise<{ url: string; room?: string }> => {
    if (back) return { url: back.server, room: back.room ?? undefined };
    if (mode.kind === 'quick') {
      const r = await api('/mm', { tier: !rank || rank.tier < 2 ? 'Rookie' : rank.tier < 4 ? 'Contender' : 'Champion' }); // the game's three bot mixes (docs/23 §9)
      if (!r.ok || !r.url) throw new Error(r.error ?? 'no server is free right now');
      return { url: r.url };
    }
    const r = mode.kind === 'create' ? await api('/room', { botMix: 1 }) : await api('/room/' + (mode as { code: string }).code);
    if (!r.ok || !r.url) throw new Error(r.error ?? 'could not open the room');
    return { url: r.url, room: r.code };
  };
  const go = async () => {
    if (state !== 'idle') return;
    if (phone) { wakeTilt(); await ph.side(); } // inside the tap, or the browser refuses
    if (state !== 'idle' || gone) return;
    if (!gl2) return note(`The game cannot run in this browser (no WebGL 2). ${phone ? 'Try Chrome, or Safari 15 and newer.' : 'Try Chrome, Edge, Firefox or Safari 15 on a computer.'} Watching still works.`, true);
    if (mode.kind === 'quick' && !back && !load(KEY.walked) && !rank?.matches) { if (phone) fetchGame(); return void learn(() => void go()); } // the first START: learn by doing, then play
    const mine = ++turn, left = () => gone || mine !== turn, alone = mode.kind === 'practice' && !back;
    seen('start'); if (screen !== 'lobby') open('lobby'); if (panel) settings(false); state = 'queued'; if (scene) scene.mode = 'warm'; draw(); mark('start');
    if (!ready) note('You are in the queue. The game is loading.'); else note('Getting ready');
    // the guest wallet, only now; a problem with it never blocks the match
    const guest: Promise<unknown> = alone ? Promise.resolve() : chainFor();
    if (!alone) guest.then(() => ensureGuest()).then((g) => { mark('guest'); if (g.error) console.warn('[lobby] guest wallet:', g.error); }).catch((e) => console.warn('[lobby] guest wallet:', e));
    try {
      fetchGame();
      const files = await build!;
      if (left()) return;
      state = 'opening'; draw(); note(alone ? 'Opening the arena' : mode.kind === 'create' ? 'Opening your room' : 'Finding a match');
      const sv = alone ? { url: '', room: undefined } : await findServer();
      await guest.catch(() => {}); // the wallet exists before the game's own chain code looks for it
      if (left()) return;
      const on = wearing(), mine = new Set((mis?.owned ?? []).map((x) => x.item)), wear = [...Object.values(on).filter((x) => LOOKS.some((l) => l.id === x) && mine.has(x)), ...(look() === TUMBLE ? ['char.tumble'] : [])];
      const q = new URLSearchParams(alone ? { practice: ARENAS[(mode as { map: number }).map][4] } : { quickplay: '1', server: sv.url });
      q.set('preset', String(look() % TUMBLE)); q.set('wear', wear.join(',')); if (me && wear.includes('char.tumble')) q.set('wallet', me); // the game server checks that he is yours
      if (q0.get('bars') === '1') q.set('bars', '1'); // a local test match is not recorded: show its points and missions anyway (the game allows it on localhost only)
      if (sv.room) q.set('room', sv.room);
      if (name) q.set('name', name);
      try { const eq = JSON.parse(load('fallrush.equip') ?? 'null'), w = wallet(); if (eq?.asset && eq.wallet && (!w || w.burner === eq.wallet)) { q.set('shell', eq.asset); q.set('wallet', eq.wallet); } } catch { /* none */ }
      history.replaceState({}, '', HOME + '?' + q);
      if (!alone && mode.kind === 'quick' && feat?.ranks !== false) save(KEY.played, JSON.stringify({ t: Date.now(), m: rank?.log[0]?.m ?? '' })); /* also when START was faster than the rank */
      note(mode.kind === 'create' ? `Your room is ${sv.room}` : 'Opening your match');
      if (mode.kind === 'create') { const b = $('#l-link'); b.hidden = false; b.onclick = () => { void navigator.clipboard?.writeText(`${location.origin}${HOME}?room=${sv.room}`).then(() => { b.textContent = 'Copied'; }); }; }
      const inRoom = alone ? practiceOn() : joined(sv.url);
      const unity = await start($<HTMLCanvasElement>('#unity-canvas'), files, () => {});
      mark('unity'); (window as any).__fr.unity = unity;
      // no answer in 15 s: show the game anyway, it says what is wrong and has a Reconnect button
      await Promise.race([inRoom.then(() => wait(300)), wait(15000)]); mark('joined');
      if (gone) return;
      await scene?.launch();
      handOver(); mark('playing');
    } catch (e) {
      if (left()) return;
      history.replaceState({}, '', HOME);
      back2idle('Could not start: ' + String((e as Error)?.message ?? e));
    }
  };
  /** The practice arena is on screen: a newer game build says so; the live one does not, and is past its splash in 5 s. */
  const practiceOn = () => new Promise<void>((ok) => { addEventListener('fallrush', ((e: CustomEvent) => { if (e.detail === 'practice') ok(); }) as EventListener); setTimeout(ok, 5500); });
  /** Where the player is, told by the game: wait (waiting room), in, out (the out screen is open), watch. An older game build says nothing: then it is 'in'. */
  let stage = 'in', onStage = () => {};
  const onGame = (e: Event) => { const d = (e as CustomEvent).detail as string; if (['wait', 'in', 'out', 'watch'].includes(d)) { stage = d; onStage(); } else if (d === 'menu' && state === 'playing') toLobby(); };
  addEventListener('fallrush', onGame);
  let observer: PerformanceObserver | null = null;
  let unlisten = () => {}, leaving = false;
  // A fresh page is the only way to give all of the game's memory back.
  const toLobby = () => {
    if (leaving) return; leaving = true; observer?.disconnect();
    try { sessionStorage.removeItem('fallrush.reconnect'); /* the seat is given up: the next START is a new match */ if (stage === 'wait') localStorage.removeItem(KEY.played); /* it had not started: no points to wait for */ } catch { /* none */ }
    lb.classList.add('l-leaving');
    setTimeout(() => location.replace(HOME), 400);
  };
  const handOver = () => {
    state = 'playing'; draw(); note('');
    scene?.free(); scene = null; removeEventListener('resize', size);
    ph.update(); $('#l-over').remove(); $('#unity-canvas').focus();
    // One way out, always (docs/24 §6). What it says follows where the player is: the waiting room has its own Leave button and
    // the out screen its own BACK TO LOBBY, so it is away there; out of the match it just goes; still in, it asks once.
    const out = document.createElement('button'); out.className = 'l-leave'; lb.append(out);
    let sure = 0;
    const face = () => { const ask = Date.now() - sure < 4000; out.textContent = stage === 'watch' ? 'BACK TO LOBBY' : ask ? (phone ? 'LEAVE? TAP AGAIN' : 'LEAVE? YOU KEEP THE ROUNDS YOU REACHED') : 'LEAVE'; out.hidden = !!document.pointerLockElement || stage === 'wait' || stage === 'out'; };
    onStage = () => { sure = 0; face(); }; face(); document.addEventListener('pointerlockchange', face);
    unlisten = () => document.removeEventListener('pointerlockchange', face);
    out.onclick = () => { if (stage === 'watch' || Date.now() - sure < 4000) return toLobby(); sure = Date.now(); face(); setTimeout(face, 4100); };
    // After the match the player leaves to the game's menu. The game asks for the missions only there, so that request
    // means "back in the menu": show this lobby instead. (A later game build can call the page itself.)
    const from = performance.now() + 8000;
    observer = new PerformanceObserver((l) => { if (l.getEntries().some((e) => e.startTime > from && e.name.includes('/api/missions?wallet='))) toLobby(); });
    try { observer.observe({ type: 'resource' }); } catch { /* old browser: the game's own menu stays */ }
  };

  // ---- the download behind the lobby
  function fetchGame() {
    if (build || !gl2) return;
    const mb = (n: number) => Math.round(n / 1048576);
    let shown = 0;
    if (state === 'idle') hint(), note('Loading the game');
    build = download((got, total) => {
      const now = performance.now(); if (now - shown < 120 && got < total) return; shown = now;
      const bar = root.querySelector<HTMLElement>('#l-load'); if (bar) bar.style.width = (got / total) * 100 + '%';
      if (state === 'idle' || state === 'queued') note(`${state === 'queued' ? 'You are in the queue. ' : ''}Loading the game: ${mb(got)} of ${mb(total)} MB`);
    }, stop.signal);
    build.then((b) => { if (gone) return; ready = true; if (b.practice && !practice) { practice = true; draw(); if (screen === 'match') paint(); } mark('download'); lb.classList.add('l-ready'); if (state === 'idle') { note('Ready'); setTimeout(() => { if (state === 'idle' && $('#l-nt')?.textContent === 'Ready') note(''); }, 1200); } },
      (e) => { build = null; if (!gone && state === 'idle') note('The game did not load: ' + String(e?.message ?? e) + '. START tries again.', true); });
  }

  // ---- size: one 1280 × 720 layout, scaled, with its corners on the corners of the window; small windows get a column
  function size() {
    // a phone on its side gets the same corners with fewer things in them, and larger; its notch stays free
    const v = view(), el = phone ? v.l : 0, er = phone ? v.r : 0, w = v.w - el - er, h = v.h, wide = phone && !upright() && h < 560, small = !wide && (w < 760 || w / h < 1.05), k = small ? 1 : wide ? Math.min(w / 1000, h / 500) : Math.max(0.6, Math.min(1.7, Math.min(w / 1280, h / 720)));
    ui.style.left = el + 'px'; ui.style.setProperty('--bl', el / k + 'px'); ui.style.setProperty('--br', er / k + 'px'); /* pictures go under the notch, buttons do not */ lb.classList.toggle('l-wide', wide);
    lb.classList.toggle('l-small', small);
    ui.style.width = w / k + 'px'; ui.style.height = h / k + 'px'; ui.style.transform = k === 1 ? '' : `scale(${k})`;
    if (scene) scene.shift(small ? 0 : screen === 'rushlings' ? 0.2 : screen === 'rankup' && rose && print ? ASIDE : 0);
  }

  // ---- a phone: turn it, fill the screen. The first tap there also starts the download
  const ph = phoneScreen(lb, { playing: () => state === 'playing', tapped: () => fetchGame(), dock: () => root.querySelector<HTMLElement>('.l-colours') });

  const untilt = onTilt(() => { for (const b of root.querySelectorAll('[data-tilt]')) b.setAttribute('aria-checked', String(tilting())); });

  // ---- input
  root.addEventListener('click', onClick);
  function onClick(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!t || state === 'playing') return;
    const d = t.dataset; if (screen === 'profile' && prof.click(d)) return;
    if (t.id === 'l-start' || t.id === 'l-go' || t.id === 'l-again') { if (t.id === 'l-again') { mode = { kind: 'quick' }; draw(); } void go(); }
    else if (t.id === 'l-cancel') { if (state !== 'queued') return; turn++; back2idle(''); }
    else if (d.colour) { colour = d.colour as Colour; save(KEY.colour, colour); scene?.paint(colour); draw(); }
    else if (d.chest) { const all = waiting(), first = all.filter((x) => x.id === d.chest); openBoxes([...first, ...all.filter((x) => !first.includes(x))]); }
    else if (d.press) press(Number(d.press));
    else if ('skipbox' in d) void unlock(true);
    else if ('next' in d) next();
    else if ('puton' in d) { const x = boxes[boxAt]; if (demo) { /* only a look */ } else if (x.kind === 'character') { worn = TUMBLE; save(KEY.worn, String(TUMBLE)); } else putOn(x.kind, x.item); next(); }
    else if ('mute' in d) { mute(!muted()); t.outerHTML = S.muteKey(muted()); ui.querySelector<HTMLElement>('[data-mute]')?.focus(); }
    else if ('rankup' in d) void ascend('result');
    else if ('skiprank' in d) scene ? scene.land() : void risen();
    else if ('onward' in d) open(onward);
    else if ('postrank' in d) void post(print);
    else if ('share' in d) void makeShare(t);
    else if (d.place) repose({ bg: +d.place });
    else if (d.face) repose({ who: +d.face });
    else if (d.pose) repose({ pose: +d.pose });
    else if (d.line) repose({ text: B.LINES[+d.line] });
    else if ('mix' in d) repose(B.shuffle(poster, hasTumble()));
    else if ('poster' in d) void sharePoster(t as HTMLButtonElement);
    else if ('unshare' in d) unshare(true);
    else if ('post' in d) void post(picture);
    else if ('tilt' in d) setTilt(!tilting());
    else if (d.open) settings(!panel);
    else if ('close' in d) settings(false);
    else if ('walk' in d) { if (screen !== 'lobby') open('lobby'); void ph.side().then(() => { if (phone) fetchGame(); void learn(() => hint()); }); }
    else if (d.seen) seen(d.seen);
    else if (d.go) leave(d.go as Screen);
    else if (d.way) { mode = d.way === 'practice' ? { kind: 'practice', map: 0 } : { kind: 'create' }; open('match'); }
    else if (d.mode) { mode = d.mode === 'practice' ? { kind: 'practice', map: 0 } : { kind: d.mode as 'quick' | 'create' }; draw(); paint(); }
    else if (d.map) { mode = { kind: 'practice', map: Number(d.map) }; draw(); paint(); }
    else if (d.tab) { tab = d.tab; paint(); void loadBoard(); }
    else if (d.kind) { kind = d.kind; sel = kind === 'rushling' ? look() : LOOKS.filter((l) => l.kind === kind).findIndex((l) => l.id === wearing()[kind] && mis?.owned.some((o) => o.item === l.id)); paint(); }
    else if (d.sel) { sel = Number(d.sel); if (kind === 'rushling') scene?.wear(sel, RUSHLINGS[sel][2]); paint(); }
    else if ('wear' in d) { if (kind === 'rushling') { worn = sel; save(KEY.worn, String(sel)); } else putOn(kind, sel < 0 ? '' : LOOKS.filter((l) => l.kind === kind)[sel].id); draw(); paint(); }
    else if (d.mis) { seeing = d.mis; paint(); }
  }
  /** From the result: a new rank shows itself before the lobby does. */
  const leave = (k: Screen) => { if (k === 'lobby' && screen === 'result' && up) void ascend('lobby'); else open(k); };

  // ---- a new rank: the poster is made first, behind the result, then the show plays and hands it over
  const ASIDE = 0.185; // the show moves to the left, the poster comes to the right
  const ranked = (w: Won) => { won = w; if (print) URL.revokeObjectURL(print.url); print = null; printing = makePrint(w); };
  const makePrint = async (w: Won) => {
    try {
      for (let i = 0; i < 30 && !scene && !no3d && !gone; i++) await wait(100); if (gone) return;
      const who = look(), shot = scene ? await scene.hold(B.W, B.H, who, POSE[w.tier], scene.forge(w.from, w.tier)) : await flatShot(w, who), blob = await develop(w, shot); if (!gone && won === w) print = { blob, url: URL.createObjectURL(blob), text: caption(w), file: fileOf(w), link: linkOf(w, who) };
    } catch (e) { console.warn('[lobby] rank poster:', e); }
  };
  const ascend = async (then: Screen) => {
    if (!won || state !== 'idle') return; up = false; rose = false; onward = then; const w = won; open('rankup'); const mine = riseTurn;
    await Promise.race([printing, wait(4000)]); if (gone || mine !== riseTurn) return; // the poster borrows the emblem, so it is finished first
    if (scene) await scene.climb(w.from, w.tier); else await wait(calm ? 300 : 1400); if (!gone && mine === riseTurn) await risen();
  };
  /** The new emblem stands: its name, a photo, and the photo is the poster. */
  const risen = async () => {
    if (rose) return; const mine = riseTurn; rose = true; counted = true; if (print && !lb.classList.contains('l-small')) scene?.glide(ASIDE); paint(); if (calm) { ui.querySelector<HTMLElement>('[data-onward]')?.focus({ preventScroll: true }); return; }
    await wait(1000); if (gone || mine !== riseTurn) return; if (print) sound('photo'); await wait(800); if (!gone && mine === riseTurn) ui.querySelector<HTMLElement>('[data-onward]')?.focus({ preventScroll: true }); // later than the last press that hurried the show
  };

  // ---- the chest. Press 1 puts the prize into it, press 3 takes it out: both on the server, and only then it shows
  // /lobby?chest=demo on localhost: one of each prize to look at. Nothing is asked from the server and nothing becomes yours.
  const here = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), demo = here && q0.get('chest') === 'demo';
  // /lobby?rankup=1 to 6 on localhost: the show of that rank, with made-up points
  const tryRank = here ? Math.min(6, Number(q0.get('rankup')) || 0) : 0;
  const samples = (): S.Box[] => [...['puff.mint', 'title.finalist', 'confetti.star'].map((i) => LOOKS.find((l) => l.id === i)!).map((l) => S.boxOf({ id: l.id, item: l.id, kind: l.kind, name: l.name })), S.boxOf({ id: 'sock', item: 'sock', kind: 'sock', name: 'A lonely sock' })];
  const openBoxes = (list: S.Box[]) => { boxes = list; open('chest'); };
  const newBox = () => { boxTurn++; hits = 0; out = false; err = ''; if (scene) { if (flat && boxAt) scene.mount(gl, 'idle'); flat = false; scene.box(); } else flat = true; };
  const press = (by: number) => {
    if (out || hits >= 3 || screen !== 'chest') return; const n = flat || !scene ? hits + 1 : scene.press();
    hits = n; err = ''; if (n === 1) { claimed = take(); claimed.catch(() => {}); } paint(); if (by === 2) ui.querySelector<HTMLElement>('[data-press="1"]')?.focus({ preventScroll: true }); if (n >= 3) void unlock(false);
  };
  const take = async () => { if (demo) return; const id = boxes[boxAt].id; if (mis?.missions.some((x) => x.id === id && x.state === 'ready')) mis = await mission('claim', id); };
  const unlock = async (skip: boolean) => {
    if (out || (skip && hits >= 3)) return; if (skip && !hits) { claimed = take(); claimed.catch(() => {}); } hits = 3; paint();
    const mine = boxTurn, b = boxes[boxAt], t = performance.now();
    try {
      await claimed; if (!demo) { mis = await mission('open', b.id); const p = mis.owned.find((x) => x.id === b.id); if (!p) throw new Error('the server did not give it'); boxes[boxAt] = S.boxOf(p); }
      if (!skip && !calm) await wait(Math.max(0, 800 - (performance.now() - t))); if (gone || mine !== boxTurn) return draw();
      const x = boxes[boxAt]; if (!flat) await scene?.reveal({ ...x, img: x.kind === 'character' ? RUSHLINGS[TUMBLE][2] : undefined, tint: LOOKS.find((l) => l.id === x.item)?.tint }); if (gone || mine !== boxTurn) return;
      out = true; draw(); paint(); ui.querySelector<HTMLElement>('.l-chest .l-b1')?.focus({ preventScroll: true });
    } catch (e) { if (gone || mine !== boxTurn) return; console.warn('[lobby] chest:', e); if (!flat) scene?.refuse(); hits = 0; err = 'It did not open. Try again.'; paint(); ui.querySelector<HTMLElement>('[data-press="1"]')?.focus({ preventScroll: true }); }
  };
  const next = () => { if (boxAt + 1 < boxes.length) { boxAt++; newBox(); paint(); ui.querySelector<HTMLElement>('[data-press="1"]')?.focus({ preventScroll: true }); } else open('lobby'); };

  // ---- the poster booth: the 3D picture is taken again only when place, character or pose change; the words are drawn on top of it
  const drawPoster = async () => {
    const mine = ++shotTurn, of = [poster.bg, poster.who, poster.pose, !!scene].join();
    try {
      if (of !== shotOf || !shot) { const s = await B.shoot(poster, scene, POSTER); if (gone || mine !== shotTurn || screen !== 'poster') return; shot = s; shotOf = of; }
      const c = root.querySelector<HTMLCanvasElement>('#l-pv'); if (c) await B.compose(c, shot, B.rude(poster.text) ? '' : poster.text, B.rude(name) ? '' : name);
    } catch (e) { console.warn('[lobby] poster:', e); }
  };
  const repose = (p: Partial<B.Poster>) => { poster = { ...poster, ...p }; paint(); };
  const onType = (e: Event) => {
    const i = e.target as HTMLInputElement; if (screen === 'profile') return prof.input(i); if (i.id !== 'l-pl') return; poster.text = B.clean(i.value); if (i.value !== poster.text && !(e as InputEvent).isComposing) i.value = poster.text; const bad = B.rude(poster.text);
    $('#l-pe').textContent = bad ? 'Pick other words for your poster.' : ''; $<HTMLButtonElement>('[data-poster]').disabled = bad; for (const b of root.querySelectorAll<HTMLElement>('[data-line]')) b.setAttribute('aria-pressed', String(B.LINES[+b.dataset.line!] === poster.text)); void drawPoster();
  };
  root.addEventListener('input', onType);
  const sharePoster = async (b: HTMLButtonElement) => {
    b.disabled = true;
    try {
      await drawPoster(); const blob = await new Promise<Blob | null>((ok) => $<HTMLCanvasElement>('#l-pv').toBlob(ok, 'image/png')); if (gone || screen !== 'poster') return; if (!blob) throw new Error('no picture');
      showShare(blob, B.words, 'fall-rush-poster.png');
    } catch (e) { console.warn('[lobby] poster:', e); if (b.isConnected) b.textContent = 'TRY AGAIN'; } finally { b.disabled = false; }
  };

  // ---- share on X: the page makes the picture, the player posts it
  const files = (p: Pic | null) => phone && !!p && !!navigator.canShare?.({ files: [new File([p.blob], p.file, { type: 'image/png' })] });
  const showShare = (blob: Blob, text: string, file: string) => { unshare(); picture = { blob, url: URL.createObjectURL(blob), text, file }; const e = $('#l-share'); html(e, S.share(picture.url, text, files(picture), file.includes('poster'))); e.hidden = false; e.querySelector<HTMLElement>('[data-post]')?.focus(); };
  const makeShare = async (b: HTMLButtonElement | HTMLElement) => {
    const x = boxes[boxAt], mine = boxTurn; (b as HTMLButtonElement).disabled = true;
    try {
      const shot = scene && !flat ? scene.photo(1200, 675, x.kind === 'character' ? -0.16 : -0.2) : null, blob = await card(x, name, shot, x.kind === 'character' ? RUSHLINGS[TUMBLE][2] : S.CHEST); if (gone || mine !== boxTurn) return;
      showShare(blob, words(x), 'fall-rush.png');
    } catch (e) { console.warn('[lobby] share:', e); if (b.isConnected) b.textContent = 'Not made. Try again'; } finally { (b as HTMLButtonElement).disabled = false; }
  };
  const unshare = (focus = false) => { if (!picture) return; URL.revokeObjectURL(picture.url); picture = null; const e = $('#l-share'); e.hidden = true; html(e, ''); if (focus) ui.querySelector<HTMLElement>('[data-share],[data-poster]')?.focus(); };
  const post = async (p: Pic | null) => {
    if (!p) return; const say = (s: string) => { const e = root.querySelector('#l-sn'); if (e) e.textContent = s; }, text = p.text;
    if (p.link && phone) { const w = window.open(postUrl(text, p.link), '_blank'); if (w) w.opener = null; say(w ? 'The poster shows under your post by itself.' : 'Your browser stopped the new window. Allow it and press again.'); return; } // the X app drops the words when it gets a picture, so here the link brings the poster
    if (files(p)) { try { await navigator.share({ files: [new File([p.blob], p.file, { type: 'image/png' })], text: `${text} https://fallrush.fun` }); } catch { /* closed by the player */ } return; }
    let copied = false; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': p.blob })]); copied = true; } catch { /* not allowed here */ }
    const w = window.open(postUrl(text, p.link), '_blank'); if (w) w.opener = null;
    say(!w ? 'Your browser stopped the new window. Allow it and press again.'  : p.link ? (copied ? `The poster shows under your post. Want the one with your name? Paste it in with ${/Mac/.test(ua) ? 'Cmd' : 'Ctrl'} + V.` : 'The poster shows under your post by itself.') : copied ? `Picture copied. Paste it into your post with ${/Mac/.test(ua) ? 'Cmd' : 'Ctrl'} + V.` : 'Save the picture and add it to your post.');
  };
  const onSubmit = async (e: Event) => {
    e.preventDefault();
    if ((e.target as HTMLElement).id === 'l-pf') { name = cleanName($<HTMLInputElement>('#l-pn').value); save(KEY.name, name); draw(); paint(); const b = $('#l-pf button'); b.textContent = 'Saved'; setTimeout(() => { b.textContent = 'Save'; }, 1400); return; }
    if ((e.target as HTMLElement).id === 'l-nf') { name = cleanName($<HTMLInputElement>('#l-ni').value); save(KEY.name, name); draw(); settings(false); return; }
    const code = cleanCode($<HTMLInputElement>('#l-ci').value), err = $('#l-ce');
    if (!code) { err.textContent = 'A code has 4 to 8 letters or numbers.'; return; }
    err.textContent = 'Looking for the room';
    const r = await api('/room/' + code).catch(() => ({ ok: false, error: 'no answer from the server, try again' }));
    if (!err.isConnected) return;
    if (!r.ok) { err.textContent = r.error ?? 'No room with that code.'; return; }
    mode = { kind: 'join', code }; draw(); paint(); $('#l-go').focus();
  };
  root.addEventListener('submit', onSubmit);
  const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape' || state !== 'idle') return; if (picture) unshare(true); else if (panel) settings(false); else if (screen === 'rankup') { if (rose) open(onward); else scene ? scene.land() : void risen(); } else if (screen !== 'lobby') leave('lobby'); };
  addEventListener('keydown', onKey); addEventListener('resize', size);

  draw(); size(); mark('shown');
  // who you are (only someone who has played has a wallet), then the numbers, then the match you just left
  if (wanted) { history.replaceState({}, '', HOME); if (wanted !== 'board') { prof.tab = ({ key: 'key', caps: 'caps', wallet: 'wallet' } as Record<string, PTab>)[wanted] ?? 'you'; open('profile'); } }
  void guestWallet().then(async (w) => { me = w; if (screen === 'profile') prof.open(), paint(); await refresh(); if (gone) return; if (wanted === 'board' && screen === 'lobby') open('board'); wanted = null; hint(); void watchResult(); });
  void air();
  import('../lobby/scene').then(({ LobbyScene }) => {
    if (gone || state === 'playing') return;
    scene = new LobbyScene(); (window as any).__fr.scene = scene;
    scene.paint(colour); scene.wear(look(), RUSHLINGS[look()][2]); scene.shift(screen === 'rushlings' ? 0.2 : 0);
    if (!walking && (screen === 'lobby' || screen === 'rushlings')) scene.mount(gl, state === 'idle' ? 'idle' : 'warm'); mark('scene'); if (screen === 'poster') paint();
    // the other screens' pictures, ready before they are needed
    setTimeout(() => { if (!gone) pictures = [...Object.values(S.BG), ...S.TIERS.map((t) => t[2])].map((u) => { const i = new Image(); i.src = u; void i.decode().catch(() => {}); return i; }); }, 600);
  }).catch((e) => { no3d = true; console.warn('[lobby] no 3D here, the picture stays:', e); }).finally(() => { gl.classList.remove('l-wait'); if (tryRank && !gone) { ranked({ from: tryRank - 1, tier: tryRank, name: tryRank > 4 ? S.TIERS[tryRank][0] : `${S.TIERS[tryRank][0]} IV`, pts: tryRank * 400 + 30, season: 'Pre-season', out: 'second', by: name || 'Guest' }); void ascend('lobby'); } if (demo && !gone) openBoxes([S.boxOf({ id: 'tumble', item: 'char.tumble', kind: 'character', name: 'Tumble' }), ...samples()]); if (!phone && !(navigator as any).connection?.saveData) fetchGame(); /* a phone may pay for its data: there the first tap on full screen or START starts it */ if (back) void go(); });

  return () => {
    gone = true; untilt(); ph.free(); clearTimeout(airT); turn++; stop.abort(); observer?.disconnect(); unlisten(); walking?.free(); walking = null; scene?.free(); scene = null;
    root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); root.removeEventListener('input', onType);
    if (print) URL.revokeObjectURL(print.url); removeEventListener('keydown', onKey); removeEventListener('resize', size); removeEventListener('fallrush', onGame);
    top.style.display = foot.style.display = ''; document.title = title;
    if (state === 'opening' || state === 'playing') location.reload(); // the game cannot be stopped any other way
  };
}
