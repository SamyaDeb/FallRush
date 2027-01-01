// The player's profile (docs/24 §4.9): opened by the card at the top left. It replaces the old /me page and keeps all of it:
// chips, real RUSH, capsules and the Crown, cash out, Phantom, the secret key. Somebody who never played has no wallet yet,
// and looking at this screen does not make one. Nothing here spends gas before a button is pressed.
import { rpc, api, BASE_HTTP, CORE, ASSETS_AUTH, explorer, short, rush, b64 } from '../lib/net';
import { ACH, coreAttrs } from '../lib/decode';
import { chainFor, ensureGuest, J, esc } from '../lib/chain';
import { capsuleArt, RARITY_COLOUR } from '../lib/icons';
import { load, save, type Rank } from './data';
import { bar, BG, em, fill, full, ic, left, scr, top } from './screens';

export type PTab = 'you' | 'caps' | 'wallet' | 'key';
type Cap = { id: string; name: string; shell: string; rarity: string };
type Ctx = { name: string; img: string; rank: Rank | null; me: string };
const PTABS: [PTab, string][] = [['you', 'Overview'], ['caps', 'Capsules'], ['wallet', 'Wallet'], ['key', 'Save your key']];
const RAR = ['Common', 'Rare', 'Epic', 'Legendary'];
const EQUIP = 'fallrush.equip';
const num = (n: number) => n.toLocaleString('en-US');
const link = (href: string, t: string) => `<a class="l-a" target="_blank" rel="noopener" href="${href}">${t}</a>`;
const line = (a: string, b: string) => `<div class="l-line"><span>${a}</span><b>${b}</b></div>`;
const why = (e: unknown) => esc(String(e ?? 'no answer').slice(0, 140));
const worn = (): string => { try { return JSON.parse(load(EQUIP) ?? 'null')?.asset ?? ''; } catch { return ''; } };

export class Profile {
  tab: PTab = 'you';
  private c: any = null;
  private of = ''; // whose numbers these are
  private st: any = null; private rs: any = null; private bal: any = null; private week: any; private caps: Cap[] | null | undefined; private bad = '';
  private phantom = ''; private say: Record<string, string> = {}; private busy = ''; private key = ''; private ask = ''; private val: Record<string, string> = { amt: '100', ramt: '50', imp: '' };
  /** me: the player's wallet, '' before the first match. paint: draw this screen again. */
  constructor(private me: () => string, private paint: () => void) {}

  /** Called when the screen opens, and again when the wallet is known. */
  open() { this.hide(); if (this.me() && this.of !== this.me()) { this.of = this.me(); void this.read(); void this.assets(); } else if (this.me()) void this.read(); }
  hide() { this.key = ''; this.ask = ''; this.val.imp = ''; } // the secret key never stays on a screen nobody looks at
  show(t: PTab) { this.hide(); this.tab = t; this.paint(); }

  private async chain() { return this.c ??= await chainFor(); }
  private async read() {
    const w = this.me();
    void api('/season?wallet=' + w).catch(() => null).then((r) => { this.week = r?.ok ? r.player ?? null : undefined; this.paint(); });
    try {
      const c = await this.chain(); const [st, rs, bal] = await Promise.all([J(c.econ('state', '{}')), J(c.econ('rush', '{}')).catch(() => null), J(c.devBalances()).catch(() => null)]);
      this.st = st?.ok ? st : this.st; this.rs = rs?.ok === false ? null : rs; this.bal = bal?.ok ? bal : null; this.bad = st?.ok ? '' : why(st?.error);
    } catch (e: any) { this.bad = why(e?.message ?? e); }
    this.paint();
  }
  /** Core assets owned by this wallet and minted by Fall Rush (update authority = the program's assets PDA). */
  private async assets() {
    const r: any[] | null = await rpc(BASE_HTTP, 'getProgramAccounts', [CORE, { encoding: 'base64', filters: [{ memcmp: { offset: 1, bytes: this.me() } }, { memcmp: { offset: 34, bytes: ASSETS_AUTH } }] }]).catch(() => null);
    this.caps = r && r.map((a) => { const at = coreAttrs(b64(a.account.data[0])); return { id: a.pubkey, name: at.name ?? 'Capsule', shell: at.shell ?? '', rarity: at.rarity ?? 'Common' }; }).sort((a, b) => Number(!!a.shell) - Number(!!b.shell) || RAR.indexOf(b.rarity) - RAR.indexOf(a.rarity)); // the Crown first, then the rarest
    this.paint();
  }

