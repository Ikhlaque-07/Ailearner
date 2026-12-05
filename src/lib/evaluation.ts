import { buildReferenceTrace, type ReferenceTrace, type Scenario } from "./conceptCard";
import { detectLinearScanMisconception } from "./guardrails";
import type { Checkpoint, LearnerTraceView, Verdict } from "./types";

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

/** Terminators that end a "mid = …" clause when reading a learner's prose. */
const CLAUSE_END =
  /(?:\s(?:and|which|so|then|but|because|that|where|while|also|hence|therefore)\b|[,;.!?]|→|->|<|>|\[|\n)/i;

type Extraction = {
  lows: number[];
  highs: number[];
  mids: number[];
  arrayValuesAt: Array<{ index: number; value: number }>;
  finalIndex: number | null;
  countInspected: number | null;
  claimsNotFound: boolean;
  claimsFound: boolean;
  hasNumericTrace: boolean;
  hasApproachLanguage: boolean;
  directionPerMid: Map<number, "right" | "left" | "found" | "unknown">;
};

function uniqConsecutive(values: number[]): number[] {
  const out: number[] = [];
  for (const value of values) {
    if (Number.isFinite(value) && (out.length === 0 || out[out.length - 1] !== value)) out.push(value);
  }
  return out;
}

function parseCount(text: string): number | null {
  const word = "(\\d+|one|two|three|four|five|six|seven|eight|nine)";
  const patterns = [
    new RegExp(`\\b${word}\\s*(?:middle|mid)\\s*(?:elements?|values?|indexes?|indices?|items?)\\s*(?:were\\s*)?(?:inspected|checked|compared|visited)?`, "i"),
    new RegExp(`\\b(?:inspected|checked|compared|looked\\s*at|visited)\\s*${word}\\s*(?:middle|mid|elements?|times|values?)`, "i"),
    new RegExp(`\\b${word}\\s*(?:mids|middles|middle\\s*elements?|middle\\s*values?|middle\\s*indexes?|iterations?|comparisons?|steps?)\\b`, "i"),
    new RegExp(`\\b(?:inspected|checked|compared|visited)\\s*(?:a\\s*total\\s*of\\s*)?${word}\\b`, "i"),
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const token = match[1].toLowerCase();
      if (/^\d+$/.test(token)) return Number(token);
      if (WORD_NUMBERS[token] !== undefined) return WORD_NUMBERS[token];
    }
  }
  return null;
}

/**
 * Reads every "mid …" clause and returns the value the learner attached to it.
 * Handles `mid = 4`, `the first mid is 4`, `mid 4 → …`, and
 * `mid = (0 + 8) / 2 = 4`, while skipping the generic formula and any clause
 * that is really about low/high.
 */
type MidReading = { offset: number; value: number };

