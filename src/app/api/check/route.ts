import { NextResponse } from "next/server";

export const runtime = "nodejs";

const CHECK_INTERVAL_MS = 3 * 60 * 1000;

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
  const apiKey = process.env.PIONEER_API_KEY;
  const checkedAt = Date.now();
  const base = {
    modelReply: null as string | null,
    latencyMs: null as number | null,
    httpStatus: null as number | null,
    stopReason: null as string | null,
    tokens: { input: 0, output: 0 },
    checkedAt,
    nextCheckAt: checkedAt + CHECK_INTERVAL_MS,
  };

  if (!apiKey) {
    return {
      ...base,
      verdict: "unknown",
      detail: "PIONEER_API_KEY is not configured on the server.",
    };
  }

  const started = performance.now();
  try {
    const res = await fetch("https://api.pioneer.ai/v1/messages", {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-fable-5",
        max_tokens: 2048,
        effort: "low",
        messages: [
          {
            role: "user",
            content:
              "Health check. Reply with exactly one word: OK",
          },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    });
    const latencyMs = Math.round(performance.now() - started);
    const body = await res.json().catch(() => null);

    if (res.ok && body) {
      const text: string =
        (body.content ?? [])
          .filter((b: { type: string }) => b.type === "text")
          .map((b: { text: string }) => b.text)
          .join(" ")
          .trim() || "";
      const stopReason: string | null = body.stop_reason ?? null;
      const usage = body.usage ?? {};
      const refused = stopReason === "refusal";
      return {
        ...base,
        verdict: refused ? "down" : "up",
        detail: refused
          ? "Pioneer reached the model but the request was refused by safety classifiers."
          : "Pioneer returned a live completion from claude-fable-5.",
        modelReply: text || null,
        latencyMs,
        httpStatus: res.status,
        stopReason,
        tokens: {
          input: usage.input_tokens ?? 0,
          output: usage.output_tokens ?? 0,
        },
      };
    }

    const errMsg: string =
      body?.error?.message ?? body?.message ?? `HTTP ${res.status}`;
    const modelGone =
      res.status === 404 ||
      res.status === 403 ||
      res.status === 410 ||
      /not\s+(found|available|supported)|disabled|suspended|deprecated/i.test(
        errMsg,
      );
    return {
      ...base,
      verdict: modelGone ? "down" : "unknown",
      detail: modelGone
        ? `claude-fable-5 is not being served: ${errMsg}`
        : `Pioneer API error (could be transient): ${errMsg}`,
      latencyMs,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      ...base,
      verdict: "unknown",
      detail: `Could not reach the Pioneer API: ${
        err instanceof Error ? err.message : String(err)
      }`,
      latencyMs: Math.round(performance.now() - started),
    };
  }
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
