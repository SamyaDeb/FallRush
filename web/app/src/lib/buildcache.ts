// The two big game files (~21 MB), kept on the player's device between visits. /play downloads them in parallel Range
// requests, and browsers never cache those, so every visit used to download the whole game again. The URL carries the build
// version (?v=), so a new release misses here and the old files are dropped. Every failure (private window, full disk, no
// Cache API) means "not kept": the page then downloads as before.
const NAME = 'fallrush-build';
const within = <T>(p: Promise<T>, ms: number, other: T): Promise<T> => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(other), ms))]);

/** The kept file, or null. A file whose size is not the one written down is treated as missing. */
export async function kept(url: string): Promise<Blob | null> {
  const look = async () => {
    const r = await (await caches.open(NAME)).match(url);
    if (!r) return null;
    const b = await r.blob();
    return b.size > 0 && b.size === Number(r.headers.get('x-size')) ? b : null;
  };
  try { return await within(look(), 4000, null); } catch { return null; }
}

/** Keeps exactly these files: older versions go first, so two builds never share the disk. */
export async function keepOnly(files: Record<string, Blob>): Promise<void> {
  try {
    const c = await caches.open(NAME), want = new Set(Object.keys(files).map((u) => new URL(u, location.href).href));
    for (const k of await c.keys()) if (!want.has(k.url)) await c.delete(k);
    for (const [u, b] of Object.entries(files)) if (!(await c.match(u))) await c.put(u, new Response(b, { headers: { 'content-type': 'application/octet-stream', 'x-size': String(b.size) } }));
  } catch { /* not kept */ }
}

/** The game did not start: drop the kept files, so Reload downloads fresh ones. */
export async function forget(): Promise<void> { try { await caches.delete(NAME); } catch { /* none */ } }
