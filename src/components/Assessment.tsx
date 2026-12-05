"use client";

import type { Checkpoint, UnderstandingLabel } from "@/lib/types";

const LABEL_STYLE: Record<UnderstandingLabel, { accent: string; ring: string; note: string }> = {
  "Demonstrated Understanding": {
    accent: "text-emerald-300",
    ring: "border-emerald-400/35 bg-emerald-400/8",
    note: "Correct before receiving any hint",
  },
  Developing: {
    accent: "text-sky-300",
    ring: "border-sky-400/35 bg-sky-400/8",
    note: "Correct after receiving one or more hints",
  },
  "Getting Started": {
    accent: "text-amber-300",
    ring: "border-amber-400/35 bg-amber-400/8",
    note: "Required the worked solution",
  },
};

export function AssessmentCard({
  label,
  reason,
  nextStep,
  onNewRun,
  disabled,
}: {
  label: UnderstandingLabel;
  reason: string;
  nextStep: string;
  onNewRun: () => void;
  disabled: boolean;
}) {
  const style = LABEL_STYLE[label];
  return (
    <div className={`fade-in rounded-2xl border p-4 sm:p-5 ${style.ring}`}>
      <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
        Understanding summary
      </p>
      <p className={`font-serif mt-1 text-2xl leading-snug ${style.accent}`}>{label}</p>
      <p className="text-[11px] text-slate-500">{style.note}</p>

      <div className="mt-3 space-y-2.5 text-sm text-slate-300">
        <p>
          <span className="font-semibold text-slate-200">Why this label: </span>
          {reason}
        </p>
        <p>
          <span className="font-semibold text-slate-200">One next step: </span>
          {nextStep}
        </p>
      </div>

      <div className="mt-4">
        <button type="button" className="btn btn-primary" onClick={onNewRun} disabled={disabled}>
          Start New Run
        </button>
      </div>
    </div>
  );
}

export function CheckpointList({ checkpoints }: { checkpoints: Checkpoint[] }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {checkpoints.map((checkpoint) => (
        <li key={checkpoint.id} className="flex items-start gap-2 text-[13px]">
          <span
            aria-hidden="true"
            className={
              checkpoint.satisfied
                ? "mono mt-[1px] text-emerald-400"
                : "mono mt-[1px] text-rose-400"
            }
          >
            {checkpoint.satisfied ? "✓" : "✕"}
          </span>
          <span className={checkpoint.satisfied ? "text-slate-300" : "text-slate-400"}>
            {checkpoint.label}
            {checkpoint.evidence ? (
              <span className="mono ml-1.5 text-[11px] text-slate-500">— {checkpoint.evidence}</span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
