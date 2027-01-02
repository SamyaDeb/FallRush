// The lobby's full screens (docs/24 §4), as plain templates: the page (pages/lobby.ts) owns the state and the clicks.
import { tilting } from '../lib/tilt';
import { esc } from '../lib/chain';
import { LOOKS, wearing, type Board, type Line, type Look, type Mission, type Missions, type Rank, type Row, type Season } from './data';
import eBronze from './img/rank-bronze.webp';
import eSilver from './img/rank-silver.webp';
import eGold from './img/rank-gold.webp';
import ePlatinum from './img/rank-platinum.webp';
import eDiamond from './img/rank-diamond.webp';
import eAce from './img/rank-ace.webp';
import eUnfallen from './img/rank-unfallen.webp';
import bCap from './img/bg-cap.webp';
import bGate from './img/bg-cap-gate.webp';
import bGoo from './img/bg-goo.webp';
import bStar from './img/bg-star.webp';
import bLow from './img/bg-star-low.webp';
import bLid from './img/bg-lid.webp';
import rBolt from './img/r-bolt.webp';
import rSplash from './img/r-splash.webp';
import rSunny from './img/r-sunny.webp';
import rMinty from './img/r-minty.webp';
import rGrape from './img/r-grape.webp';
import rTumble from './img/r-tumble.webp';
import CHEST from './img/chest.webp';
import { COATS } from './coats';
export { CHEST };

export const BG = { cap: bCap, gate: bGate, goo: bGoo, star: bStar, low: bLow, lid: bLid };
export const TIERS: [string, string, string][] = [['Bronze', '0 points', eBronze], ['Silver', '400 points', eSilver], ['Gold', '800 points', eGold], ['Platinum', '1,200 points', ePlatinum], ['Diamond', '1,600 points', eDiamond], ['Ace', '2,000 points', eAce], ['Unfallen', 'Top 10, 2,400 points', eUnfallen]];
// the same five, in the same order, as the game's own picker (CosmeticPresets.cs); 5 = Tumble, who is earned
export const RUSHLINGS: [string, string, string][] = [
  ['Bolt', 'Goggles down, first off the line.', rBolt], ['Splash', 'Spins up the propeller and dives in.', rSplash], ['Sunny', 'Chef hat on, zero fear of mallets.', rSunny],
  ['Minty', 'Hears the hazard before it hits.', rMinty], ['Grape', 'Night-shift goggles, sneaky fast.', rGrape], ['Tumble', 'Trips over his own tail, gets up first.', rTumble],
];
export const TUMBLE = 5;
/** [name, what you do, who stays, picture, the map's key in the game] in the order they are played. */
export const ARENAS: [string, string, string, string, string][] = [
  ['Capsule Run', 'Race to the finish', '12 → 8 players', bCap, 'BlockPartyDash'], ['Goo Tower', 'Climb above the goo', '8 → 5 players', bGoo, 'GooTower'],
  ['Star Fountain', 'Collect the most stars', '5 → 3 players', bStar, 'StarScramble'], ['Lid Flip Final', 'Be the last one standing', '1 Crown', bLid, 'CrumbleShelf'],
];

