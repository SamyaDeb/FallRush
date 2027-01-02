// What the lobby knows about the player: rank, leaderboard, missions. Everything comes from the server's own count of
// finished matches (tools/indexer/ranks.ts and missions.ts); nothing here is made up, and a missing answer stays missing.
import { api } from '../lib/net';

export type PayRow = { k: string; label: string; pts: number };
export type Line = { m: string; at: number; out: string; map: number; from: number; to: number; parts: [string, number][]; humans: number; sig?: string; live?: boolean /* the match still runs: shown now, saved on the card when it ends */ };
export type Season = { n: number; name: string; endsAt: number };
export type Rank = {
  wallet: string; name: string; season: Season; pts: number; tier: number; rank: string; step: string; best: number; crowns: number; matches: number;
  place: number | null; of: number; toStep: number | null; toTier: number | null; nextTier: string | null; pay: PayRow[]; log: Line[]; counted: string[];
  past: { s: number; pts: number; best: number; crowns: number; matches: number }[];
  chain?: { pda: string; sig: string | null } | null; // the player's own record on Solana
};
export type Row = { place: number; name: string; tail: string; tier: number; rank: string; step: string; pts: number; crowns: number; me: boolean };
export type Board = { board: string; season: Season; of: number; me: Row | null; rows: Row[] };
export type Mission = { id: string; group: 'road' | 'tumble' | 'day' | 'card'; title: string; have: number; goal: number; state: 'open' | 'ready' | 'claimed'; item: string; prize: string };
export type Prize = { id: string; item: string; kind: string; name: string };
export type Missions = { missions: Mission[]; stamps: number; chest: Prize[]; owned: Prize[]; dayEndsAt: number; chain?: boolean; card?: string | null };

export const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const ok = async <T>(p: Promise<any>): Promise<T | null> => { const r = await p.catch(() => null); return r?.ok ? r as T : null; };
export const getRank = (w: string) => ok<Rank>(api('/rank?wallet=' + w));
export const getBoard = (b: string, w: string) => ok<Board>(api(`/ranks?board=${b}&wallet=${w}`));
export const getMissions = (w: string) => ok<Missions>(api('/missions?wallet=' + w));

// The guest wallet is made only when a match starts. Before that there is nothing to look up and nothing to sign.
const BURNER = 'fallrush.burner.v1';
let lib: Promise<any> | null = null;
/** The small signing script (the same one the game's menu uses); it loads only for someone who has played. */
function signer(): Promise<any> {
  return lib ??= new Promise((done, no) => {
    const s = document.createElement('script'); s.src = '/chain/fallrush-claim.js?v=cards'; /* a new name per version: Cloudflare lets browsers keep it for hours */ s.onload = () => done((window as any).FallRushClaim);
    s.onerror = () => { lib = null; no(new Error('could not load the signing script')); }; document.head.append(s);
  });
}
export async function guestWallet(): Promise<string> { return load(BURNER) ? String((await signer().catch(() => null))?.guest() ?? '') : ''; }
/** claim: a Solana transaction that puts the prize on the player's card (docs/28); this browser signs it, our server pays the
 * fee. open: the prize leaves the chest and can be worn (a signed message). Free and safe to repeat. */
export async function mission(action: 'claim' | 'open', id: string): Promise<Missions> {
  const s = await signer(), t = action === 'claim' ? await api('/missions/ticket').catch(() => null) : null;
  const r = await api('/missions', JSON.parse(t?.chain && t.blockhash && s.claim ? s.claim(id, t) : s.sign(action, id)));
  if (!r.ok) throw new Error(r.error ?? 'the server did not answer');
  return r as Missions;
}

// ---- the looks you can earn (ids and prizes: tools/indexer/missions.ts)
export type Look = { id: string; kind: 'title' | 'puff' | 'confetti'; name: string; how: string; tint?: string };
const CARD = 'A surprise from a full week card';
export const LOOKS: Look[] = [
  { id: 'title.fresh', kind: 'title', name: 'Fresh Toy', how: 'Play 3 matches' },
  { id: 'title.finalist', kind: 'title', name: 'Finalist', how: 'Reach a Final' },
  { id: 'title.floor', kind: 'title', name: 'Floor Inspector', how: CARD },
  { id: 'title.goo', kind: 'title', name: 'Goo Magnet', how: CARD },
  { id: 'title.faller', kind: 'title', name: 'Professional Faller', how: CARD },
  { id: 'title.lid', kind: 'title', name: 'Lid Sniffer', how: CARD },
  { id: 'puff.mint', kind: 'puff', name: 'Mint Cloud', how: 'Survive a round', tint: '#5BE3B5' },
  { id: 'puff.grape', kind: 'puff', name: 'Grape Fizz', how: CARD, tint: '#B98CFF' },
  { id: 'puff.sunny', kind: 'puff', name: 'Sunny Puff', how: CARD, tint: '#FFD84A' },
  { id: 'confetti.star', kind: 'confetti', name: 'Star Burst', how: 'Survive 5 rounds in total' },
  { id: 'confetti.candy', kind: 'confetti', name: 'Candy Rain', how: CARD },
];
const WEAR = 'fr.lobby.wear';
export const wearing = (): Record<string, string> => { try { return JSON.parse(load(WEAR) ?? '{}') ?? {}; } catch { return {}; } };
export const putOn = (kind: string, id: string) => save(WEAR, JSON.stringify({ ...wearing(), [kind]: id }));