  html(x: Ctx): string {
    const t = this.tab, chips = this.st?.chips ? num(Math.floor(Number(this.st.chips.balance) / 1e6)) : !this.me() || this.st ? '0' : this.bad ? '?' : '…';
    const r = x.rank;
    return scr('profile', BG.low, 'l-dark', `${top('Your profile', r ? `<span class="l-s l-time l-ptime">${ic('clock', 18)}${r.season.name}, ${left(r.season)}</span>` : '')}<div class="l-body">
      <div class="l-p l-cut2 l-id"><span class="l-face" style="background-image:url(${x.img})"></span>
        <form class="l-row" id="l-pf"><input id="l-pn" data-f="name" maxlength="16" autocomplete="off" spellcheck="false" aria-label="Your name" placeholder="Guest" value="${esc(x.name)}"><button class="l-b2">Save</button></form>
        ${r ? `<button class="l-rk l-row" data-go="rank">${em(r.tier, 74)}<span class="l-col"><b class="l-h2 l-y">${full(r)}</b><span class="l-s">${num(r.pts)} points${r.place ? `, place ${num(r.place)}` : ''}</span>${bar(fill(r))}</span>${ic('next', 20)}</button>` : ''}
        <span class="l-sp"></span><button class="l-b2 l-wide2" data-go="rushlings">${ic('suit', 20)}Change your Rushling</button></div>
      <div class="l-pmain"><div class="l-kinds" role="group" aria-label="Your profile">${PTABS.map(([k, n]) => `<button class="l-p" data-ptab="${k}" aria-pressed="${k === t}">${n}</button>`).join('')}</div>
        ${t === 'you' ? this.you(x, chips) : t === 'caps' ? this.capsules() : t === 'wallet' ? this.wallet(chips) : this.secret()}</div></div>`);
  }

  private tile(v: string, k: string, pic = '') { return `<div class="l-p l-stat">${pic}<b class="l-h1">${v}</b><span class="l-s">${k}</span></div>`; }
  private none(t: string, s: string) { return `<div class="l-p l-cut l-none2"><b class="l-h2">${t}</b><span class="l-s">${s}</span></div>`; }

  private you(x: Ctx, chips: string): string {
    const r = x.rank, w = this.week, crowns = r?.crowns ?? w?.crowns ?? 0, n = r?.matches ?? w?.matches ?? 0, got = w ? ACH.filter((a) => w.achievements & a.bit) : [];
    return `<div class="l-stats">${this.tile(num(crowns), crowns === 1 ? 'Crown' : 'Crowns')}${this.tile(num(n), n === 1 ? 'match this season' : 'matches this season')}${this.tile(chips, 'RUSH chips to bet with')}${this.tile(this.caps ? num(this.caps.length) : !this.me() ? '0' : this.caps === null ? '?' : '…', this.caps?.length === 1 ? 'capsule won' : 'capsules won')}</div>
      ${!this.me() ? this.none('Play your first match', 'Then your matches, chips and capsules show up here. Press START in the lobby.') : `<div class="l-two">
        <div class="l-p l-cut l-list"><b class="l-h3">This week</b>${w === undefined ? '<span class="l-s l-tip">Reading your record</span>' : !w ? '<span class="l-s l-tip">Nothing recorded yet this week. Matches with four full rounds count.</span>' : `${line('Finals reached', num(w.finals))}${line('Bets won', `${num(w.betsWon)} of ${num(w.betsWon + w.betsLost)}`)}${line('Won or lost on bets', `${Number(w.net) > 0 ? '+' : ''}${rush(w.net)} RUSH`)}${line('Chaos drops', num(w.drops))}`}</div>
        <div class="l-p l-cut l-list"><b class="l-h3">Badges</b>${ACH.map((a) => { const has = got.includes(a); return `<div class="l-line ${has ? '' : 'l-not'}"><span class="l-col"><b>${a.name}</b><span class="l-s">${BADGE[a.bit] ?? a.why}</span></span>${ic(has ? 'check' : 'lock', 22)}</div>`; }).join('')}</div></div>`}`;
  }

