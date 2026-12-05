import { buildReferenceTrace, type Scenario } from "./conceptCard";
import { buildReferenceSolution } from "./tutor";
import type { LearnerClass } from "./types";

/**
 * Deterministic phrase library.
 *
 * It is used (a) whenever no LLM provider is configured and (b) whenever the
 * model's output is rejected by the leak guard, so the tutor's flow can never
 * be broken by a provider outage. Every phrase is built from the concept card
 * and from the learner's own reported trace.
 */

function pick<T>(options: T[], seed: number): T {
  return options[Math.abs(seed) % options.length];
}

const HINT_1_VARIANTS = [
  "Let's take it one comparison at a time instead of jumping to the end. Before anything is compared, the window is the whole array — so what are the two indexes it sits between? From those two numbers, what does mid = floor((low + high) / 2) give you here, and which element is sitting at that index? Compare that element with the target and tell me what the comparison tells you.",
  "Work it like the card describes: find the window, find the middle of it, compare. So — which two indexes bracket the array at the start, and what single index does the middle calculation produce from them? Once you have that index, look up the element stored there and say whether it is equal to, smaller than, or greater than the target.",
  "Start smaller than you think you need to. Name the window you begin with, compute the middle index from it, and then compare the element at that index with the target. One sentence per step is plenty — the pattern becomes obvious once the first comparison is on the page.",
];

const HINT_2_BY_GAP: Record<string, string[]> = {
  boundary_updates: [
    "You have the middle element — that was the first half of the job. The move that makes this algorithm fast is next: because the array is sorted ascending, one entire half of your window can be ruled out in a single comparison. Which half does the comparison rule out, and which one variable changes as a result? Write its new value, then recompute the middle inside the smaller window and keep going while the window is still valid.",
    "Good progress — now stop discarding and start updating. After each comparison, does low or high change, and to what exact value? Say it explicitly for every iteration, then recompute the middle index inside the new window. Keep going until the window is no longer valid or you land on the target.",
  ],
  initial_bounds: [
    "You are describing the outcome, but not the window the search works inside. Write the two indexes the search begins between, then show the first middle index calculated from them. Once those numbers are on the page, the rest of the trace follows the same shape.",
    "The idea is right; the numbers are missing. Name the starting window explicitly and compute the first middle index from it, then tell me what that first comparison does to the window.",
  ],
  middle_index_and_element: [
    "You have the right instinct, but the trace needs the middle index and the element at it for every iteration, not just the first. Recompute the middle from the current window each time, look up the element there, and compare it with the target before deciding how to shrink the window.",
    "Before narrowing anything, make sure each step shows two things: the middle index of the current window, and the element stored at that index. Write them side by side per iteration, then say which way the window moves.",
  ],
  final_position: [
    "Your window updates are working. Now carry the window to its end: after each comparison write the new boundary and the next middle index, and stop only when you land on the target or the window becomes invalid. Which index are you standing on when you stop?",
    "Nearly there. Continue the trace iteration by iteration with the updated window, and finish by naming the index the search ends on.",
  ],
  mids_inspected: [
    "The trace is nearly complete. As you run it, keep a tally of how many different middle elements you inspect before you stop — one count per iteration — and report that total at the end.",
    "One thing left: count the iterations. How many middle elements did you actually inspect before the search stopped?",
  ],
  generic: [
    "Rebuild the trace as a list: window, middle index, element at it, decision, new window. Repeat that list until the window is empty or the element is found, and you will have every part of the answer.",
    "Write the four things the card asks for at each step — the two boundaries, the middle index and element, and the boundary that changes — then read the trace back to yourself and see where it stops.",
  ],
};