/** Reads "mid = 4", "the first mid is 4", "mid 4 → …" and "mid = (0+8)/2 = 4". */
function extractMidValues(text: string): MidReading[] {
  const results: MidReading[] = [];
  for (const match of text.matchAll(/\bmid(?:dle)?(?:\s+index)?\b/gi)) {
    const offset = (match.index ?? 0) + match[0].length;
    const rest = text.slice(offset, offset + 70);
    const end = rest.search(CLAUSE_END);
    const segment = (end === -1 ? rest : rest.slice(0, end)).trim();
    if (!segment) continue;
    if (/floor\s*\(/i.test(segment)) continue;
    if (/\b(low|high)\b/i.test(segment)) continue;
    const numbers = segment.match(/-?\d+(?:\.\d+)?/g);
    if (!numbers || numbers.length === 0) continue;
    // Prefer the number that follows the last "=" / ":" (handles
    // "mid = (0 + 8) / 2 = 4"), otherwise the first number in the clause
    // (handles "the middle index is 6 holding 38").
    const lastAssignment = Math.max(segment.lastIndexOf("="), segment.lastIndexOf(":"));
    let token: string;
    if (lastAssignment !== -1) {
      const tail = segment.slice(lastAssignment + 1).match(/-?\d+(?:\.\d+)?/);
      token = tail ? tail[0] : numbers[numbers.length - 1];
    } else {
      token = numbers[0];
    }
    const value = Number(token);
    if (Number.isFinite(value)) results.push({ offset: match.index ?? 0, value });
  }
  return results;
}

export function extractLearnerFacts(message: string): Extraction {
  const text = (message ?? "").replace(/\u00a0/g, " ");
  const lows: number[] = [];
  const highs: number[] = [];
  const arrayValuesAt: Array<{ index: number; value: number }> = [];

  const collect = (list: number[], re: RegExp) => {
    for (const match of text.matchAll(re)) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) list.push(value);
    }
  };

  collect(lows, /\blow(?:er\s*bound(?:ary)?)?\s*(?:=|is|was|:|becomes|set\s*to|→|->|to)?\s*(-?\d+)/gi);
  collect(highs, /\bhigh(?:er\s*bound(?:ary)?)?\s*(?:=|is|was|:|becomes|set\s*to|→|->|to)?\s*(-?\d+)/gi);

  const arrayValueEvents: Array<{ offset: number; index: number; value: number }> = [];
  for (const match of text.matchAll(/\b(?:array|arr|a|list)\s*\[\s*(\d+)\s*\]\s*(?:=|is|was|:|→|->)\s*(-?\d+)/gi)) {
    arrayValueEvents.push({
      offset: match.index ?? 0,
      index: Number(match[1]),
      value: Number(match[2]),
    });
  }
  arrayValuesAt.push(...arrayValueEvents.map((event) => ({ index: event.index, value: event.value })));

  // Interleave "mid = n" and "array[n] = v" readings in document order, then
  // collapse repeats so "mid = 4, array[4] = 23" is one iteration, not two.
  const readings: MidReading[] = [
    ...extractMidValues(text),
    ...arrayValueEvents.map((event) => ({ offset: event.offset, value: event.index })),
  ].sort((first, second) => first.offset - second.offset);
  const mids = uniqConsecutive(readings.map((reading) => reading.value));

  let finalIndex: number | null = null;
  for (const match of text.matchAll(
    /\b(?:found\s*(?:at|in)?|index|position|location|slot|returned?)\D{0,14}(-?\d+)/gi,
  )) {
    finalIndex = Number(match[1]);
  }
  const returnMatch = text.match(/\b(?:returns?|result|output|answer)\s*[:=]?\s*(-?\d+)/i);
  if (finalIndex === null && returnMatch) finalIndex = Number(returnMatch[1]);

  const claimsNotFound =
    /(not\s*(?:present|found|in\s*the\s*array)|doesn'?t\s*exist|isn'?t\s*there|absent|return\s*-?\s*1|low\s*>\s*high)/i.test(text);
  const claimsFound = /(found|located|present|exists|matched)/i.test(text) && !claimsNotFound;

  // Direction taken after each reported mid, read from the learner's own words.
  const directionPerMid = new Map<number, "right" | "left" | "found" | "unknown">();
  for (const reading of readings) {
    const window = text.slice(reading.offset, reading.offset + 90);
    if (/found|located|matched|equals|==/i.test(window)) directionPerMid.set(reading.value, "found");
    else if (/\bright\b|\blow\s*(?:=|to)\s*\d|\bgoes?\s*(?:to\s*)?right|\bsmaller than\b|\bgreater\b/i.test(window))
      directionPerMid.set(reading.value, "right");
    else if (/\bleft\b|\bhigh\s*(?:=|to)\s*\d|\bgoes?\s*(?:to\s*)?left|\bgreater than\b/i.test(window))
      directionPerMid.set(reading.value, "left");
    else directionPerMid.set(reading.value, "unknown");
  }

  return {
    lows,
    highs,
    mids,
    arrayValuesAt,
    finalIndex,
    countInspected: parseCount(text),
    claimsNotFound,
    claimsFound,
    hasNumericTrace: /\d/.test(text),
    // Trace-bearing language only: generic concept words ("halves the list")
    // do not count, otherwise a vague summary would never be clarified.
    hasApproachLanguage:
      /\b(mid|middle|low|high|index|indexes|indices|iteration|iterations|one\s*by\s*one|each\s*element|every\s*element|bound|bounds|window|linear)\b/i.test(
        text,
      ),
    directionPerMid,
  };
}

