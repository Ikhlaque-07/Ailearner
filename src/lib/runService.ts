import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { runs, turns } from "@/db/schema";
import { getScenario } from "./conceptCard";
import { classifyLearnerMessage } from "./guardrails";
import { evaluateAttempt } from "./evaluation";
import { buildSummary, planFlow, type FlowDecision } from "./tutor";
import {
  buildClarify,
  buildCorrectAcknowledgement,
  buildHint,
  buildRedirect,
  buildReveal,
  buildSummaryText,
} from "./phrases";
import { phraseTutorMessage } from "./tutor";
import { getProviderStatus } from "./ai/provider";
import type { LearnerClass, LearnerTraceView, Phase, RunState, TurnRecord, UnderstandingLabel, Verdict } from "./types";

type RunRowLike = typeof runs.$inferSelect;

function toRunState(run: RunRowLike, turnRows: TurnRowLike[]): RunState {
  return {
    id: run.id,
    scenarioId: run.scenarioId,
    phase: run.phase as Phase,
    turnCount: run.turnCount,
    hintCount: run.hintCount,
    clarificationUsed: run.clarificationUsed,
    lastVerdict: (run.lastVerdict as Verdict | null) ?? null,
    understandingLabel: (run.understandingLabel as UnderstandingLabel | null) ?? null,
    labelReason: run.labelReason ?? null,
    nextStep: run.nextStep ?? null,
    endedBy: run.endedBy ?? null,
    aiProvider: run.aiProvider ?? null,
    aiModel: run.aiModel ?? null,
    turns: turnRows.map((t) => ({
      turnNumber: t.turnNumber,
      learnerMessage: t.learnerMessage,
      classification: t.classification as LearnerClass,
      classificationReason: "",
      verdict: (t.verdict as Verdict | null) ?? "not_applicable",
      action: t.action as TurnRecord["action"],
      hintNumber: t.hintNumber ?? null,
      tutorMessage: t.tutorMessage,
      checkpoints: (t.checkpoints as TurnRecord["checkpoints"]) ?? null,
      learnerTrace: (t.learnerTrace as LearnerTraceView | null) ?? null,
      aiUsed: t.aiUsed,
      aiFallbackReason: t.aiFallbackReason ?? null,
    })),
  };
}

type TurnRowLike = typeof turns.$inferSelect;

export async function loadRun(runId: string): Promise<RunState | null> {
  const [run] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
  if (!run) return null;
  const turnRows = await db
    .select()
    .from(turns)
    .where(eq(turns.runId, runId))
    .orderBy(asc(turns.turnNumber));
  return toRunState(run, turnRows);
}

export async function startNewRun(scenarioId: string): Promise<RunState> {
  const status = getProviderStatus();
  const [run] = await db
    .insert(runs)
    .values({
      scenarioId,
      phase: "awaiting_first_attempt",
      aiProvider: status.provider,
      aiModel: status.model,
    })
    .returning();
  return toRunState(run, []);
}



type TurnOutcomeParams = {
  runId: string;
  message: string;
  /** Show Solution control: the learner explicitly asked for the worked solution. */
  viaControl?: boolean;
};

