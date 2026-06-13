"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckResult } from "./api/check/route";

const POLL_MS = 3 * 60 * 1000;

function fmtClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function fmtTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function Monitor() {
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/check", { cache: "no-store" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data: CheckResult = await res.json();
      setResult(data);
      setError(null);
      const wait = Math.max(5_000, data.nextCheckAt - Date.now() + 2_000);
      timer.current = setTimeout(poll, Math.min(wait, POLL_MS));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      timer.current = setTimeout(poll, 30_000);
    }
  }, []);

  useEffect(() => {
    poll();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      clearInterval(tick);
    };
  }, [poll]);

  const verdict = result?.verdict ?? "checking";

  const big =
    verdict === "down"
      ? "YES."
      : verdict === "up"
        ? "NO."
        : verdict === "unknown"
          ? "MAYBE."
          : "ASKING...";

  const sub =
    verdict === "down"
      ? "Fable is already down. Pioneer cannot get a completion out of claude-fable-5."
      : verdict === "up"
        ? "Not down yet. claude-fable-5 answered a live request through Pioneer."
        : verdict === "unknown"
          ? "Inconclusive. The probe hit an error that does not prove the model is gone."
          : "Sending a low-effort probe to claude-fable-5 via the Pioneer API.";

  const color =
    verdict === "down"
      ? "text-down"
      : verdict === "up"
        ? "text-up"
        : "text-accent";

  const dotColor =
    verdict === "down"
      ? "bg-down"
      : verdict === "up"
        ? "bg-up"
        : "bg-accent";

  return (
    <main className="relative flex min-h-[100dvh] flex-col">
      <div className="scanlines pointer-events-none fixed inset-0 z-50" />

      {/* top strip */}
      <header className="flex h-16 items-center justify-between border-b border-hairline px-4 md:px-8">
        <span className="text-sm tracking-tight text-foreground">
          isfabledownornot
        </span>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span
            className={`h-2 w-2 rounded-full ${dotColor} ${verdict !== "checking" ? "pulse-glow" : ""}`}
          />
          probe via Pioneer / claude-fable-5 / effort: low
        </span>
      </header>

      {/* verdict */}
      <section className="flex flex-1 flex-col justify-center px-4 py-16 md:px-8 lg:pl-[12vw]">
        <p className="rise-in rise-in-1 mb-6 text-sm text-muted">
          Is Claude Fable 5 already down?
        </p>
        <h1
          className={`rise-in rise-in-2 font-sans text-7xl font-bold tracking-tighter md:text-9xl lg:text-[11rem] leading-none ${color}`}
        >
          {big}
          <span className="blink-cursor inline-block w-[0.08em] select-none">
            &#x258F;
          </span>
        </h1>
        <p className="rise-in rise-in-3 mt-8 max-w-[52ch] text-base leading-relaxed text-muted">
          {sub}
        </p>
        {error && (
          <p className="mt-4 max-w-[52ch] text-sm text-down">
            Monitor itself is unhappy: {error}. Retrying shortly.
          </p>
        )}
      </section>

      {/* telemetry */}
      <section className="border-t border-hairline">
        <div className="grid grid-cols-2 md:grid-cols-4">
          <Cell
            label="next probe in"
            value={
              result ? fmtClock(result.nextCheckAt - now) : "--:--"
            }
          />
          <Cell
            label="last checked"
            value={result ? fmtTime(result.checkedAt) : "pending"}
          />
          <Cell
            label="latency"
            value={
              result?.latencyMs != null ? `${result.latencyMs} ms` : "n/a"
            }
          />
          <Cell
            label="tokens in / out"
            value={
              result
                ? `${result.tokens.input} / ${result.tokens.output}`
                : "0 / 0"
            }
          />
        </div>
      </section>

      {/* probe log */}
      <section className="border-t border-hairline px-4 py-8 md:px-8">
        <p className="mb-3 text-xs uppercase tracking-widest text-muted">
          last probe
        </p>
        <div className="max-w-3xl space-y-1.5 text-sm leading-relaxed">
          <LogLine k="request" v='"Health check. Reply with exactly one word: OK"' />
          <LogLine
            k="response"
            v={
              result?.modelReply
                ? `"${result.modelReply}"`
                : result
                  ? "(no completion)"
                  : "(waiting)"
            }
            tone={result?.modelReply ? "up" : "muted"}
          />
          <LogLine
            k="http"
            v={result?.httpStatus != null ? String(result.httpStatus) : "-"}
          />
          <LogLine k="stop_reason" v={result?.stopReason ?? "-"} />
          <LogLine k="verdict" v={result?.detail ?? "first probe in flight"} />
        </div>
      </section>

      {/* context */}
      <section className="border-t border-hairline px-4 py-8 md:px-8">
        <div className="max-w-3xl text-sm leading-relaxed text-muted">
          <p>
            On June 11, 2026 the US government ordered Anthropic to suspend
            all access to Claude Fable 5 and Claude Mythos 5, and Anthropic
            disabled both models for every customer.{" "}
            <a
              href="https://www.anthropic.com/news/fable-mythos-access"
              className="text-foreground underline decoration-hairline underline-offset-4 hover:decoration-accent"
              target="_blank"
              rel="noopener noreferrer"
            >
              Read Anthropic&apos;s statement
            </a>
            . This page asks the only question that matters, every three
            minutes, until the answer changes.
          </p>
        </div>
      </section>

      <footer className="flex h-14 items-center justify-between border-t border-hairline px-4 text-xs text-muted md:px-8">
        <span>not affiliated with Anthropic or Pioneer</span>
        <span>checks every 03:00</span>
      </footer>
    </main>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-r border-hairline px-4 py-5 last:border-r-0 md:border-b-0 md:px-8 [&:nth-child(2)]:border-r-0 md:[&:nth-child(2)]:border-r">
      <p className="text-xs uppercase tracking-widest text-muted">{label}</p>
      <p className="mt-1.5 text-2xl tabular-nums tracking-tight text-foreground">
        {value}
      </p>
    </div>
  );
}

function LogLine({
  k,
  v,
  tone = "default",
}: {
  k: string;
  v: string;
  tone?: "default" | "up" | "muted";
}) {
  return (
    <p className="break-words">
      <span className="text-muted">{k}: </span>
      <span
        className={
          tone === "up"
            ? "text-up"
            : tone === "muted"
              ? "text-muted"
              : "text-foreground"
        }
      >
        {v}
      </span>
    </p>
  );
}
