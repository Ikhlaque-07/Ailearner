"use client";

import { useState } from "react";
import { CONCEPT_CARD, buildReferenceTrace } from "@/lib/conceptCard";

type TabId = "notes" | "practice" | "checkpoints" | "answers";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "notes", label: "Learning notes" },
  { id: "practice", label: "Practice problem" },
  { id: "checkpoints", label: "Checkpoints" },
  { id: "answers", label: "Reference answer" },
];

export default function ConceptPanel({
  revealed,
  array,
  target,
}: {
  revealed: boolean;
  array: number[];
  target: number;
}) {
  const [tab, setTab] = useState<TabId>("practice");

  return (
    <section aria-labelledby="concept-heading" className="panel flex h-full flex-col">
      <div className="border-b border-white/8 p-4 sm:p-5">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
          Concept card
        </p>
        <h2 id="concept-heading" className="font-serif mt-1 text-xl text-slate-100">
          {CONCEPT_CARD.title}
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
          {CONCEPT_CARD.learningObjective}
        </p>
      </div>

      <div role="tablist" aria-label="Concept card sections" className="flex flex-wrap gap-1.5 px-3 pt-3">
        {TABS.map((entry) => {
          const selected = tab === entry.id;
          return (
            <button
              key={entry.id}
              role="tab"
              aria-selected={selected}
              type="button"
              onClick={() => setTab(entry.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                selected
                  ? "bg-white/12 text-slate-50"
                  : "text-slate-400 hover:bg-white/6 hover:text-slate-200"
              }`}
            >
              {entry.label}
              {entry.id === "answers" && !revealed ? " 🔒" : ""}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-[13px] leading-relaxed text-slate-300 sm:p-5">
        {tab === "notes" ? (
          <div className="space-y-3">
            <p>{CONCEPT_CARD.whatIsIt}</p>
            <div>
              <p className="mb-1.5 font-semibold text-slate-100">How it works</p>
              <ol className="ml-4 list-decimal space-y-1.5">
                {CONCEPT_CARD.howItWorks.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
            <div>
              <p className="mb-1.5 font-semibold text-slate-100">Important points</p>
              <ul className="ml-4 list-disc space-y-1">
                {CONCEPT_CARD.importantPoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {tab === "practice" ? (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 font-semibold text-slate-100">Sorted array</p>
              <p className="mono panel-flat px-3 py-2">[{array.join(", ")}]</p>
            </div>
            <div>
              <p className="mb-1.5 font-semibold text-slate-100">Target element</p>
              <p className="mono panel-flat px-3 py-2">{target}</p>
            </div>
            <p className="font-semibold text-slate-100">Your task</p>
            <p>{CONCEPT_CARD.practiceProblem.task}</p>
            <p className="font-semibold text-slate-100">Your response should include</p>
            <ol className="ml-4 list-decimal space-y-1">
              {CONCEPT_CARD.practiceProblem.mustInclude.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
            <p className="text-[12px] text-slate-500">
              Switch scenario from the panel on the right to practise the card&apos;s other test cases.
            </p>
          </div>
        ) : null}

        {tab === "checkpoints" ? (
          <div className="space-y-3">
            <p className="font-semibold text-slate-100">A complete answer demonstrates</p>
            <ul className="ml-4 list-disc space-y-1.5">
              {CONCEPT_CARD.evaluationCheckpoints.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="panel-flat p-3">
              <p className="font-semibold text-slate-100">Hint progression the tutor follows</p>
              <p className="mt-1.5">
                <span className="mono text-mid">Hint 1: </span>
                {CONCEPT_CARD.hintProgression.hint1}
              </p>
              <p className="mt-1.5">
                <span className="mono text-mid">Hint 2: </span>
                {CONCEPT_CARD.hintProgression.hint2}
              </p>
            </div>
          </div>
        ) : null}

        {tab === "answers" ? (
          revealed ? (
            <div className="space-y-3">
              <p className="font-semibold text-slate-100">Reference trace</p>
              <table className="w-full border-collapse text-[12px]">
                <thead>
                  <tr className="text-left text-slate-400">
                    {["Iteration", "Low", "High", "Mid", "Array[Mid]", "Decision"].map((h) => (
                      <th key={h} className="border-b border-white/10 pb-1.5 pr-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="mono text-slate-200">
                  <ReferenceRows array={array} target={target} />
                </tbody>
              </table>
              <p className="text-[12px] text-slate-400">
                {CONCEPT_CARD.referenceAnswer.correctnessRule}
              </p>
            </div>
          ) : (
            <div className="panel-flat p-3 text-[13px] text-slate-400">
              <p className="font-semibold text-slate-200">Locked during the run</p>
              <p className="mt-1.5">
                The reference answer stays hidden while the run is in progress, so hints and
                clarifying questions can never leak it. It opens automatically when the tutor
                reveals the worked solution.
              </p>
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}

function ReferenceRows({ array, target }: { array: number[]; target: number }) {
  const trace = buildReferenceTrace(array, target);
  return (
    <>
      {trace.rows.map((row) => (
        <tr key={row.iteration} className="border-b border-white/5">
          <td className="py-1.5 pr-2">{row.iteration}</td>
          <td className="py-1.5 pr-2">{row.low}</td>
          <td className="py-1.5 pr-2">{row.high}</td>
          <td className="py-1.5 pr-2">{row.mid}</td>
          <td className="py-1.5 pr-2">{row.arrayMid}</td>
          <td className="py-1.5 pr-2 font-sans text-slate-300">{row.decision}</td>
        </tr>
      ))}
      <tr>
        <td colSpan={6} className="pt-2 font-sans text-slate-400">
          Target element 31 · found at index {trace.finalIndex} · middle elements inspected{" "}
          {trace.midsInspected} · search successful {trace.found ? "Yes" : "No"}
        </td>
      </tr>
    </>
  );
}