const P = {
  back: 'M15 5l-7 7 7 7', rank: 'M12 3l3 5 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z', board: 'M5 20V11M12 20V4M19 20v-6', suit: 'M8 21h8a3 3 0 003-3V10a7 7 0 00-14 0v8a3 3 0 003 3zM5 13h14', mission: 'M5 4h14v17H5zM9 9h6M9 14h6',
  watch: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6', gear: 'M12 8a4 4 0 100 8 4 4 0 000-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', swap: 'M4 8h14l-4-4M20 16H6l4 4',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', check: 'M4 12l6 6L20 6', users: 'M9 11a4 4 0 100-8 4 4 0 000 8M2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 20a6 6 0 00-5-6', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', next: 'M9 5l7 7-7 7',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.500 6.500a8 8 0 010 11', mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5', save: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  pic: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8.500v.1',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 3', close: 'M6 6l12 12M18 6L6 18', crown: 'M4 18h16l1-10-5 4-4-7-4 7-5-4z', help: 'M12 3a9 9 0 100 18 9 9 0 000-18M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.2', me: 'M12 12a4 4 0 100-8 4 4 0 000 8M4 21a8 8 0 0116 0',
};
export const ic = (n: keyof typeof P, s = 24) => `<svg class="l-ic" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="${P[n]}"/></svg>`;
export const em = (tier: number, h: number, cls = '') => `<img class="l-em ${cls}" src="${TIERS[tier][2]}" alt="${TIERS[tier][0]}" style="height:${h}px">`;
const num = (n: number) => n.toLocaleString('en-US');
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const tone = (n: number) => (n > 0 ? 'l-g' : n < 0 ? 'l-r' : '');
export const full = (r: { rank: string; step: string }) => `${r.rank} ${r.step}`.trim();
export const bar = (k: number, cls = '') => `<div class="l-bar ${cls}"><i style="width:${Math.max(0, Math.min(1, k)) * 100}%"></i></div>`;
/** How full the bar to the next step is. Ace has no steps: its bar runs to Unfallen. */
export const fill = (r: Rank) => (r.toStep == null ? Math.min(1, (r.pts - 2000) / 400) : (r.pts % 100) / 100);
export const left = (s: Season | undefined) => {
  if (!s) return '';
  const h = Math.floor((s.endsAt - Date.now()) / 3.6e6), t = h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} h` : 'less than an hour';
  return s.n ? `${t} left` : `Season 1 starts in ${t}`;
};
const toNext = (r: Rank) => (r.toStep == null ? (r.tier === 6 ? 'You hold one of the 10 seats' : 'Top 10 with 2,400 points becomes Unfallen') : r.toTier === r.toStep ? `${r.toStep} points to ${r.nextTier}` : `${r.toStep} points to the next step, ${r.toTier} to ${r.nextTier}`);
export const safe = (tier: number) => (tier < 2 ? `You never lose points in ${TIERS[tier][0]}.` : `You cannot drop below ${TIERS[Math.min(5, tier)][0]} this season.`);

export const top = (t: string, right = '') => `<div class="l-tt"><button class="l-back" data-go="lobby" aria-label="Back to the lobby">${ic('back')}</button><h1 class="l-h2">${t}</h1><span class="l-sp"></span>${right}</div>`;
export const scr = (k: string, pic: string, shade: string, html: string) => `<div class="l-scr l-${k}"><div class="l-bg" style="background-image:url(${pic})"></div><div class="l-shade ${shade}"></div>${html}</div>`;
const line = (a: string, b: string, c = '') => `<div class="l-line"><span>${a}</span><b class="${c}">${b}</b></div>`;
const wait = (t: string) => `<div class="l-p l-cut l-empty">${t}</div>`;

// ------------------------------------------------------------------ choose a match
export type Mode = { kind: 'quick' } | { kind: 'create' } | { kind: 'join'; code: string } | { kind: 'practice'; map: number };
export function match(mode: Mode, rank: Rank | null, practice: boolean): string {
  const pick = (k: string, t: string, s: string) => `<button class="l-p l-cut l-way" data-mode="${k}" aria-pressed="${mode.kind === k || (k === 'create' && mode.kind === 'join')}"><b class="l-h3">${t}</b><span class="l-s">${s}</span></button>`;
  const alone = mode.kind === 'practice', friends = mode.kind === 'create' || mode.kind === 'join';
  const code = `<form class="l-p l-code" id="l-cf"><b class="l-h3">Have a code?</b><div class="l-row"><input id="l-ci" maxlength="8" autocomplete="off" spellcheck="false" aria-label="Room code" placeholder="CODE" value="${mode.kind === 'join' ? esc(mode.code) : ''}"><button class="l-b2">Join</button></div><p class="l-s l-err" id="l-ce" role="alert"></p></form>`;
  const low = alone ? `<div class="l-p l-cut l-win">${ic('shield', 56)}<div class="l-col"><b class="l-h2">Practice ${ARENAS[mode.map][0]}</b><span class="l-s">Alone, no timer, nobody watching. Falls put you back. No rank points.</span></div></div>`
    : friends ? `<div class="l-p l-cut l-win">${ic('users', 56)}<div class="l-col"><b class="l-h2">${mode.kind === 'join' ? `Room ${esc(mode.code)}` : 'Your own room'}</b><span class="l-s">${mode.kind === 'join' ? 'START takes you in. The host starts the match.' : 'START opens the room and gives you a link for your friends. You start the match. Bots fill the empty seats.'} No rank points.</span></div></div>`
    : rank ? `<div class="l-p l-cut l-win">${em(rank.tier, 100)}<div class="l-col"><b class="l-h2">What you can win at ${full(rank)}</b><span class="l-s">Points for how far you get. ${safe(rank.tier)}</span></div>${(['r1', 'r2', 'r3', 'crown'] as const).map((k, i) => { const p = rank.pay.find((x) => x.k === k)!.pts; return `<div class="l-pay"><b class="l-h2 ${k === 'crown' ? 'l-y' : tone(p)}">${sign(p)}</b><span class="l-s">${['Out in R1', 'Out in R2', 'Out in R3', 'Crown'][i]}</span></div>`; }).join('')}</div>`
    : `<div class="l-p l-cut l-win"><div class="l-col"><b class="l-h2">Win the Crown</b><span class="l-s">12 players, 4 rounds. The last one standing wins it.</span></div></div>`;
  return scr('match', bCap, 'l-dark', `${top('Choose a match')}<div class="l-body">
    <div class="l-ways">${pick('quick', 'Quick match', `${rank ? 'Ranked. ' : ''}Bots fill the empty seats.`)}${pick('create', 'Play with friends', `A private room with a code.${rank ? ' No rank points.' : ''}`)}${practice ? pick('practice', 'Practice', 'Any arena, alone, no timer.') : ''}${friends ? code : ''}</div>
    <div class="l-side"><div class="l-arenas">${ARENAS.map((a, i) => { const inner = `<span class="l-pic" style="background-image:url(${a[3]})"></span><span class="l-col"><span class="l-s">${alone ? 'Arena' : 'Round'} ${i + 1}</span><b class="l-h3">${a[0]}</b><span class="l-s">${a[1]}</span><b class="l-h3 l-y">${alone ? (mode.map === i ? 'Selected' : 'Select') : a[2]}</b></span>`; return alone ? `<button class="l-p l-arena" data-map="${i}" aria-pressed="${mode.map === i}">${inner}</button>` : `<div class="l-p l-arena">${inner}</div>`; }).join('')}</div>${low}</div></div>
    <button class="l-b1 l-cut l-start" id="l-go">START</button>`);
}

// ------------------------------------------------------------------ how to play: always one click away in the lobby
const TIPS = ['Dive over the last gaps', 'The inner lanes are safer', 'Gold stars are worth 3', 'A yellow lid is about to flip'];
export function guide(rank: Rank | null, more: string): string {
  const k = (t: string, w = false) => `<span class="l-key ${w ? 'l-w' : ''}">${t}</span>`, how = (keys: string, t: string, s: string) => `<div class="l-p l-how"><div class="l-row"><b class="l-h3">${t}</b><span class="l-sp"></span><div class="l-keys">${keys}</div></div><span class="l-s">${s}</span></div>`;
  const pays = rank ? (['r1', 'r2', 'r3', 'crown'] as const).map((x, i) => { const p = rank.pay.find((y) => y.k === x)!.pts; return `<div class="l-pay"><b class="l-h2 ${x === 'crown' ? 'l-y' : tone(p)}">${sign(p)}</b><span class="l-s">${['Out in R1', 'Out in R2', 'Out in R3', 'Crown'][i]}</span></div>`; }).join('') : '';
  return scr('guide', bGoo, 'l-dark', `${top('How to play', `<a class="l-s l-time" href="${more}" target="_blank" rel="noopener">Full guide with pictures ${ic('next', 16)}</a>`)}<div class="l-body">
    <div class="l-ways">${how(k('W') + k('A') + k('S') + k('D'), 'Move', 'The mouse looks around.')}${how(k('Space', true), 'Jump', 'Over gaps and arms.')}${how(k('Space', true) + k('Shift', true), 'Dive', 'Press Shift in the air to reach further.')}${how(k('Cmd / Ctrl', true), 'Show the cursor', 'To press buttons or leave.')}</div>
    <div class="l-side"><div class="l-arenas">${ARENAS.map((a, i) => `<div class="l-p l-arena"><span class="l-pic" style="background-image:url(${a[3]})"></span><span class="l-col"><span class="l-s">Round ${i + 1}</span><b class="l-h3">${a[0]}</b><span class="l-s">${a[1]}</span><span class="l-s l-g">${TIPS[i]}</span><b class="l-h3 l-y">${a[2]}</b></span></div>`).join('')}</div>
      <div class="l-p l-cut l-win">${rank ? em(rank.tier, 100) : ''}<div class="l-col"><b class="l-h2">${rank ? 'Get further, earn points' : 'Win the Crown'}</b><span class="l-s">${rank ? `400 points take you from ${TIERS[0][0]} to ${TIERS[1][0]}. ${safe(rank.tier)}` : '12 players, 4 rounds. Falling puts you back, being too slow puts you out.'}</span></div>${pays}</div></div></div>
    <button class="l-b1 l-cut l-start" id="l-try" data-walk>TRY THE MOVES</button>`);
}

// ------------------------------------------------------------------ rank
const PLACE: Record<string, string> = { crown: '1st', second: '2nd', third: '3rd', r3: 'Top 5', r2: 'Top 8', r1: 'Round 1', left: 'Skipped' };
export function rank(r: Rank): string {
  r = { ...r, pay: r.pay.map((p) => (p.k === 'left' ? { ...p, label: 'Left at the start or did not play' } : p)) }; /* a server that still sends the old words */
  const log = r.log.slice(0, 5).map((l) => `<a class="l-last" href="/receipt/${l.m}" data-link title="Open the match record"><b>${PLACE[l.out]}</b><span>${ARENAS[l.map][0]}</span><b class="${tone(l.to - l.from)}">${sign(l.to - l.from)}</b></a>`).join('');
  return scr('rank', bLow, 'l-dark', `${top('Rank', `<span class="l-s l-time">${ic('clock', 18)}${r.season.name}, ${left(r.season)}</span>`)}<div class="l-body">
    <div class="l-p l-cut2 l-mine">${em(r.tier, 206, 'l-pop')}<b class="l-h1">${full(r)}</b><div class="l-row l-wide"><b>${num(r.pts)}</b>${bar(fill(r))}<b>${r.toStep == null ? '2,400' : num(r.pts + r.toStep)}</b></div><span class="l-s">${toNext(r)}</span></div>
    <div class="l-p l-cut l-list"><b class="l-h3">How points work at ${TIERS[Math.min(5, r.tier)][0]}</b>${r.pay.map((p) => line(p.label, sign(p.pts), p.k === 'crown' ? 'l-y' : tone(p.pts))).join('')}<span class="l-s l-tip">${ic('shield', 20)}${safe(r.tier)}</span><span class="l-s l-tip">${ic('check', 20)}Leave any time. Every round you passed counts.</span></div>
    <div class="l-p l-cut l-list"><b class="l-h3">Last matches</b>${log || '<span class="l-s l-tip">Your quick matches show up here, with the points each one gave.</span>'}<span class="l-sp"></span>${r.past.length ? `<span class="l-s">Best rank in ${r.past[0].s ? `Season ${r.past[0].s}` : 'the pre-season'}: ${TIERS[r.past[0].best][0]}</span>` : '<span class="l-s">First match of the day: +20 up to Gold. Each real player you outlast: +5.</span>'}</div>
    <div class="l-tiers">${TIERS.map((t, i) => `<div class="l-tier ${i === r.tier ? 'l-on' : i > r.tier ? 'l-off' : ''}"><img class="l-em" src="${t[2]}" alt=""><b class="l-h3">${t[0]}</b><span class="l-s">${i < r.tier ? 'Reached' : t[1]}</span></div>`).join('')}</div></div>`);
}

// ------------------------------------------------------------------ leaderboard
const MEDAL = ['#FFC94A', '#D7E0EE', '#E0A178'];
const row = (r: Row, week: boolean, mine = false) => `<div class="l-tb ${mine ? 'l-own l-cut' : r.place === 1 ? 'l-first' : ''} ${r.me && !mine ? 'l-sel' : ''}"><span class="l-place" ${mine || r.place > 3 ? '' : `style="color:${MEDAL[r.place - 1]}"`}>${r.place}</span>${em(r.tier, 44)}<b class="l-nm">${esc(r.name)}<small>${r.me ? 'you' : esc(r.tail)}</small></b><span class="l-n">${r.crowns}</span><b class="l-n">${week ? sign(r.pts) : num(r.pts)}</b></div>`;
export const TABS: [string, string][] = [['season', 'Season'], ['week', 'This week'], ['near', 'Near you']];
export function board(b: Board | null | undefined, tab: string, me: { name: string; img: string }): string {
  const week = tab === 'week', r = b?.rows ?? [];
  const body = b === undefined ? `<div class="l-slow">${wait('Loading the board')}</div>` : b === null ? wait('The leaderboard did not answer. Try again in a moment.')
    : !r.length ? wait(tab === 'near' ? 'Play a quick match to get a place. Then you see who is just above and below you.' : week ? 'Nobody has won points this week yet. The first match takes first place.' : 'Nobody is on the board yet. The first match takes first place.')
    : `<div class="l-tb l-thead"><span>Place</span><span></span><span>Player</span><span class="l-n">Crowns</span><span class="l-n">${week ? 'Won' : 'Points'}</span></div><div class="l-rows" tabindex="0">${r.map((x) => row(x, week)).join('')}</div>`;
  const own = !b || tab === 'near' ? '' : b.me ? row(b.me, week, true) : r.length ? `<div class="l-tb l-own l-cut l-none"><b>${esc(me.name || 'You')}: no place yet. Your next quick match counts.</b></div>` : '';
  const first = r.find((x) => x.place === 1);
  return scr('board', bLow, 'l-side-dark', `${top('Leaderboard', b ? `<span class="l-s l-time">${ic('clock', 18)}${b.season.name}, ${left(b.season)}</span>` : '')}<div class="l-body">
    <div class="l-lead">${first && tab !== 'near' ? `${em(first.tier, 250, 'l-pop')}<div class="l-p l-cut"><b class="l-h3">${esc(first.name)}</b><span class="l-s">${week ? 'Most points this week' : '1st this season'}</span></div>` : b === undefined ? '' : `<img class="l-hero2" src="${me.img}" alt="">`}</div>
    <div class="l-table">${body}${own}</div>
    <div class="l-tabs">${TABS.map(([k, t]) => `<button class="l-p" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}<div class="l-p l-unf">${em(6, 92)}<b class="l-h3">Unfallen</b><span class="l-s">The top 10 with 2,400 points or more. Given every day at 00:00 UTC.</span></div></div></div>`);
}