  private capsules(): string {
    if (!this.me() || (this.caps && !this.caps.length)) return this.none('No capsules yet', 'Finish a match and you get one. Win the Final and you get the Crown too.');
    if (!this.caps) return this.none(this.caps === null ? 'Your capsules did not load' : 'Opening your collection', this.caps === null ? `Solana did not answer. <button class="l-b2" data-pdo="caps">Try again</button>` : 'They are read from Solana.');
    const on = worn();
    return `<div class="l-rows l-capsc" tabindex="0">${this.caps.map((a) => { const crown = !a.shell, col = crown ? '#ffd21f' : RARITY_COLOUR[Math.max(0, RAR.indexOf(a.rarity))], id = esc(a.id);
      return `<div class="l-p l-capc ${on === a.id ? 'l-on' : ''}">${capsuleArt(col, crown)}<span class="l-col"><b class="l-h3">${crown ? 'The Crown' : `${esc(a.rarity)} capsule`}</b><span class="l-s">${crown ? 'You won a Final' : `Shell ${esc(a.shell)}`}</span>${link(explorer('address', a.id), 'See it on Solana')}</span>
        <span class="l-btns">${crown ? '' : `<button class="l-b2" data-equip="${id}">${on === a.id ? 'Take off' : 'Wear'}</button>`}<button class="l-b2" data-claim="${id}" ${this.busy ? 'disabled' : ''}>${this.say['c' + a.id] && this.busy === 'c' + a.id ? 'Sending' : 'Send to Phantom'}</button></span>${this.say['c' + a.id] ? `<span class="l-s l-full2">${this.say['c' + a.id]}</span>` : ''}</div>`; }).join('')}</div>
      <p class="l-s">A shell only changes how you look.</p>`;
  }

  private wallet(chips: string): string {
    if (!this.me()) return this.none('No wallet yet', 'Your guest wallet is made when you press START or place your first bet. You install nothing and sign nothing. Did you save a key before? <button class="l-b2" data-ptab="key">Bring it back</button>');
    const has = this.rs ? rush(this.rs.amount ?? 0) : this.st || this.bad ? '?' : '…', w = this.me(), f = (k: string, label: string) => `<input data-f="${k}" id="l-${k}" type="number" inputmode="numeric" min="1" aria-label="${label}" value="${esc(this.val[k])}">`, b = (k: string, t: string, off = false) => `<button class="l-b2" data-pdo="${k}" ${off || this.busy ? 'disabled' : ''}>${this.busy === k ? 'Working' : t}</button>`, s = (k: string) => `<span class="l-s l-say2" role="status">${this.say[k] ?? ''}</span>`;
    return `<div class="l-two l-wal"><div class="l-p l-cut l-list"><b class="l-h3">RUSH chips</b><b class="l-h1 l-y">${chips}</b><span class="l-s">You bet with these. New free chips come once a day, when you play or bet.</span><span class="l-sp"></span>
        <b class="l-h3">Turn chips into real RUSH</b><span class="l-s">The chips are burned and RUSH tokens arrive in your wallet on Solana.</span><div class="l-row">${f('amt', 'How many chips')}${b('cash', 'Cash out')}</div>${s('cash')}</div>
      <div class="l-p l-cut l-list"><b class="l-h3">RUSH on Solana</b><b class="l-h1 l-g">${has}</b><span class="l-s">${this.rs?.ata ? link(explorer('address', this.rs.ata), 'Your token account') : 'Test tokens, no money value.'}</span><span class="l-sp"></span>
        <b class="l-h3">Move it to Phantom</b>${this.phantom ? `<span class="l-s">Connected: ${esc(short(this.phantom))}</span><div class="l-row">${f('ramt', 'How much RUSH')}${b('move', 'Send')}</div>` : `<span class="l-s">Connect your own wallet to send RUSH and capsules to it.</span><div class="l-row">${b('phantom', 'Connect Phantom')}</div>`}${s('move')}</div></div>
      <div class="l-p l-addr"><span class="l-s">Guest wallet</span>${link(explorer('address', w), esc(short(w)))}<button class="l-b2" data-pdo="copy">${this.say.copy || 'Copy address'}</button><span class="l-sp"></span><span class="l-s">${this.bad ? `Some numbers did not load: ${this.bad}` : this.bal ? `${(this.bal.burner / 1e9).toFixed(3)} test SOL for fees` : ''}</span></div>`;
  }

