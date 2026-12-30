export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface RetryOptions {
  retries?: number;
  /** Base back-off delay in milliseconds; doubled after every attempt. */
  delayMs?: number;
}

/** Fetch with back-off on rate limits and gateway errors. Every request Accrual makes is a read, so retrying is safe. */
export async function fetchWithRetry(fetchImpl: FetchLike, url: string, init: RequestInit, opts: RetryOptions = {}): Promise<Response> {
  const retries = opts.retries ?? 4;
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, init);
    if (attempt >= retries || ![429, 502, 503, 504].includes(res.status)) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = retryAfter > 0 ? Math.min(retryAfter, 60) * 1000 : (opts.delayMs ?? 500) * 2 ** attempt;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

export async function getJson<T>(fetchImpl: FetchLike, url: string): Promise<T> {
  const res = await fetchWithRetry(fetchImpl, url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new HttpError(`GET ${url} failed: ${res.status} ${res.statusText}`, res.status);
  return (await res.json()) as T;
}