// ------------------------------------------------------------------ Rushlings, titles, clouds, confetti
const item = (l: Look) => (l.kind === 'puff' ? `<svg viewBox="0 0 64 48" width="92" height="69" aria-hidden="true"><g fill="${l.tint}" stroke="#150A2B" stroke-width="3"><path d="M17 40a11 11 0 01-2-21 15 15 0 0127-6 13 13 0 0117 12 9 9 0 01-5 15z"/></g></svg>`
  : l.kind === 'confetti' ? `<svg viewBox="0 0 64 64" width="84" height="84" aria-hidden="true">${['#FF3EA5', '#3FA9F5', '#5BE3B5', '#9C6BFF', '#FFA51F', '#FFD21F'].map((c, i) => { const a = (i * 60 - 90) * Math.PI / 180, x = 32 + Math.cos(a) * 21, y = 32 + Math.sin(a) * 21; return l.id.endsWith('candy') ? `<circle cx="${x}" cy="${y}" r="7" fill="${c}"/>` : `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2" fill="${c}" transform="rotate(${i * 25} ${x} ${y})"/>`; }).join('')}<path d="M32 22l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#FFD21F"/></svg>`
  : `<svg viewBox="0 0 64 64" width="76" height="76" aria-hidden="true"><path d="M20 36l-6 22 12-5 6 9 6-9 12 5-6-22z" fill="#FF4D9D"/><circle cx="32" cy="26" r="20" fill="#FFD21F" stroke="#150A2B" stroke-width="3"/><circle cx="32" cy="26" r="11" fill="#FFF6E6"/></svg>`);