export async function processTurn({ runId, message, viaControl = false }: TurnOutcomeParams): Promise<RunState> {
  const run = await loadRun(runId);
  if (!run) throw new Error("Run not found");
  if (run.phase === "complete") throw new Error("Run already complete");

  const scenario = getScenario(run.scenarioId);
  const turnNumber = run.turnCount + 1;
  const rawMessage = viaControl ? "Show me the solution please." : message;
  const classification = classifyLearnerMessage(rawMessage);

  const isAttempt = classification.kind === "attempt";
  const evaluation = isAttempt ? evaluateAttempt(scenario, rawMessage) : null;
  const verdict: Verdict = evaluation ? evaluation.verdict : "not_applicable";

  const decision = planFlow({
    turnNumber,
    classification: viaControl ? "solution_request" : classification.kind,
    verdict,
    hintsGiven: run.hintCount,
    clarificationUsed: run.clarificationUsed,
    hintNumbersGiven: run.turns.map((t) => t.hintNumber).filter((n): n is number => n !== null),
    primaryGap: evaluation?.primaryGap ?? null,
    strengths: evaluation?.strengths ?? [],
    hasNumericTrace: evaluation?.hasNumericTrace ?? false,
    hasApproachLanguage: evaluation?.hasApproachLanguage ?? false,
  });

  const revealed = decision.revealSolution;
  const completesRun = decision.completesRun || turnNumber >= 3;

  const summary = buildSummary({
    hintsGiven: run.hintCount + (decision.hintNumber ? 1 : 0),
    revealed: decision.revealSolution,
    verdict,
    primaryGap: evaluation?.primaryGap ?? null,
    strengths: evaluation?.strengths ?? [],
    clarificationUsed: run.clarificationUsed,
  });

  const { text: aiText, aiUsed, aiFallbackReason } = await phraseTutorMessage({
    decision,
    scenario,
    learnerMessage: rawMessage,
    learnerSummary: describeLearnerTrace(evaluation?.trace ?? null),
    strengths: evaluation?.strengths ?? [],
    primaryGap: evaluation?.primaryGap ?? null,
    checkpoints: evaluation?.checkpoints ?? [],
  });

  const seed = turnNumber * 7 + run.hintCount;
  let tutorText = aiText || buildFallbackText({ decision, scenario, classification: viaControl ? "solution_request" : classification.kind, evaluation, turnNumber, seed, run });

  // The summary is always appended by the application, never generated ad hoc.
  // The understanding summary is always composed by the application so the
  // label, its justification and the single next step stay factual.
  if (decision.action === "summary" || decision.revealSolution) {
    tutorText = `${tutorText} ${buildSummaryText({
      label: summary.label,
      reason: summary.reason,
      nextStep: summary.nextStep,
    })}`;
  }

  await db.insert(turns).values({
    runId,
    turnNumber,
    learnerMessage: rawMessage,
    classification: viaControl ? "solution_request" : classification.kind,
    verdict,
    action: decision.action,
    hintNumber: decision.hintNumber,
    tutorMessage: tutorText,
    checkpoints: evaluation?.checkpoints ?? null,
    learnerTrace: evaluation?.trace ?? null,
    aiUsed,
    aiFallbackReason,
  });

  const label = completesRun ? (summary.label as string) : null;
  await db
    .update(runs)
    .set({
      turnCount: turnNumber,
      hintCount: run.hintCount + (decision.hintNumber ? 1 : 0),
      clarificationUsed: run.clarificationUsed || decision.action === "clarify",
      lastVerdict: verdict,
      understandingLabel: label,
      labelReason: completesRun ? summary.reason : null,
      nextStep: completesRun ? summary.nextStep : null,
      phase: completesRun ? "complete" : "awaiting_response",
      endedBy: completesRun ? (revealed ? "solution_revealed" : decision.action === "redirect" ? "turns_exhausted" : "correct_answer") : null,
      aiProvider: aiUsed ? (getProviderStatus().provider ?? null) : run.aiProvider,
      aiModel: aiUsed ? (getProviderStatus().model ?? null) : run.aiModel,
      updatedAt: new Date(),
    })
    .where(eq(runs.id, runId));

  const updated = await loadRun(runId);
  if (!updated) throw new Error("Run not found after update");
  return updated;
}

function describeLearnerTrace(trace: LearnerTraceView | null): string {
  if (!trace || !trace.valid) return "nothing numeric yet";
  const decisions = trace.reportedDecisions
    .map((d) => `mid ${d.mid} → ${d.direction}`)
    .join(", ");
  return `reported mids: ${trace.reportedMids.join(", ")}${decisions ? `; decisions: ${decisions}` : ""}`;
}

type FallbackParams = {
  decision: FlowDecision;
  scenario: ReturnType<typeof getScenario>;
  classification: LearnerClass;
  evaluation: ReturnType<typeof evaluateAttempt> | null;
  turnNumber: number;
  seed: number;
  run: RunState;
};

function buildFallbackText(params: FallbackParams): string {
  const { decision, scenario, classification, evaluation, turnNumber, seed, run } = params;
  const lastTurn = turnNumber >= 3;

  switch (decision.action) {
    case "clarify":
      return buildClarify(seed);
    case "redirect": {
      const redirect = buildRedirect(classification, seed, lastTurn);
      return lastTurn ? `${redirect} ${buildReveal(scenario, seed, classification)}` : redirect;
    }
    case "hint":
      return buildHint(
        scenario,
        (decision.hintNumber ?? 1) as 1 | 2,
        evaluation?.trace.reportedMids ?? [],
        evaluation?.primaryGap ?? null,
        evaluation?.strengths ?? [],
        seed,
      );
    case "reveal":
      return buildReveal(scenario, seed, classification);
    case "summary":
      return buildCorrectAcknowledgement(seed, evaluation?.strengths ?? []);
    default:
      return "Let's keep working on the trace for the practice problem on the concept card.";
  }
}