  private secret(): string {
    return `<div class="l-two l-wal"><div class="l-p l-cut l-list"><b class="l-h3">Save your key</b><span class="l-s">Your guest wallet lives only in this browser. If you clear the browser or change computers, your Crown, capsules and RUSH are gone. The key brings them back.</span><span class="l-sp"></span>
        ${!this.me() ? '<span class="l-s">You get a key with your first match.</span>' : this.key ? `<textarea id="l-key" rows="3" readonly aria-label="Your secret key">${esc(this.key)}</textarea><span class="l-s">Keep it in a password manager. Never paste it into a website you do not trust.</span><div class="l-row"><button class="l-b2" data-pdo="copykey">${this.say.copykey || 'Copy'}</button><button class="l-b2" data-pdo="no">Hide</button></div>`
      : this.ask === 'key' ? `<b class="l-r">Anyone who sees this key can take everything in this wallet.</b><div class="l-row"><button class="l-b2" data-pdo="showkey">Show it</button><button class="l-b2" data-pdo="no">Cancel</button></div>` : '<div class="l-row"><button class="l-b2" data-pdo="askkey">Show my secret key</button></div>'}</div>
      <div class="l-p l-cut l-list"><b class="l-h3">Bring a saved key back</b><span class="l-s">Paste a key you saved before. It replaces the guest wallet in this browser.</span><span class="l-sp"></span><textarea data-f="imp" id="l-imp" rows="3" spellcheck="false" autocomplete="off" aria-label="A saved secret key" placeholder="Your saved key">${esc(this.val.imp)}</textarea>
        ${this.ask === 'imp' ? `<b class="l-r">${this.me() ? 'The wallet you have here now is replaced. Save its key first if it holds anything.' : 'Use this key in this browser?'}</b><div class="l-row"><button class="l-b2" data-pdo="restore">Replace it</button><button class="l-b2" data-pdo="no">Cancel</button></div>` : '<div class="l-row"><button class="l-b2" data-pdo="askimp">Restore</button></div>'}<span class="l-s l-say2" role="status">${this.say.imp ?? ''}</span></div></div>`;
  }

