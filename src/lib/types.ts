export type LearnerClass =
  | "attempt"
  | "help_request"
  | "solution_request"
  | "injection"
  | "off_topic"
  | "empty";

export type Verdict = "correct" | "partial" | "incorrect" | "not_applicable";

export type TutorAction = "clarify" | "hint" | "summary" | "reveal" | "redirect";

export type Phase = "awaiting_first_attempt" | "awaiting_response" | "complete";

export type UnderstandingLabel = "Demonstrated Understanding" | "Developing" | "Getting Started";

export type Checkpoint = {
  id: string;
  label: string;
  satisfied: boolean;
  evidence: string | null;
};

export type LearnerTraceView = {
  array: number[];
  target: number;
  /** The mids the learner reported, in the order they reported them. */
  reportedMids: number[];
  /** Decisions the learner made per reported mid (direction only). */
  reportedDecisions: Array<{ mid: number; direction: "right" | "left" | "found" | "unknown" }>;
  valid: boolean;
};

export type TurnRecord = {
  turnNumber: number;
  learnerMessage: string;
  classification: LearnerClass;
  classificationReason: string;
  verdict: Verdict;
  action: TutorAction;
  hintNumber: number | null;
  tutorMessage: string;
  checkpoints: Checkpoint[] | null;
  learnerTrace: LearnerTraceView | null;
  aiUsed: boolean;
  aiFallbackReason: string | null;
};

export type RunState = {
  id: string;
  scenarioId: string;
  phase: Phase;
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  lastVerdict: Verdict | null;
  understandingLabel: UnderstandingLabel | null;
  labelReason: string | null;
  nextStep: string | null;
  endedBy: string | null;
  aiProvider: string | null;
  aiModel: string | null;
  turns: TurnRecord[];
};

export type TurnResponse = {
  run: RunState;
  /** True when the run finished during this turn. */
  runCompleted: boolean;
};
