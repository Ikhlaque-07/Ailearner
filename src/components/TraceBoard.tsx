"use client";

import type { LearnerTraceView } from "@/lib/types";

type Props = {
  trace: LearnerTraceView;
};

/**
 * Visualises the learner's OWN reported middle indexes. Only what the learner
 * produced is drawn, so the board can never leak the reference answer while a
 * run is still in progress.
 */
export default function TraceBoard({ trace }: Props) {
  return (
    <div className="panel-flat mt-3 overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/8 px-3 py-2">
        <span className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
          Your trace
        </span>
        <span className="mono text-[11px] text-slate-400">
          target {trace.target} · {trace.reportedMids.length} mid
          {trace.reportedMids.length === 1 ? "" : "s"} reported
        </span>
      </div>
      <div className="space-y-3 px-3 py-3">
        {trace.reportedMids.map((mid, rowIndex) => {
          const decision = trace.reportedDecisions[rowIndex]?.direction ?? "unknown";
          return (
            <div key={`${mid}-${rowIndex}`} className="fade-in">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="chip mono">iteration {rowIndex + 1}</span>
                <span className="mono text-[11px] text-slate-400">mid = {mid}</span>
                <span
                  className={
                    decision === "right"
                      ? "chip mono text-low"
                      : decision === "left"
                        ? "chip mono text-high"
                        : decision === "found"
                          ? "chip mono text-mid"
                          : "chip mono text-slate-400"
                  }
                  style={
                    decision === "right"
                      ? { color: "var(--color-low)" }
                      : decision === "left"
                        ? { color: "var(--color-high)" }
                        : decision === "found"
                          ? { color: "var(--color-mid)" }
                          : undefined
                  }
                >
                  {decision === "right"
                    ? "→ right half"
                    : decision === "left"
                      ? "← left half"
                      : decision === "found"
                        ? "✓ found"
                        : "direction not stated"}
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {trace.array.map((value, index) => {
                  const isMid = index === mid;
                  const isTarget = value === trace.target;
                  const classes = ["cell", isMid ? "cell-mid" : "", isTarget && !isMid ? "cell-target" : ""]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <div key={index} className="min-w-[3.25rem] flex-1">
                      <div className={classes}>{value}</div>
                      <div className="mono mt-1 text-center text-[10px] text-slate-500">{index}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