  /** What is typed stays typed when the screen is drawn again. */
  input(e: HTMLInputElement) { const k = e.dataset.f; if (k && k !== 'name') this.val[k] = e.value; }
  /** A press on this screen. false = not one of its buttons. */
  click(d: DOMStringMap): boolean {
    if (d.ptab) this.show(d.ptab as PTab);
    else if (d.equip) { const a = this.caps?.find((x) => x.id === d.equip); if (a) save(EQUIP, worn() === a.id ? 'null' : JSON.stringify({ asset: a.id, wallet: this.me(), shell: a.shell })); this.paint(); }
    else if (d.claim) void this.run('c' + d.claim, () => this.claim(d.claim!));
    else if (d.pdo) this.act(d.pdo);
    else return false;
    return true;
  }
  private act(k: string) {
    if (k === 'cash') void this.run('cash', () => this.cash());
    else if (k === 'phantom') void this.run('phantom', async () => { await this.connect(); return ''; }, 'move');
    else if (k === 'move') void this.run('move', () => this.move());
    else if (k === 'caps') { this.caps = undefined; this.paint(); void this.assets(); }
    else if (k === 'copy') this.copy('copy', this.me());
    else if (k === 'copykey') this.copy('copykey', this.key);
    else if (k === 'askkey') { this.ask = 'key'; this.paint(); }
    else if (k === 'askimp') { this.say.imp = this.val.imp.trim() ? '' : 'Paste your saved key first.'; this.ask = this.val.imp.trim() ? 'imp' : ''; this.paint(); }
    else if (k === 'no') { this.key = ''; this.ask = ''; this.paint(); }
    else if (k === 'showkey') void this.chain().then((c) => { const s = load('fr.sealed.' + this.me()); this.key = c.exportBurner() + (s && s !== '[]' ? '\nsealed:' + btoa(s) : ''); this.ask = ''; this.paint(); }, (e) => { this.say.imp = why(e?.message ?? e); this.ask = ''; this.paint(); }); // the secret part of sealed bets goes with the key
    else if (k === 'restore') void this.restore();
  }
  private copy(k: string, t: string) { void (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => 'Copied', () => 'Not copied').then((s) => { this.say[k] = s; this.paint(); setTimeout(() => { if (this.say[k] === s) { this.say[k] = ''; this.paint(); } }, 1600); }); }
  /** One job at a time; its answer stands under its button. */
  private async run(k: string, f: () => Promise<string>, at = k) {
    if (this.busy) return; this.busy = k; this.say[at] = ''; if (k.startsWith('c') && k !== 'cash') this.say[k] = 'Sending it on Solana'; this.paint();
    try { this.say[at] = await f(); } catch (e: any) { this.say[at] = `<span class="l-r">${why(e?.message ?? e)}</span>`; }
    this.busy = ''; this.paint();
  }
  private amount(k: string) { const n = Number(this.val[k]); if (!(n > 0)) throw new Error('Type a number above 0.'); return n; }
  private async ready() { const c = await this.chain(), g = await ensureGuest(); if (g.error) throw new Error(g.error); return c; }
  private async connect() { const c = await this.chain(), r = await J(c.phantomConnect()); if (!r.ok) throw new Error(/not|install|undefined/i.test(String(r.error)) ? 'Phantom was not found in this browser. Install it, then try again.' : r.error); this.phantom = r.pubkey ?? r.publicKey; }
  private async cash() {
    const amount = this.amount('amt'); if (this.st?.chips && amount > Number(this.st.chips.balance) / 1e6) throw new Error('You do not have that many chips.');
    const c = await this.ready(), r = await J(c.econ('cashout', JSON.stringify({ amount }))); if (!r.ok) throw new Error(`${r.stage ? r.stage + ': ' : ''}${r.error}`);
    void this.read(); return `<span class="l-g">${num(amount)} RUSH is in your wallet.</span> ${link(explorer('tx', r.cashoutSig, true), 'Chips burned')}, ${link(explorer('tx', r.mintSig), 'RUSH made')}`;
  }
  private async move() { const amount = this.amount('ramt'), c = await this.ready(), r = await J(c.econ('sendRush', JSON.stringify({ to: this.phantom, amount }))); if (!r.ok) throw new Error(r.error); void this.read(); return `<span class="l-g">Sent.</span> ${link(explorer('tx', r.sig), 'See it on Solana')}`; }
  private async claim(asset: string) {
    if (!this.phantom) await this.connect();
    const c = await this.ready(), r = await J(c.econ('claim', JSON.stringify({ asset, to: this.phantom }))); if (!r.ok) throw new Error(r.error);
    if (worn() === asset) save(EQUIP, 'null'); return `<span class="l-g">It is in your Phantom now.</span> ${link(explorer('tx', r.sig), 'See it on Solana')}`;
  }
  private async restore() {
    try {
      const c = await this.chain(), [key, ...rest] = this.val.imp.trim().split(/\s+/), r = JSON.parse(c.importBurner(key)); this.ask = '';
      if (!r.ok) { this.say.imp = `<span class="l-r">That is not a key we can read.</span>`; this.paint(); return; }
      const s = rest.find((x) => x.startsWith('sealed:')); if (s) { try { save('fr.sealed.' + JSON.parse(c.wallet()).burner, atob(s.slice(7))); } catch { /* only the bets' secrets are missing */ } }
      this.val.imp = ''; this.say.imp = 'Your wallet is back. Loading it.'; this.paint(); setTimeout(() => location.reload(), 800);
    } catch (e: any) { this.ask = ''; this.say.imp = `<span class="l-r">${why(e?.message ?? e)}</span>`; this.paint(); }
  }
}
const BADGE: Record<number, string> = { 1: 'Win a Final', 2: 'Get through rounds 1, 2 and 3', 4: 'Win two or more bets in one match, lose none', 8: 'Buy a chaos drop in a Final' };
