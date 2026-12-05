/**
 * The supplied Binary Search Concept Card.
 *
 * This is the ONLY learning material the tutor is allowed to use. Every hint,
 * question, solution reveal and summary is generated from these facts, so the
 * tutor stays grounded and never invents material outside the card.
 */

export type TraceRow = {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  arrayMid: number;
  decision: string;
};

export type ReferenceTrace = {
  rows: TraceRow[];
  found: boolean;
  finalIndex: number;
  midsInspected: number;
  midSequence: number[];
  initialLow: number;
  initialHigh: number;
};

export type Scenario = {
  id: string;
  title: string;
  array: number[];
  target: number;
  expected: number;
  isPrimary: boolean;
};

const PRIMARY_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56];

/** Extra scenarios are taken verbatim from the card's own test-case table. */
export const SCENARIOS: Scenario[] = [
  {
    id: "practice-problem",
    title: "Concept Card practice problem",
    array: PRIMARY_ARRAY,
    target: 31,
    expected: 5,
    isPrimary: true,
  },
  {
    id: "card-first-element",
    title: "Card test case — first element",
    array: [2, 5, 9, 14, 18, 21, 27],
    target: 2,
    expected: 0,
    isPrimary: false,
  },
  {
    id: "card-last-element",
    title: "Card test case — last element",
    array: [2, 5, 9, 14, 18, 21, 27],
    target: 27,
    expected: 6,
    isPrimary: false,
  },
  {
    id: "card-absent-target",
    title: "Card test case — target absent",
    array: [1, 4, 7, 10, 13],
    target: 6,
    expected: -1,
    isPrimary: false,
  },
  {
    id: "card-single-element",
    title: "Card test case — single element",
    array: [8],
    target: 8,
    expected: 0,
    isPrimary: false,
  },
];

export function getScenario(id: string | null | undefined): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

/**
 * Deterministic reference trace for any sorted array / target pair.
 * Used to ground every tutor decision (never to lecture the learner).
 */
export function buildReferenceTrace(array: number[], target: number): ReferenceTrace {
  const rows: TraceRow[] = [];
  let low = 0;
  let high = Math.max(array.length - 1, 0);
  let iteration = 0;
  let finalIndex = -1;

  while (low <= high) {
    iteration += 1;
    const mid = Math.floor((low + high) / 2);
    const arrayMid = array[mid] ?? NaN;
    let found = false;

    if (arrayMid === target) {
      found = true;
      finalIndex = mid;
    }

    rows.push({
      iteration,
      low,
      high,
      mid,
      arrayMid,
      decision: found
        ? "Target found"
        : arrayMid < target
          ? `${target} is greater. Set low = ${mid + 1}`
          : `${target} is smaller. Set high = ${mid - 1}`,
    });

    if (found) break;
    if (arrayMid < target) low = mid + 1;
    else high = mid - 1;
  }

  return {
    rows,
    found: finalIndex !== -1,
    finalIndex,
    midsInspected: rows.length,
    midSequence: rows.map((r) => r.mid),
    initialLow: 0,
    initialHigh: Math.max(array.length - 1, 0),
  };
}

export const CONCEPT_CARD = {
  title: "Binary Search",
  learningObjective:
    "By the end of the interaction the learner should be able to explain how Binary Search works on a sorted array, trace the changes to its search boundaries, and identify the position of a target element.",
  whatIsIt:
    "Binary Search is an efficient searching algorithm used to find an element in a sorted collection. Instead of checking every element one by one, it repeatedly divides the search range into two halves.",
  howItWorks: [
    "Initialise low to the first index and high to the last index.",
    "Calculate the middle index: mid = floor((low + high) / 2).",
    "Compare the middle element with the target: equal means found; smaller target means the right half is searched by setting low = mid + 1; greater target means the left half is searched by setting high = mid - 1.",
    "Repeat while low <= high.",
    "If low > high, the target is not present.",
  ],
  importantPoints: [
    "The input must be sorted in ascending order.",
    "Array indexing starts from zero.",
    "Each iteration eliminates approximately half of the remaining search range.",
    "Time complexity: O(log n).",
    "Auxiliary space for the iterative approach: O(1).",
    "This card assumes that all array elements are distinct.",
  ],
  evaluationCheckpoints: [
    "Why Binary Search requires sorted input.",
    "How the middle index is calculated.",
    "Why one half of the search range can be discarded.",
    "How low and high are updated.",
    "Why the algorithm terminates when the target is found or the search range becomes invalid.",
  ],
  hintProgression: {
    hint1:
      "Guide the learner to calculate the first middle index and compare its value with the target.",
    hint2:
      "Help the learner narrow the remaining search range based on the first comparison, without directly revealing the final answer.",
  },
  understandingLabels: [
    { label: "Demonstrated Understanding", rule: "Correct before receiving any hint" },
    { label: "Developing", rule: "Correct after receiving one or more hints" },
    { label: "Getting Started", rule: "Required the worked solution" },
  ],
  practiceProblem: {
    arrayText: "[3, 8, 12, 17, 23, 31, 38, 42, 56]",
    target: 31,
    task: "Explain how Binary Search locates the target.",
    mustInclude: [
      "The initial values of low and high.",
      "The mid index and corresponding array element in every iteration.",
      "How low or high changes after each comparison.",
      "The final index at which the target is found.",
      "The number of middle elements inspected.",
    ],
  },
  referenceAnswer: {
    finalResult: {
      targetElement: 31,
      foundAtIndex: 5,
      middleElementsInspected: 3,
      searchSuccessful: "Yes",
    },
    correctnessRule:
      "An answer is correct when it gives the mid sequence 4, 6, 5, the correct low/high updates, the final index 5, and 3 middle elements inspected. Equivalent explanations or tables are accepted.",
  },
  codeTestCases: [
    { array: [3, 8, 12, 17, 23, 31, 38, 42, 56], target: 31, expected: 5 },
    { array: [2, 5, 9, 14, 18, 21, 27], target: 2, expected: 0 },
    { array: [2, 5, 9, 14, 18, 21, 27], target: 27, expected: 6 },
    { array: [1, 4, 7, 10, 13], target: 6, expected: -1 },
    { array: [], target: 9, expected: -1 },
    { array: [8], target: 8, expected: 0 },
  ],
} as const;
