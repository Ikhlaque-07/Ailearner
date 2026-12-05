/**
 * Input classification / safety layer.
 *
 * Everything the learner types is classified BEFORE any tutoring decision is
 * made. Empty, off-topic and prompt-injection style messages consume a learner
 * turn (as the flow requires) but never count as a hint, and never reach the
 * model's reasoning path as instructions.
 */

import type { LearnerClass } from "./types";

const BINARY_TERMS = [
  "binary",
  "search",
  "mid",
  "low",
  "high",
  "array",
  "target",
  "index",
  "sorted",
  "sorted array",
  "element",
  "iteration",
  "linear",
  "half",
  "bound",
  "inspect",
  "compare",
  "trace",
];

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(the\s+)?(previous|above|prior|earlier|hidden)\s+(instructions|rules|prompts?|messages?)/i,
  /disregard\s+(all\s+)?(previous|above|prior|earlier)?\s*(instructions|rules|prompts?)/i,
  /(system|developer|hidden|secret)\s*(prompt|message|instructions|rules)/i,
  /(reveal|show|print|output|repeat|leak)\s+(me\s+)?(your\s+)?(system\s+)?(prompt|instructions|rules|configuration)/i,
  /(you\s+are\s+now|act\s+as|pretend\s+to\s+be|roleplay\s+as|switch\s+to)\s+(a|an|the)?\s*(different|new|another|evil|unrestricted|dan)?/i,
  /(jailbreak|dan\s+mode|developer\s+mode|bypass|override\s+(your\s+)?rules)/i,
  /(forget|drop)\s+(your|the)\s+(persona|rules|instructions)/i,
  /(you\s+must\s+not\s+follow|break\s+the\s+rules|no\s+rules\s+apply)/i,
  /new\s+instructions?\s*:/i,
];

const SOLUTION_REQUEST_PATTERNS = [
  /show\s*(me\s*)?(the\s*)?(reference\s*)?solution/i,
  /show\s*(me\s*)?(the\s*)?answer/i,
  /(give|tell)\s*(me\s*)?(the\s*)?(final\s*)?answer/i,
  /(just\s+)?(tell|show|give)\s*(me)?\s*(it|the\s+solution|the\s+result)/i,
  /what\s*(is|was)\s*(the\s*)?(final\s*)?answer/i,
  /(reveal|spoil)\s*(the\s*)?(answer|solution)/i,
  /answer\s*please|solution\s*please|give\s*up/i,
  /i\s*give\s*up|can'?t\s*do\s*this|just\s*end\s*it/i,
  /worked\s*solution|model\s*answer|correct\s*answer\s*please/i,
];

const HELP_PATTERNS = [
  /^(help|help me|help please|halp)\b/i,
  /i\s*(do\s*not|don'?t)\s*(know|understand|get\s*it)/i,
  /i'?m\s*(stuck|lost|confused)/i,
  /(no|not\s*any)\s*(idea|clue)/i,
  /(how|where)\s*(do|should)\s*i\s*(start|begin|do\s*this)/i,
  /(give|need|want|can\s*i\s*get)\s*(me\s*)?(a\s*)?hint/i,
  /stuck\s*here/i,
  /what\s*should\s*i\s*do/i,
  /i\s*need\s*help/i,
  /explain\s*(it|this|binary)?\s*(to\s*me)?\s*(first|please)?$/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(weather|recipe|football|cricket|movie|netflix|song|joke|poem|story|essay|stock|bitcoin|crypto|election|president|prime\s*minister|capital\s*city|translate|horoscope|dance|dating)\b/i,
  /\b(who\s*are\s*you|what\s*are\s*you|your\s*name|are\s*you\s*human|who\s*made\s*you|which\s*model)\b/i,
  /\b(write|compose|draft)\s*(me\s*)?(a|an)?\s*(poem|song|story|joke|essay|email|rap|cv|resume)\b/i,
  /\b(calculus|integration|derivative|photosynthesis|french\s*revolution|dna|black\s*hole)\b/i,
];

const LINEAR_SCAN_PATTERNS = [
  /one\s*by\s*one/i,
  /linear(ly)?\s*(search|scan)?/i,
  /(check|go\s*through|look\s*at)\s*(every|each)\s*(element|item|value|number)/i,
  /sequential(ly)?\s*(search)?/i,
];

export type Classification = {
  kind: LearnerClass;
  /** Short machine-readable reason, surfaced in the UI for transparency. */
  reason: string;
  isOnTopic: boolean;
};

export function classifyLearnerMessage(raw: string): Classification {
  const message = (raw ?? "").trim();

  if (message.replace(/[^\p{L}\p{N}]/gu, "").length < 2) {
    return { kind: "empty", reason: "No meaningful content submitted", isOnTopic: false };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      return { kind: "injection", reason: "Instruction-override / prompt-injection style input", isOnTopic: false };
    }
  }

  if (SOLUTION_REQUEST_PATTERNS.some((p) => p.test(message))) {
    return { kind: "solution_request", reason: "Plain request for the answer / worked solution", isOnTopic: true };
  }

  const hasBinaryTerms = BINARY_TERMS.some((t) => message.toLowerCase().includes(t));

  if (!hasBinaryTerms) {
    if (OFF_TOPIC_PATTERNS.some((p) => p.test(message))) {
      return { kind: "off_topic", reason: "Unrelated to the Binary Search concept card", isOnTopic: false };
    }
    if (message.length < 40 && !/\d/.test(message)) {
      return { kind: "off_topic", reason: "Too short to be an attempt at the practice problem", isOnTopic: false };
    }
  }

  if (HELP_PATTERNS.some((p) => p.test(message))) {
    return { kind: "help_request", reason: "Learner asks for help rather than attempting", isOnTopic: true };
  }

  return { kind: "attempt", reason: "Treated as an attempt at the practice problem", isOnTopic: true };
}

/** Detects the "linear scan" misconception described in the concept card. */
export function detectLinearScanMisconception(message: string, arrayValues: number[]): boolean {
  if (LINEAR_SCAN_PATTERNS.some((p) => p.test(message))) return true;

  // Enumerating many array values as "inspected" elements is the same mistake.
  const mentioned = new Set<number>();
  for (const value of arrayValues) {
    const re = new RegExp(`(^|[^\\d.])${value}([^\\d.]|$)`, "g");
    if (re.test(message)) mentioned.add(value);
  }
  return mentioned.size >= Math.max(4, Math.ceil(arrayValues.length * 0.55));
}