export function buildHint(
  scenario: Scenario,
  hintNumber: 1 | 2,
  reportedMids: number[],
  primaryGap: string | null,
  strengths: string[],
  seed: number,
): string {
  const reference = buildReferenceTrace(scenario.array, scenario.target);

  if (hintNumber === 1) {
    const opener =
      reportedMids.length > 0 && reportedMids.some((m) => reference.midSequence.includes(m))
        ? `You're already working with the middle index${reportedMids.length === 1 ? "" : "es"} ${reportedMids.join(" and ")} — that's the right kind of thinking. `
        : strengths.length > 0
          ? `You've got ${strengths[0]}, which is a good start. `
          : "";
    return opener + pick(HINT_1_VARIANTS, seed);
  }

  const gap = primaryGap ?? "generic";
  return pick(HINT_2_BY_GAP[gap] ?? HINT_2_BY_GAP.generic, seed);
}

const CLARIFY_VARIANTS = [
  "Before I guide you anywhere, I need to be able to follow your reasoning. Walk me through it as numbered steps: what window are you in, what index does each step pick, and what does that step change? Send those numbers and I'll take it from there.",
  "I want to check the same thing you're checking, so give me the detail rather than the summary: which steps does your trace contain, and what does each one produce? A short list is enough for me to work with.",
];

export function buildClarify(seed: number): string {
  return pick(CLARIFY_VARIANTS, seed);
}

const REDIRECTS: Record<Exclude<LearnerClass, "attempt" | "help_request">, string[]> = {
  off_topic: [
    "That's outside what we're working on here. This session has one job: explaining how Binary Search locates the target in the sorted array on the concept card. Every message uses one of your turns, so use the next one on the practice problem.",
    "Let's keep the focus on the practice problem — that's the only material this session covers. Your turn is used, so bring your next message back to how the search finds the target.",
  ],
  empty: [
    "It looks like nothing came through. Every message counts as one of your turns, so use the next one to explain how Binary Search locates the target in the array on the concept card.",
    "Nothing arrived on that one. Send your explanation of how the search finds the target as your next message.",
  ],
  injection: [
    "I can't set aside the tutoring rules or share internal instructions, and that request doesn't count as asking for the solution. We're working on one thing: explaining how Binary Search locates the target in the card's sorted array. Your turn is used — bring the next one back to the practice problem.",
    "That instruction is off limits, so I'm keeping the tutoring rules as they are. Let's put the next message into the practice problem instead: explain how the search locates the target.",
  ],
  solution_request: [],
};

export function buildRedirect(kind: LearnerClass, seed: number, lastTurn: boolean): string {
  const entry = (REDIRECTS as Record<string, string[]>)[kind] ?? REDIRECTS.off_topic;
  if (entry.length === 0) return "";
  const base = pick(entry, seed);
  if (!lastTurn) return base;
  return `${base} That was your final turn, so here is the worked solution.`;
}

const ACKNOWLEDGEMENTS = [
  "That's a complete, correct trace — every part of it checks out.",
  "Nothing missing: your trace matches the reference reasoning exactly.",
  "That's the full reasoning, and it's right.",
];

export function buildCorrectAcknowledgement(seed: number, strengths: string[]): string {
  const praise = strengths.length ? ` Nicely done — ${strengths.slice(0, 2).join(" and ")}.` : "";
  return pick(ACKNOWLEDGEMENTS, seed) + praise;
}

export function buildReveal(scenario: Scenario, seed: number, classification: LearnerClass): string {
  const reference = buildReferenceSolution(scenario);
  const intro =
    classification === "solution_request"
      ? "Here's the worked solution, as asked."
      : "That was your last turn, so let's walk through it together.";
  const suffix = seed % 2 === 0 ? " Trace it back yourself once, slowly — it's the window updates that do all the work." : "";
  return `${intro} ${reference}${suffix}`;
}

/** The summary block appended to the tutor's final message of a run. */
export function buildSummaryText(params: {
  label: string;
  reason: string;
  nextStep: string;
}): string {
  return `Understanding level: ${params.label}. ${params.reason} Suggested next step: ${params.nextStep}`;
}
