// Downloads and starts the Unity build for the lobby. Same files, Range requests and start options as pages/play.ts,
// which still serves the links with options (/play?judge=1, ?room=…).
import { forget, keepOnly, kept } from '../lib/buildcache';
import { pixels } from '../lib/phone';
declare const createUnityInstance: any;
export interface Build { loader: string; data: string; framework: string; code: string; v: string; practice?: boolean; files: Record<string, Blob> }

const PARTS = 5, STALL_MS = 6000, TRIES = 8;

/** A small request that survives a short network drop: tries again after 1, 2, 4 and 8 seconds. */
async function ask(url: string, o: RequestInit, stop: AbortSignal): Promise<Response> {
  for (let t = 0; ; t++) {
    const r = await fetch(url, { ...o, signal: stop }).catch((e) => { if (stop.aborted) throw e; return null; });
    if (r?.ok) return r;
    if (t >= 4 || r?.status === 404) throw new Error(r ? `the server answered ${r.status}` : 'no connection');
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** t));
    if (stop.aborted) throw new Error('the download stopped');
  }
}

/** One file as a blob URL, in parallel ranges; a stalled range resumes from the bytes it already has. */
async function file(url: string, parallel: boolean, total: (n: number) => void, got: (n: number) => void, stop: AbortSignal, files: Record<string, Blob>): Promise<string> {
  const old = url.includes('?v=') ? await kept(url) : null; if (old) { files[url] = old; return URL.createObjectURL(old); } // a returning player has this build already
  const n = Number((await ask(url, { method: 'HEAD' }, stop)).headers.get('content-length') ?? 0);
  if (!n || !parallel) return url;
  total(n);
  const size = Math.ceil(n / PARTS);
  const range = async (i: number) => {
    const a = i * size, b = Math.min(n, a + size) - 1, out = new Uint8Array(b - a + 1);
    for (let o = 0, t = 0; o < out.length; t++) {
      if (stop.aborted || t >= TRIES) throw new Error('the download stopped');
      const ac = new AbortController(), off = () => ac.abort();
      stop.addEventListener('abort', off);
      let last = Date.now();
      const watch = setInterval(() => { if (Date.now() - last > STALL_MS) ac.abort(); }, 1000);
      try {
        const r = await fetch(url, { headers: { Range: `bytes=${a + o}-${b}` }, signal: ac.signal });
        if (r.status !== 206 || !r.body) throw new Error('range ' + r.status);
        const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, o); o += value.length; got(value.length); last = Date.now(); }
      } catch { if (!stop.aborted) await new Promise((ok) => setTimeout(ok, 400 * (t + 1))); }
      finally { clearInterval(watch); stop.removeEventListener('abort', off); }
    }
    return out;
  };
  const bufs = await Promise.all(Array.from({ length: PARTS }, (_, i) => range(i)));
  return URL.createObjectURL((files[url] = new Blob(bufs as BlobPart[], { type: 'application/octet-stream' })));
}

/** The whole game, downloaded but not started. */
export async function download(progress: (got: number, total: number) => void, stop: AbortSignal): Promise<Build> {
  const b = await (await ask('/unity/Build/build.json', { cache: 'no-store' }, stop)).json(), v = b.v ? `?v=${b.v}` : '', url = (f: string) => '/unity/Build/' + f + v;
  const files: Record<string, Blob> = {}; let got = 0, total = 0;
  const one = (f: string) => file(url(f), !!b.parallel, (n) => { total += n; }, (n) => { got += n; progress(got, total); }, stop, files);
  const [data, code] = await Promise.all([one(b.data), one(b.code)]);
  return { loader: url(b.loader), framework: url(b.framework), data, code, v: b.v ?? '', practice: !!b.practice, files };
}

/** Starts the game on the canvas. Unity reads the page address once here, so it must be set before. */
export async function start(canvas: HTMLCanvasElement, b: Build, progress: (p: number) => void): Promise<any> {
  await new Promise<void>((ok, no) => {
    const s = document.createElement('script');
    s.src = b.loader; s.onload = () => ok(); s.onerror = () => no(new Error('the game loader did not download'));
    document.body.appendChild(s);
  });
  const inst = await createUnityInstance(canvas, {
    dataUrl: b.data, frameworkUrl: b.framework, codeUrl: b.code,
    streamingAssetsUrl: '/unity/StreamingAssets', companyName: 'Fall Rush', productName: 'Fall Rush', productVersion: '0.5', ...pixels(),
  }, progress).catch((e: unknown) => { void forget(); throw e; });
  if (b.v) void keepOnly(b.files); b.files = {};
  for (const u of [b.data, b.code]) if (u.startsWith('blob:')) URL.revokeObjectURL(u); // the game has its own copy now
  return inst;
}

/** Resolves when the game has heard from its server (the splash is over, the waiting room is drawn). Call it before start().
 *  The game does not tell the page, so its first WebSocket to that server is watched; the class is put back at once. */
export function joined(server: string): Promise<void> {
  return new Promise((ok) => {
    const Real = window.WebSocket, host = new URL(server).host;
    const done = () => { if (window.WebSocket === Watched) window.WebSocket = Real; ok(); };
    const Watched = class extends Real {
      constructor(url: string | URL, p?: string | string[]) { super(url, p); if (new URL(String(url)).host === host) this.addEventListener('message', done, { once: true }); }
    };
    window.WebSocket = Watched;
  });
}
