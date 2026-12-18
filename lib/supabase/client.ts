import { createBrowserClient } from "@supabase/ssr";

const inflight = new Map<string, Promise<Response>>();
const USER_TTL_MS = 15000;
let userCache: { key: string; at: number; status: number; body: string; headers: [string, string][] } | null = null;

function headerKey(h: HeadersInit | undefined): string {
  const entries: string[] = [];
  new Headers(h).forEach((v, k) => entries.push(`${k}:${v}`));
  return entries.sort().join("|");
}

const sharedFetch: typeof fetch = async (input, init) => {
  const req = input instanceof Request ? input : null;
  const method = (init?.method ?? req?.method ?? "GET").toUpperCase();
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : (req as Request).url;

  if (method !== "GET") {
    if (url.includes("/auth/v1/")) userCache = null;
    return fetch(input, init);
  }
  if (init?.signal) return fetch(input, init);

  const key = `${url}#${headerKey(init?.headers ?? req?.headers)}`;

  if (url.includes("/auth/v1/user") && userCache && userCache.key === key && Date.now() - userCache.at < USER_TTL_MS) {
    return new Response(userCache.body, { status: userCache.status, headers: userCache.headers });
  }

  let p = inflight.get(key);
  if (!p) {
    p = fetch(input, init);
    inflight.set(key, p);
    p.finally(() => inflight.delete(key)).catch(() => {});
  }
  const res = (await p).clone();

  if (url.includes("/auth/v1/user") && res.status === 200) {
    const body = await res.clone().text();
    const headers: [string, string][] = [];
    res.headers.forEach((v, k) => headers.push([k, v]));
    userCache = { key, at: Date.now(), status: res.status, body, headers };
  }
  return res;
};

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: sharedFetch } }
  );
}
