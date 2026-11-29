import { isIP } from "node:net";

function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin === null) return;
  const browser = new URL(origin);
  const target = new URL(request.url);
  // Next can reconstruct an internal URL behind a reverse proxy.
  const sameHost =
    browser.host === request.headers.get("host") &&
    browser.protocol === target.protocol;
  if (
    browser.origin !== origin ||
    !["http:", "https:"].includes(browser.protocol) ||
    (origin !== target.origin &&
      origin !== process.env.RENDER_EXTERNAL_URL &&
      !sameHost)
  ) {
    throw new Error("Invalid origin");
  }
}

export async function input(
  request: Request,
  maxBytes = 4096,
): Promise<unknown> {
  checkOrigin(request);
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json") throw new Error("Expected JSON");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let byteCount = 0;
  let json = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteCount += value.byteLength;
      if (byteCount > maxBytes) throw new Error("Body too large");
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } catch (error) {
    await reader.cancel();
    throw error;
  } finally {
    reader.releaseLock();
  }
}

// One bounded set of minute-long windows per server instance.
export function createRateLimiter(now = Date.now, capacity = 4096) {
  const windows = new Map<string, { expires: number; count: number }>();
  return function exceedsLimit(key: string, maximum: number) {
    const time = now();
    const current = windows.get(key);
    if (current && time < current.expires) {
      if (current.count >= maximum) return true;
      current.count++;
      return false;
    }
    if (current) windows.delete(key);
    if (windows.size >= capacity) {
      // Every window has the same lifetime. Renewals are appended, so the
      // first entry is the first eligible for reuse.
      const oldest = windows.entries().next();
      if (oldest.done || time < oldest.value[1].expires) return true;
      windows.delete(oldest.value[0]);
    }
    windows.set(key, { expires: time + 60_000, count: 1 });
    return false;
  };
}

const exceedsLimit = createRateLimiter();
export function limited(request: Request, group: string, limit: number) {
  const address =
    process.env.RENDER === "true" &&
    request.headers.get("x-forwarded-for")?.split(",", 1)[0].trim();
  const client = address && isIP(address) ? address : "shared";
  return exceedsLimit(group + ":" + client, limit);
}