export type EvaluationResult = {
  verdict: Verdict;
  checkpoints: Checkpoint[];
  trace: LearnerTraceView;
  /** What the next hint should target, derived from the learner's own words. */
  primaryGap: string | null;
  /** Positive things the learner did say, so hints can acknowledge progress. */
  strengths: string[];
  linearScan: boolean;
  hasNumericTrace: boolean;
  hasApproachLanguage: boolean;
};

const GAP_LABELS: Record<string, string> = {
  initial_bounds: "the starting values of low and high",
  middle_index_and_element: "the middle index and the element at it, for each iteration",
  boundary_updates: "how low or high changes after a comparison",
  final_position: "the final index where the search lands",
  mids_inspected: "how many middle elements get inspected",
};

/**
 * Grounded evaluation: the learner's written explanation is compared against a
 * deterministically computed reference trace for the same array/target pair.
 * Equivalent wording, arithmetic and tables are accepted, as the concept card
 * requires; partial traces are treated as incorrect for flow purposes.
 */
export function evaluateAttempt(scenario: Scenario, message: string): EvaluationResult {
  const reference: ReferenceTrace = buildReferenceTrace(scenario.array, scenario.target);
  const facts = extractLearnerFacts(message);
  const linearScan = detectLinearScanMisconception(message, scenario.array);
  const reportedMids = facts.mids;
  const checkpoints: Checkpoint[] = [];
  const strengths: string[] = [];

  // 1. Initial bounds
  const boundsSatisfied = facts.lows.includes(reference.initialLow) && facts.highs.includes(reference.initialHigh);
  checkpoints.push({
    id: "initial_bounds",
    label: "Initial values of low and high",
    satisfied: boundsSatisfied,
    evidence: boundsSatisfied
      ? `low = ${reference.initialLow}, high = ${reference.initialHigh}`
      : facts.lows.includes(reference.initialLow) || facts.highs.includes(reference.initialHigh)
        ? "Only one of the two starting bounds was given"
        : null,
  });

  // 2. Middle index and element for every iteration
  const referenceMidSet = new Set(reference.midSequence);
  const midSequenceMatches =
    reference.midSequence.length > 0 &&
    reportedMids.length === reference.midSequence.length &&
    reportedMids.every((value, position) => value === reference.midSequence[position]);
  const someMidsCorrect = reportedMids.some((value) => referenceMidSet.has(value));
  const arrayValuesCorrect = facts.arrayValuesAt.filter(
    (entry) => referenceMidSet.has(entry.index) && scenario.array[entry.index] === entry.value,
  ).length;
  const midsSatisfied = midSequenceMatches && (arrayValuesCorrect > 0 || facts.arrayValuesAt.length === 0);
  checkpoints.push({
    id: "middle_index_and_element",
    label: "Middle index and array element in every iteration",
    satisfied: midsSatisfied,
    evidence: midsSatisfied
      ? `mid sequence ${reportedMids.join(", ")}`
      : someMidsCorrect
        ? `mid values mentioned: ${reportedMids.join(", ") || "none"} (reference: ${reference.midSequence.join(", ")})`
        : null,
  });

  // 3. Boundary updates
  const expectedUpdates: Array<{ variable: "low" | "high"; value: number }> = [];
  for (const row of reference.rows) {
    if (row.arrayMid === scenario.target) continue;
    if (row.arrayMid < scenario.target) expectedUpdates.push({ variable: "low", value: row.mid + 1 });
    else expectedUpdates.push({ variable: "high", value: row.mid - 1 });
  }
  const missingUpdates = expectedUpdates.filter((update) =>
    update.variable === "low" ? !facts.lows.includes(update.value) : !facts.highs.includes(update.value),
  );
  const updatesSatisfied = expectedUpdates.length > 0 && missingUpdates.length === 0;
  checkpoints.push({
    id: "boundary_updates",
    label: "How low or high changes after each comparison",
    satisfied: updatesSatisfied,
    evidence: updatesSatisfied
      ? expectedUpdates.map((update) => `${update.variable} = ${update.value}`).join(", ")
      : missingUpdates.length > 0 && missingUpdates.length < expectedUpdates.length
        ? `Missing update: ${missingUpdates.map((update) => `${update.variable} = ${update.value}`).join(", ")}`
        : null,
  });

  // 4. Final index / outcome (a "found" claim at the last reported mid counts)
  const foundInference = facts.claimsFound && reportedMids[reportedMids.length - 1] === reference.finalIndex;
  const finalSatisfied = reference.found
    ? (facts.finalIndex !== null && facts.finalIndex === reference.finalIndex) || foundInference
    : facts.claimsNotFound || (facts.finalIndex !== null && facts.finalIndex === -1);
  checkpoints.push({
    id: "final_position",
    label: reference.found ? "Final index at which the target is found" : "Correct conclusion that the target is absent",
    satisfied: finalSatisfied,
    evidence: finalSatisfied
      ? reference.found
        ? `index ${reference.finalIndex}`
        : "target not present"
      : null,
  });

  // 5. Number of middle elements inspected
  const countSatisfied = facts.countInspected !== null && facts.countInspected === reference.midsInspected;
  checkpoints.push({
    id: "mids_inspected",
    label: "Number of middle elements inspected",
    satisfied: countSatisfied,
    evidence: countSatisfied ? `${reference.midsInspected} middle element(s)` : null,
  });

  if (boundsSatisfied) strengths.push("you set the starting bounds correctly");
  if (someMidsCorrect) strengths.push("you worked with the middle index");
  if (updatesSatisfied) strengths.push("your boundary updates are right");
  if (finalSatisfied) strengths.push("your final position is right");
  if (countSatisfied) strengths.push("you counted the middle elements correctly");

  const satisfiedCount = checkpoints.filter((checkpoint) => checkpoint.satisfied).length;
  const contradictsReference =
    facts.finalIndex !== null &&
    reference.found &&
    facts.finalIndex !== reference.finalIndex &&
    facts.finalIndex >= 0 &&
    !referenceMidSet.has(facts.finalIndex);

  let verdict: Verdict;
  if (satisfiedCount === checkpoints.length) {
    verdict = "correct";
  } else if (linearScan) {
    verdict = satisfiedCount >= 2 ? "partial" : "incorrect";
  } else if (satisfiedCount === 0 && contradictsReference) {
    verdict = "incorrect";
  } else if (satisfiedCount > 0) {
    verdict = "partial";
  } else {
    verdict = "incorrect";
  }

  const trace: LearnerTraceView = {
    array: scenario.array,
    target: scenario.target,
    reportedMids,
    reportedDecisions: reportedMids.map((mid) => ({
      mid,
      direction: facts.directionPerMid.get(mid) ?? "unknown",
    })),
    valid: reportedMids.length > 0,
  };

  const firstMissing = checkpoints.find((checkpoint) => !checkpoint.satisfied);

  return {
    verdict,
    checkpoints,
    trace,
    primaryGap: firstMissing ? GAP_LABELS[firstMissing.id] ?? "the missing part of the trace" : null,
    strengths,
    linearScan,
    hasNumericTrace: facts.hasNumericTrace,
    hasApproachLanguage: facts.hasApproachLanguage,
  };
}