/** What earns an item, in the server's own words, so the lobby never promises an old rule. */
export const howTo = (item: string, m: Missions | null) => ((m?.missions ?? NEW).find((x) => x.item === item)?.title ?? LOOKS.find((l) => l.id === item)?.how ?? 'Play').replace(/: get .*/, '').replace(/^First match$/, 'Play your first match');
export const KINDS: [string, string][] = [['rushling', 'Rushlings'], ['title', 'Titles'], ['puff', 'Landing clouds'], ['confetti', 'Confetti']];
const NONE: Record<string, [string, string]> = { title: ['No title', 'Just your name.'], puff: ['Plain cloud', 'The one everybody starts with.'], confetti: ['Plain confetti', 'The one everybody starts with.'] };
export function rushlings(tab: string, sel: number, worn: number, m: Missions | null): string {
  const mine = new Set((m?.owned ?? []).map((x) => x.item)), on = wearing();
  let name = '', text = '', cards = '', locked = false, now = false;
  if (tab === 'rushling') {
    [name, text] = RUSHLINGS[sel]; locked = sel === TUMBLE && !mine.has('char.tumble'); now = sel === worn;
    if (locked) text = `${howTo('char.tumble', m)} to get him.`;
    cards = RUSHLINGS.map((r, i) => { const lock = i === TUMBLE && !mine.has('char.tumble'); return `<button class="l-p l-pickc ${lock ? 'l-locked' : ''}" data-sel="${i}" aria-pressed="${i === sel}"><img src="${r[2]}" alt="">${lock ? ic('lock', 34) : i === worn ? `<i>${ic('check', 20)}</i>` : ''}<b class="l-h3">${r[0]}</b></button>`; }).join('');
  } else {
    const all = LOOKS.filter((l) => l.kind === tab), at = sel < 0 ? null : all[sel], cur = on[tab] ?? '';
    [name, text] = at ? [at.name, mine.has(at.id) ? 'Yours.' : howTo(at.id, m) + ' to get it.'] : NONE[tab]; if (at && at.how.startsWith('A surprise') && !mine.has(at.id)) text = at.how + '.';
    locked = !!at && !mine.has(at.id); now = at ? cur === at.id : !cur || !mine.has(cur);
    cards = [null, ...all].map((l, i) => { const lock = !!l && !mine.has(l.id), w = l ? cur === l.id && !lock : !cur || !mine.has(cur); return `<button class="l-p l-pickc ${lock ? 'l-locked' : ''}" data-sel="${i - 1}" aria-pressed="${i - 1 === sel}"><span>${l ? item(l) : '<u></u>'}</span>${lock ? ic('lock', 34) : w ? `<i>${ic('check', 20)}</i>` : ''}<b class="l-h3">${l ? l.name : NONE[tab][0]}</b></button>`; }).join('');
  }
  return `<div class="l-scr l-rush"><div class="l-shade l-right-dark"></div>${top('Rushlings')}<div class="l-body"><div class="l-p l-cut l-who"><b class="l-h1">${name}</b><span class="l-s">${text}</span></div>
    <div class="l-pane"><div class="l-kinds">${KINDS.map(([k, t]) => `<button class="l-p" data-kind="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div><div class="l-grid">${cards}</div></div></div>
    ${tab === 'rushling' && !locked ? `<button class="l-b2 l-mk" data-go="poster">${ic('pic', 20)}Make a poster</button>` : ''}<button class="l-b1 l-cut l-wear" ${locked ? 'data-go="missions"' : 'data-wear'} ${now && !locked ? 'disabled' : ''}>${locked ? 'SEE MISSIONS' : now ? 'WORN' : 'WEAR'}</button></div>`;
}

// ------------------------------------------------------------------ missions
export function missions(m: Missions | null, fresh: Mission[], sel: string): string {
  const all = m?.missions ?? fresh, chest = new Map((m?.chest ?? []).map((p) => [p.id, p]));
  const open = all.filter((x) => x.state !== 'claimed' || chest.has(x.id)), done = all.filter((x) => x.state === 'claimed' && !chest.has(x.id));
  const sorted = [...open].sort((a, b) => Number(b.state !== 'open') - Number(a.state !== 'open'));
  const one = (x: Mission, off = false) => { const act = chest.has(x.id) || x.state === 'ready'; return `<div class="l-p l-mis ${act ? 'l-ready' : ''} ${off ? 'l-done' : ''} ${x.id === sel ? 'l-sel' : ''}"><button class="l-col" data-mis="${x.id}"><span class="l-row"><b class="l-h3">${x.group === 'day' ? 'Today: ' + x.title[0].toLowerCase() + x.title.slice(1) : x.title}</b><b>${Math.min(x.have, x.goal)} / ${x.goal}</b></span>${bar(x.have / x.goal, 'l-mint')}</button><div class="l-rew"><span class="l-s">Reward</span><b class="l-h3">${x.prize}</b></div>${act ? `<button class="l-b1 l-cut l-claim" data-chest="${x.id}">OPEN</button>` : `<span class="l-claim">${off ? ic('check', 26) : ''}</span>`}</div>`; };
  const at = all.find((x) => x.id === sel) ?? all.find((x) => x.id === 'tumble')!;
  const look = LOOKS.find((l) => l.id === at.item), pic = at.item === 'char.tumble' ? `<img class="l-hero2" src="${rTumble}" alt="Tumble, a small green dino">` : look ? `<div class="l-big">${item(look)}</div>` : `<div class="l-big"><b class="l-q">${at.group === 'day' ? at.goal > at.have ? '★' : ic('check', 90) : '?'}</b></div>`;
  const ready = chest.has(at.id) || at.state === 'ready';
  const side = `${pic}<b class="l-h1">${at.prize}</b><span class="l-s">${at.id === 'tumble' ? `A new character. ${howTo('char.tumble', m)} to get him.` : at.group === 'day' ? 'Five stamps fill a week card. A new day starts at 00:00 UTC.' : at.group === 'card' ? 'Stamps come from the daily missions. A full card holds a surprise.' : look ? ({ title: 'A title next to your name.', puff: 'The cloud you make when you land.', confetti: 'Your confetti when you win.' })[look.kind] : ''}</span>${`<div class="l-row l-wide">${bar(at.have / at.goal)}<b>${Math.min(at.have, at.goal)} / ${at.goal}</b></div>`}${ready ? '<b class="l-h3 l-y">It waits in your chest</b>' : ''}`;
  return scr('missions', bGoo, 'l-dark', `${top('Missions')}<div class="l-body"><div class="l-rows" tabindex="0">${m ? '' : '<div class="l-p l-hint">Your first match starts the count.</div>'}${sorted.map((x) => one(x)).join('')}${done.map((x) => one(x, true)).join('')}</div><div class="l-p l-cut2 l-prize">${side}</div></div>`);
}
/** What a player who has never played sees: the same list, all at zero (titles and goals: tools/indexer/missions.ts). */
export const NEW: Mission[] = ([['tumble', 'tumble', 'First match: get Tumble', 1, 'char.tumble', 'Tumble'], ['first', 'road', 'Play 3 matches', 3, 'title.fresh', 'Fresh Toy'], ['round1', 'road', 'Survive a round', 1, 'puff.mint', 'Mint Cloud'], ['round5', 'road', 'Survive 5 rounds in total', 5, 'confetti.star', 'Star Burst'], ['final', 'road', 'Reach a Final', 1, 'title.finalist', 'Finalist'], ['d.play2', 'day', 'Play 2 matches', 2, '', '1 stamp'], ['d.round', 'day', 'Survive a round', 1, '', '1 stamp'], ['d.friend', 'day', 'Play with another person', 1, '', '1 stamp'], ['card.1', 'card', 'Fill the week card', 5, '', 'Surprise']] as const)
  .map(([id, group, title, goal, it, prize]) => ({ id, group, title, have: 0, goal, state: 'open', item: it, prize }));

// ------------------------------------------------------------------ after a match
const RES: Record<string, [string, string, string]> = { crown: ['1st', 'You won the Crown', 'Last one standing in Lid Flip Final.'], second: ['2nd', 'You made it to the Final', 'One more and it was yours.'], third: ['3rd', 'You made it to the Final', 'Out in Lid Flip Final.'], r3: ['Top 5', 'You made it to round 3', 'Out in Star Fountain.'], r2: ['Top 8', 'You made it to round 2', 'Out in Goo Tower.'], r1: ['Round 1', 'Out in round 1', 'Out in Capsule Run.'], left: ['Round 1', 'You left or did not play', 'Play a round to get its points.'] };
const C = 2 * Math.PI * 176;
const ROMAN = ['IV', 'III', 'II', 'I'];
/** The rank at a number of points, in words (the same steps as tools/indexer/ranks.ts). Unfallen is given, not counted. */
const at = (pts: number) => (pts >= 2000 ? 'Ace' : `${TIERS[Math.floor(pts / 400)][0]} ${ROMAN[Math.floor((pts % 400) / 100)]}`);
/** up: a new rank waits to be shown, so this still shows the old one, its bar full. back: everything has been counted already. */
export function result(r: Rank, l: Line, m: Missions | null, waiting: number, up: boolean, back: boolean): string {
  const d = l.to - l.from, [a, b, c] = RES[l.out], list = (m?.missions ?? []).filter((x) => x.have > 0 && x.state !== 'claimed').slice(0, 3);
  return scr('result', BG[(['cap', 'goo', 'star', 'lid'] as const)[l.map]], 'l-deep', `
    <div class="l-res1"><b class="l-big1">${a}</b><div class="l-col"><b class="l-h2">${b}</b><span class="l-s">${c} ${l.humans > 1 ? `${l.humans} real players.` : ''}</span></div></div>
    <div class="l-ring"><svg viewBox="0 0 380 380" aria-hidden="true"><circle cx="190" cy="190" r="176"/><circle class="l-arc" cx="190" cy="190" r="176" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (back ? fill(r) : fill({ ...r, pts: l.from, toStep: l.from >= 2000 ? null : 1 })))}" data-to="${up ? 0 : C * (1 - fill(r))}"/></svg>${em(up ? Math.min(5, Math.floor(l.from / 400)) : r.tier, 250, 'l-pop')}<b class="l-h1">${up ? at(l.from) : full(r)}</b><div class="l-row"><b class="l-h2" id="l-count" data-from="${back ? l.to : l.from}" data-to="${l.to}">${num(back ? l.to : l.from)}</b><b class="l-h2 ${tone(d)}">${d ? sign(d) : '+0'}</b></div><span class="l-s">${up ? 'You ranked up' : toNext(r)}</span></div>
    <div class="l-p l-cut l-list l-up l-sum"><b class="l-h3">Rank points</b>${l.parts.map(([t, n]) => line(t, sign(n) || '0', tone(n))).join('')}${line('Total', d ? sign(d) : '0', `l-tot ${tone(d)}`)}</div>
    <div class="l-p l-cut l-list l-up l-prog"><b class="l-h3">Missions</b>${list.length ? list.map((x) => `<div class="l-mini"><span>${x.title}</span><div class="l-row">${bar(x.have / x.goal, 'l-mint')}<b>${Math.min(x.have, x.goal)} / ${x.goal}</b></div></div>`).join('') : '<span class="l-s l-tip">Survive a round to move your missions.</span>'}</div>
    <div class="l-end"><button class="l-b2" data-go="lobby">Lobby</button><span class="l-sp"></span>${l.sig ? `<a class="l-b2" href="https://explorer.solana.com/tx/${esc(l.sig)}?cluster=devnet" target="_blank" rel="noopener">Points on Solana</a>` : l.live ? '<span class="l-s">Saved on Solana when this match ends</span>' : ''}${l.live ? '' : `<a class="l-b2" href="/receipt/${l.m}" data-link>Match record</a>`}${up ? '<button class="l-b1 l-cut" data-rankup>NEW RANK</button>' : waiting ? '<button class="l-b2" id="l-again">Play again</button><button class="l-b1 l-cut" data-chest="all">OPEN CHEST</button>' : '<button class="l-b1 l-cut" id="l-again">PLAY AGAIN</button>'}</div>`);
}

// ------------------------------------------------------------------ the chest: every special thing comes out of it
export type Box = { id: string; item: string; kind: string; name: string; text: string };
const KIND: Record<string, string> = { character: 'New character', title: 'New title', puff: 'New landing cloud', confetti: 'New confetti', sock: 'You got' };
const ABOUT: Record<string, string> = { title: 'It stands next to your name.', puff: 'The cloud you make when you land.', confetti: 'Your confetti when you win.', sock: 'You already have every surprise. The other sock is still missing.' };
export const tumbleText = RUSHLINGS[TUMBLE][1];
/** A prize as the chest shows it. */
export const boxOf = (p: { id: string; item: string; kind: string; name: string }): Box => ({ ...p, text: p.kind === 'character' ? tumbleText : ABOUT[p.kind] ?? '' });
const X = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const flatPic = (b: Box) => (b.kind === 'character' ? `<img class="l-hero2" src="${rTumble}" alt="">` : b.kind === 'sock' ? '<b class="l-q">🧦</b>' : item(LOOKS.find((l) => l.id === b.item) ?? LOOKS[0]));
export const muteKey = (quiet: boolean) => `<button class="l-x l-mute" data-mute aria-label="${quiet ? 'Sound on' : 'Sound off'}" title="${quiet ? 'Sound on' : 'Sound off'}">${ic(quiet ? 'mute' : 'sound', 22)}</button>`;
/** at: which chest of how many. hits: presses so far. out: the prize is out. flat: no 3D on this computer. */
export function chest(b: Box, at: number, of: number, hits: number, out: boolean, flat: boolean, quiet: boolean, err: string): string {
  const more = at + 1 < of, wearable = b.kind in { character: 1, title: 1, puff: 1, confetti: 1 };
  return `<div class="l-scr l-chest ${out ? 'l-out' : ''} ${b.kind === 'character' ? 'l-char' : ''}"><div class="l-shade l-vig"></div>${flat ? `<div class="l-flat ${out ? 'l-pop' : ''}">${out ? flatPic(b) : `<img class="l-hero2" src="${CHEST}" alt="">`}</div>` : ''}
    ${out ? '' : '<button class="l-hit" data-press="2" tabindex="-1" aria-hidden="true"></button>'}
    <div class="l-cap" role="status">${out ? `<span class="l-h3 l-kind">${KIND[b.kind] ?? 'New'}</span><b class="l-big1 l-slam">${esc(b.name)}</b><b class="l-h3 l-late">${b.text}</b>`
      : `<span class="l-h3 l-kind">${of > 1 ? `Chest ${at + 1} of ${of}` : 'Your chest'}</span><b class="l-h1">${err ? esc(err) : ['Open it', 'Again', 'One more', 'Here it comes'][Math.min(3, hits)]}</b><div class="l-dots" aria-hidden="true">${[0, 1, 2].map((k) => `<i class="${k < hits ? 'l-full' : ''}"></i>`).join('')}</div>`}</div>
    ${muteKey(quiet)}
    ${out ? `<div class="l-end l-late"><button class="l-b2" data-share>${X}Share on X</button>${wearable ? `<button class="l-b2" data-next>${more ? 'Next chest' : 'Lobby'}</button>` : ''}<button class="l-b1 l-cut" ${wearable ? 'data-puton' : 'data-next'}>${wearable ? 'PUT IT ON' : more ? 'NEXT CHEST' : 'CONTINUE'}</button></div>`
      : `<div class="l-end"><button class="l-b2" data-skipbox ${hits >= 3 ? 'disabled' : ''}>Skip</button><button class="l-b1 l-cut" data-press="1" ${hits >= 3 ? 'disabled' : ''}>OPEN</button></div>`}</div>`;
}
/** The share window: the picture, the words, and what the button does. X has no way to take a picture from a page, so it goes through the clipboard. */
export const share = (url: string, text: string, files: boolean, tall = false) => `<div class="l-p l-cut2 l-share ${tall ? 'l-tall' : ''}" role="dialog" aria-label="Share on X"><div class="l-ph"><b class="l-h2">Share on X</b><button class="l-x" data-unshare aria-label="Close">${ic('close')}</button></div><img src="${url}" alt="The picture for your post"><p class="l-h3">${esc(text)}</p>
  <span class="l-s" id="l-sn" role="status">${files ? 'Choose X in the next window. The picture goes with it.' : 'We copy the picture and open X. Paste it into your post.'}</span><div class="l-row"><a class="l-b2" href="${url}" download="fall-rush${tall ? '-poster' : ''}.png">${ic('save', 18)}Save picture</a><span class="l-sp"></span><button class="l-b1 l-cut" data-post>${files ? 'SHARE' : 'OPEN X'}</button></div></div>`;

// ------------------------------------------------------------------ a new rank (docs/24 §7.3): its own show, then the poster
/** pic: the poster and its words, once the show is over. flat: no 3D on this computer. */
export function rankup(w: { from: number; tier: number; name: string }, out: boolean, pic: { url: string; text: string; file: string } | null, face: string, flat: boolean, phone: boolean, quiet: boolean): string {
  const c = COATS[out ? w.tier : w.from];
  return `<div class="l-scr l-rise ${out ? 'l-out' : ''} ${out && pic ? 'l-two2' : ''}" ${flat ? `style="background:radial-gradient(circle at ${out && pic ? 31.5 : 50}% 36%, ${c.far}, ${c.a} 42%, ${c.b})"` : ''}><div class="l-shade l-riseup"></div>${flat ? `<div class="l-flat l-pop" data-tier="${out ? w.tier : w.from}">${em(out ? w.tier : w.from, 250)}<img src="${face}" alt=""></div>` : ''}
    <div class="l-won" role="status">${out ? `<span class="l-h3 l-kind">You ranked up</span><b class="l-big1 l-slam">${esc(w.name)}</b><b class="l-h3 l-late">${safe(w.tier)}</b>` : ''}</div>${muteKey(quiet)}
    ${out && pic ? `<i class="l-flash" aria-hidden="true"></i><section class="l-snap" aria-label="Your poster"><img class="l-print" src="${pic.url}" alt="Your rank-up poster: ${esc(w.name)}"><div class="l-col l-late2"><p class="l-h3 l-words2">${esc(pic.text)} <span class="l-y">fallrush.fun</span></p><span class="l-s" id="l-sn" role="status">${phone ? 'X opens with these words, and the poster shows under your post.' : 'The poster shows under your post by itself.'}</span><div class="l-row"><a class="l-b2" href="${pic.url}" download="${pic.file}">${ic('save', 20)}Save poster</a><button class="l-b1 l-cut" data-postrank>${X}POST ON X</button></div></div></section>` : ''}
    <div class="l-end">${out ? '<button class="l-b2 l-late2" data-onward>Continue</button>' : '<button class="l-b2" data-skiprank>Skip</button>'}</div></div>`;
}

// ------------------------------------------------------------------ first time
const key = (k: string, t: string, w = false) => `<span class="l-key ${w ? 'l-w' : ''}" data-key="${k}">${t}</span>`;
const WALK: [string, string, string][] = [
  ['Move', 'Walk through the gate.', `<div>${key('w', 'W')}</div><div>${key('a', 'A')}${key('s', 'S')}${key('d', 'D')}</div>`], ['Jump', 'Hop over the gap.', `<div>${key(' ', 'Space', true)}</div>`],
  ['Dive', 'Jump, then press Shift in the air to reach further.', `<div>${key(' ', 'Space', true)}${key('shift', 'Shift', true)}</div>`], ['Watch out', 'Walk on. Mallets and balls knock you over, and you get back up.', ''],
];
/** Phones: turn the phone to look around (lib/tilt.ts). */
export const tiltKey = () => `<button class="l-set l-tilt" data-tilt role="switch" aria-checked="${tilting()}"><span class="l-col"><b class="l-h3">Tilt to look</b><span class="l-s">Turn the phone to turn the camera</span></span><i></i></button>`;
/** The same four things with thumbs: the stick and buttons stand where the game has them (TouchControls.cs). */
const TOUCH: [string, string][] = [['Run', 'Left thumb: push up, through the gate.'], ['Jump', 'Keep running and tap JUMP at the gap.'], ['Dive', 'Tap JUMP, then DIVE in the air to reach further.'], ['Look around', 'Right thumb: drag to turn the camera. Then walk on, and watch out.']];
export const pad = `<div class="l-pad" aria-hidden="true"><i class="l-stick"><svg viewBox="-112 -112 224 224"><defs><radialGradient id="l-beam" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="108"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></radialGradient></defs><g class="l-way"><path d="M0 0-60-86A105 105 0 0 1 60-86Z" fill="url(#l-beam)"/><path d="M0-129 13-114H-13Z" fill="#ffd21f"/></g><circle r="106.5" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.5"/><circle r="62" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.6"/><g fill="#fff" opacity=".7"><path d="M0-96 9-83H-9Z"/><path d="M0-96 9-83H-9Z" transform="rotate(90)"/><path d="M0-96 9-83H-9Z" transform="rotate(180)"/><path d="M0-96 9-83H-9Z" transform="rotate(270)"/></g></svg><u></u></i><b class="l-tj" data-key=" "><svg viewBox="-112 -112 224 224"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="-55" r="14.5" fill="currentColor" stroke="none"/><polyline stroke-width="24" points="5 -28 -5 7"/><polyline stroke-width="11" points="10 -32 35 -37 48 -62"/><polyline stroke-width="11" points="1 -31 -26 -26 -40 -48"/><polyline stroke-width="14" points="-2 11 29 13 26 44"/><polyline stroke-width="14" points="-7 11 -20 40 -48 48"/><polyline stroke-width="5" points="-18 72 18 72" opacity=".7"/></g><circle r="106" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.5"/><circle r="97" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.6"/></svg><s>JUMP</s></b><b class="l-td" data-key="shift"><svg viewBox="-112 -112 224 224"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="43" cy="-14" r="15" fill="currentColor" stroke="none"/><polyline stroke-width="25" points="16 -7 -18 -2"/><polyline stroke-width="11" points="21 0 46 16 76 12"/><polyline stroke-width="15" points="-21 -5 -51 -18 -78 -14"/><polyline stroke-width="15" points="-21 0 -48 9 -76 14"/><polyline stroke-width="5" points="-39 -46 -71 -46" opacity=".7"/><polyline stroke-width="5" points="-16 -55 -39 -55" opacity=".7"/><polyline stroke-width="5" points="-12 50 53 50" opacity=".7"/></g><circle r="106" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.5"/><circle r="97" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.6"/></svg><s>DIVE</s></b><span class="l-tl2">Drag to look</span></div>`;
export const walkTouch = (i: number, done: boolean) => `<div class="l-steps" role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${i + Number(done)}">${[0, 1, 2, 3].map((k) => `<i class="${k < i || done ? 'l-full' : k === i ? 'l-now' : ''}"></i>`).join('')}</div>
  <div class="l-say l-up" role="status"><b class="l-big1">${done ? 'You got it' : TOUCH[i][0]}</b><b class="l-h2">${done ? 'Do not be the last to arrive: every round, some go out. 12 start, 1 wins.' : TOUCH[i][1]}</b></div>
  ${done ? `${tiltKey()}<button class="l-b1 l-cut l-tgo" data-skip>PLAY</button>` : '<button class="l-b2 l-tskip" data-skip>Skip</button>'}`;
export const walk = (i: number, done: boolean) => `<div class="l-steps" role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${i + Number(done)}">${[0, 1, 2, 3].map((k) => `<i class="${k < i || done ? 'l-full' : k === i ? 'l-now' : ''}"></i>`).join('')}</div>
  <div class="l-say l-up"><b class="l-big1">${done ? 'You got it' : WALK[i][0]}</b><b class="l-h2">${done ? 'That is the whole game. Now with 11 others.' : WALK[i][1]}</b><div class="l-keys">${done ? '' : WALK[i][2]}</div></div>
  <div class="l-end">${done ? '<span class="l-sp"></span>' : '<button class="l-b2" data-skip>Skip</button><span class="l-sp"></span>'}${done ? '<button class="l-b1 l-cut" data-skip>PLAY</button>' : ''}</div>`;
