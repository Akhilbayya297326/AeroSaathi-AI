const windows = new Map<string, { start: number; count: number }>();
export async function input(req: Request, max = 4096) {
  const origin = req.headers.get("origin");
  if (origin) {
    const browser = new URL(origin);
    const target = new URL(req.url);
    // Next can construct an internal localhost URL even on a public request.
    // The real browser Host or the platform's fixed public origin is authoritative.
    const sameHost =
      browser.host === req.headers.get("host") &&
      browser.protocol === target.protocol;
    if (
      browser.origin !== origin ||
      !["http:", "https:"].includes(browser.protocol) ||
      (origin !== target.origin &&
        origin !== process.env.RENDER_EXTERNAL_URL &&
        !sameHost)
    )
      throw new Error("origin");
  }
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new Error("type");
  const reader = req.body?.getReader();
  if (!reader) throw new Error("body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    size += r.value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error("size");
    }
    chunks.push(r.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function limited(req: Request, group: string, limit: number) {
  const now = Date.now(),
    key = group + "-" + (req.headers.get("cf-connecting-ip") ?? "local");
  const b = windows.get(key);
  if (!b || now - b.start > 60_000) {
    if (windows.size >= 4096) {
      for (const [k, v] of windows)
        if (now - v.start > 60_000) windows.delete(k);
      if (windows.size >= 4096) return true;
    }
    windows.set(key, { start: now, count: 1 });
    return false;
  }
  b.count++;
  return b.count > limit;
}
