import type { ActId } from "@czech-legal-ai/core";
import type { EsbirkaActMeta, EsbirkaFragment } from "./convert.js";

/**
 * e-Sbírka's own web-app API (keyless, no documentation). It returns the
 * consolidated text of one version as a flat list of fragments, in document order.
 *   GET /sbr-cache/dokumenty-sbirky/{eli}                      -> act metadata, current version
 *   GET /sbr-cache/dokumenty-sbirky/{eli}/{date}/fragmenty?cisloStranky=N -> { seznam, pocetStranek }
 * The eli is URL-encoded as one path segment: "%2Fsb%2F1999%2F326".
 */
export const ESBIRKA_API = "https://e-sbirka.gov.cz/sbr-cache/dokumenty-sbirky";

export interface FragmentPage {
  seznam: EsbirkaFragment[];
  pocetStranek: number;
}

export interface Fetcher {
  getJson<T>(url: string): Promise<T>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch() with a few retries; e-Sbírka is sometimes slow or answers 5xx. */
export const httpFetcher: Fetcher = {
  async getJson<T>(url: string): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { accept: "application/json", "user-agent": "czech-legal-ai-ingest/0.1 (open-source)" },
          signal: AbortSignal.timeout(60_000),
        });
        if (res.ok) return (await res.json()) as T;
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
        if (res.status < 500 && res.status !== 429) break;
      } catch (err) {
        lastErr = err;
      }
      await sleep(1000 * 2 ** attempt);
    }
    throw lastErr;
  },
};

function encodeEli(path: string): string {
  return encodeURIComponent(path);
}

export async function fetchActMeta(actId: ActId, fetcher: Fetcher = httpFetcher): Promise<EsbirkaActMeta> {
  return fetcher.getJson<EsbirkaActMeta>(`${ESBIRKA_API}/${encodeEli(`/${actId}`)}`);
}

/** All fragments of one version, every page, in order. */
export async function fetchFragments(
  actId: ActId,
  versionDate: string,
  fetcher: Fetcher = httpFetcher,
  onPage?: (page: number, pages: number, data: FragmentPage) => void | Promise<void>,
): Promise<EsbirkaFragment[]> {
  const base = `${ESBIRKA_API}/${encodeEli(`/${actId}/${versionDate}`)}/fragmenty`;
  const all: EsbirkaFragment[] = [];
  let pages = 1;
  for (let page = 0; page < pages; page++) {
    const data = await fetcher.getJson<FragmentPage>(`${base}?cisloStranky=${page}`);
    pages = data.pocetStranek ?? 1;
    all.push(...data.seznam);
    await onPage?.(page, pages, data);
    if (page + 1 < pages) await sleep(300);
  }
  return all;
}
