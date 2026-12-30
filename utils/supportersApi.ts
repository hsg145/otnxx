// Tip leaderboard — Dokan / creators.sa unified leaderboard (names + rank only)
// Goes through /api/kick proxy first (no CORS), then direct, then stale cache.

import { kickFetch } from './kickApi';

export interface TipDonor {
  name: string;
  rank: number;
}

export type TipInterval = 'all' | 'week' | 'month';
export type TipSource = 'dokan';

const DOKAN_BASE = 'https://api.creators.sa/v1/kebab/unified/otnxx/leaderboard';

const CACHE_PREFIX = 'otnxx_tipboard_';
export const TIP_TTL_MS = 2 * 60 * 1000;

const DURATION_OF: Record<TipInterval, string> = {
  all: 'lifetime',
  month: 'monthly',
  week: 'weekly',
};

function cacheKey(source: TipSource, interval: TipInterval): string {
  return `${CACHE_PREFIX}${source}_${interval}`;
}

function normalizeDokan(input: any): TipDonor[] {
  const arr = Array.isArray(input) ? input : Array.isArray(input?.data) ? input.data : [];
  return arr
    .filter((d: any) => d && typeof (d.uname ?? d.name ?? d.username) === 'string' && String(d.uname ?? d.name ?? d.username).trim())
    .map((d: any, i: number) => ({
      name: String(d.uname ?? d.name ?? d.username).trim(),
      rank: Number(d.rank) || i + 1,
    }))
    .slice(0, 10);
}

function readCache(key: string): TipDonor[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { at, list } = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    if (Date.now() - at > TIP_TTL_MS) return null;
    return list;
  } catch {
    return null;
  }
}

function writeCache(key: string, list: TipDonor[]): void {
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), list }));
  } catch {}
}

function urlFor(_source: TipSource, interval: TipInterval): string {
  return `${DOKAN_BASE}?limit=10&duration=${DURATION_OF[interval]}`;
}

function normalizeFor(_source: TipSource): (raw: any) => TipDonor[] {
  return normalizeDokan;
}

export const DOKAN_FALLBACK_DONORS: TipDonor[] = [
  { name: 'yy', rank: 1 },
  { name: 'xlxwi', rank: 2 },
  { name: 'zz', rank: 3 },
  { name: 'CaptainHeem', rank: 4 },
  { name: 'Salman', rank: 5 },
  { name: '5LF_Q8', rank: 6 },
  { name: 'UncleMuvxn', rank: 7 },
  { name: 'Ns640', rank: 8 },
  { name: '7omah', rank: 9 },
  { name: 'AA', rank: 10 },
];

export async function getTipLeaderboard(source: TipSource, interval: TipInterval): Promise<TipDonor[]> {
  const key = cacheKey(source, interval);
  const url = urlFor(source, interval);
  const normalize = normalizeFor(source);

  // 1) server proxy
  try {
    const list = normalize(await kickFetch(url));
    if (list.length) {
      writeCache(key, list);
      return list;
    }
  } catch {}
  // 2) direct
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    clearTimeout(t);
    if (res.ok) {
      const list = normalize(await res.json());
      if (list.length) {
        writeCache(key, list);
        return list;
      }
    }
  } catch {}
  // 3) stale cache (even expired — better than nothing)
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const { list } = JSON.parse(raw);
      if (Array.isArray(list) && list.length) return list;
    }
  } catch {}
  return [];
}
