import TutorWorkspace from "@/components/TutorWorkspace";
import { getProviderStatus } from "@/lib/ai/provider";
import { startNewRun } from "@/lib/runService";
import { SCENARIOS } from "@/lib/conceptCard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const aiStatus = getProviderStatus();

  // A fresh run is prepared server-side so the session is usable on first paint.
  // No personal data is involved: the row holds counters and a scenario id only.
  let initialRun = null;
  try {
    initialRun = await startNewRun(SCENARIOS[0].id);
  } catch (error) {
    console.error("[page] could not prepare the initial run:", error);
  }

  return (
    <main className="min-h-screen">
      <header className="mx-auto w-full max-w-7xl px-4 pt-8 pb-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-amber-300/80 uppercase">
              AI Learning Companion
            </p>
            <h1 className="font-serif mt-1.5 text-3xl leading-tight text-slate-50 sm:text-4xl">
              Teach, Don&apos;t Tell
            </h1>
            <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-slate-400">
              A Socratic tutor for the Binary Search concept card. It reads your attempt, finds the gap
              in your reasoning, and guides you there with at most two progressive hints — never by
              handing over the answer.
            </p>
          </div>
          <dl className="flex flex-wrap gap-2 text-[11px]">
            {[
              { term: "Learner turns", value: "3 max" },
              { term: "Progressive hints", value: "2 max" },
              { term: "Neutral clarification", value: "1 max" },
              { term: "Understanding labels", value: "3" },
              { term: "Next step", value: "1" },
            ].map((item) => (
              <div key={item.term} className="panel-flat px-2.5 py-1.5">
                <dt className="text-slate-500">{item.term}</dt>
                <dd className="mono font-semibold text-slate-200">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <TutorWorkspace aiStatus={aiStatus} initialRun={initialRun} />

      <footer className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-6">
        <div className="panel-flat p-4 text-[12px] leading-relaxed text-slate-400">
          <p className="font-semibold text-slate-200">How this stays honest</p>
          <p className="mt-1.5">
            The tutoring flow is enforced by a deterministic state machine, not by the model: turn
            counting, hint progression, the single clarification rule, and the understanding label are
            all decided in application code. Answers are scored against a reference trace computed for
            the exact array and target, so equivalent explanations and tables are accepted while wrong
            reasoning is not. When an LLM is configured, it only phrases the tutor&apos;s message for an
            already-decided action, and its output is rejected if it leaks the answer. No personal data
            is collected or stored.
          </p>
        </div>
      </footer>
    </main>
  );
}
