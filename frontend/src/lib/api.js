// HTTP to the Python backend: same-origin /api/* (Vite proxies it in development).

/** FastAPI `detail` (string, validation list or object) as one readable line */
export function errorText(detail, status) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((x) => `${(x.loc || []).slice(-1)[0] || ""} ${x.msg || ""}`.trim()).join("; ");
  return detail ? JSON.stringify(detail) : `HTTP ${status}`;
}

/** GET JSON; throws on a non-2xx answer. `signal` aborts the request. */
export async function getJSON(url, { signal } = {}) {
  const r = await fetch(url, { signal });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.detail ? errorText(j.detail, r.status) : `${r.status} ${url}`);
  }
  return r.json();
}

/** Document-fetcher bridge (/api/docs/...): GET without `body`, POST JSON with it. Throws the server's detail. */
export async function api(path, body) {
  const r = await fetch(
    path,
    body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {},
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(errorText(j.detail, r.status));
  return j;
}

/** true for the error a cancelled request rejects with */
export const isAbort = (e) => e?.name === "AbortError";

export const enc = encodeURIComponent;
