import { NextResponse } from "next/server";

export const runtime = "nodejs";

const CHECK_INTERVAL_MS = 3 * 60 * 1000;
const CHECKS_DISABLED_AT = Date.parse("2026-06-13T11:51:16+02:00");

export type Verdict = "up" | "down" | "unknown";

export interface CheckResult {
  verdict: Verdict;
  detail: string;
  modelReply: string | null;
  latencyMs: number | null;
  httpStatus: number | null;
  stopReason: string | null;
  tokens: { input: number; output: number };
  checkedAt: number;
  nextCheckAt: number;
}

interface CacheSlot {
  result: CheckResult | null;
  inFlight: Promise<CheckResult> | null;
}

const globalCache = globalThis as unknown as { __fableCheck?: CacheSlot };
const cache: CacheSlot = (globalCache.__fableCheck ??= {
  result: null,
  inFlight: null,
});

async function runCheck(): Promise<CheckResult> {
  const checkedAt = CHECKS_DISABLED_AT;

  return {
    modelReply: null as string | null,
    latencyMs: null as number | null,
    httpStatus: 404,
    stopReason: null as string | null,
    tokens: { input: 0, output: 0 },
    checkedAt,
    verdict: "down",
    detail:
      "Checks are paused. Last observed result: claude-fable-5 returned HTTP 404 from Pioneer.",
    nextCheckAt: checkedAt,
  };
}

export async function GET() {
  const now = Date.now();
  const fresh =
    cache.result && now - cache.result.checkedAt < CHECK_INTERVAL_MS;

  if (!fresh) {
    if (!cache.inFlight) {
      cache.inFlight = runCheck().finally(() => {
        cache.inFlight = null;
      });
      cache.result = await cache.inFlight.then((r) => (cache.result = r));
    } else {
      cache.result = await cache.inFlight;
    }
  }

  return NextResponse.json(cache.result, {
    headers: {
      "Cache-Control": "public, s-maxage=180, stale-while-revalidate=60",
    },
  });
}
