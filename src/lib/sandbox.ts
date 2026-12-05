import { runInNewContext } from "node:vm";
import { CONCEPT_CARD } from "./conceptCard";

/**
 * Stretch feature: sandboxed evaluation of a learner's Binary Search
 * implementation against the card's test cases.
 *
 * Isolation measures (documented in the README as a known limitation):
 *  - runs in a fresh V8 context with no `require`, `process`, `import`,
 *    `fetch`, `globalThis` access or filesystem/network capability;
 *  - hard per-execution timeout and a size cap on submitted code;
 *  - risky tokens rejected before execution;
 *  - the core tutoring experience never depends on this feature.
 */

const FORBIDDEN_TOKENS = [
  /\brequire\s*\(/,
  /\bprocess\b/,
  /\bimport\b/,
  /\beval\s*\(/,
  /\bFunction\s*\(/,
  /\bglobalThis\b/,
  /\b__proto__\b/,
  /\bconstructor\b/,
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\blocalStorage\b/,
  /\bexecSync\b/,
];

export type CodeTestResult = {
  array: number[];
  target: number;
  expected: number;
  actual: number | null;
  passed: boolean;
  error?: string;
};

export type CodeRunResult = {
  ok: boolean;
  results: CodeTestResult[];
  passed: number;
  total: number;
  error: string | null;
  logs: string[];
};

const MAX_CODE_LENGTH = 4000;

function safeStringify(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return "[object]";
    }
  }
  return String(value);
}

export function runBinarySearchSubmission(code: string): CodeRunResult {
  const logs: string[] = [];
  const trimmed = (code ?? "").trim();

  if (trimmed.length === 0) {
    return { ok: false, results: [], passed: 0, total: CONCEPT_CARD.codeTestCases.length, error: "No code submitted.", logs };
  }
  if (trimmed.length > MAX_CODE_LENGTH) {
    return { ok: false, results: [], passed: 0, total: CONCEPT_CARD.codeTestCases.length, error: "Submission exceeds 4000 characters.", logs };
  }
  const offending = FORBIDDEN_TOKENS.find((pattern) => pattern.test(trimmed));
  if (offending) {
    return {
      ok: false,
      results: [],
      passed: 0,
      total: CONCEPT_CARD.codeTestCases.length,
      error: "Submission uses a capability that is not available in the sandbox (require/import/process/eval/etc.).",
      logs,
    };
  }

  const sandbox = {
    console: { log: (...args: unknown[]) => logs.push(args.map(safeStringify).join(" ")) },
    Math,
    Number,
    Array,
    String,
    JSON,
    Boolean,
    isNaN,
    isFinite,
    parseInt,
    parseFloat,
    Infinity,
    NaN,
    undefined,
    binarySearch: undefined as unknown,
  };

  try {
    const resolved = runInNewContext(
      `(function(){ ${trimmed}\n; if (typeof binarySearch === "function") { return binarySearch; } if (typeof search === "function") { return search; } return null; })()`,
      sandbox,
      { timeout: 500, filename: "learner-submission.js" },
    );
    if (typeof resolved === "function") {
      sandbox.binarySearch = resolved as (arr: number[], target: number) => unknown;
    }
  } catch (error) {
    return {
      ok: false,
      results: [],
      passed: 0,
      total: CONCEPT_CARD.codeTestCases.length,
      error: `Could not load submission: ${error instanceof Error ? error.message : "unknown error"}`,
      logs,
    };
  }

  if (typeof sandbox.binarySearch !== "function") {
    return {
      ok: false,
      results: [],
      passed: 0,
      total: CONCEPT_CARD.codeTestCases.length,
      error: 'Define a function named `binarySearch(arr, target)`.',
      logs,
    };
  }

  const results: CodeTestResult[] = [];
  for (const testCase of CONCEPT_CARD.codeTestCases) {
    try {
      const actual = runInNewContext(
        `binarySearch(${JSON.stringify(testCase.array)}, ${JSON.stringify(testCase.target)})`,
        sandbox,
        { timeout: 500, filename: "learner-test.js" },
      );
      const numeric = typeof actual === "number" && Number.isFinite(actual) ? actual : null;
      results.push({
        array: [...testCase.array],
        target: testCase.target,
        expected: testCase.expected,
        actual: numeric,
        passed: numeric !== null && numeric === testCase.expected,
        error: numeric === null ? "Did not return a number." : undefined,
      });
    } catch (error) {
      results.push({
        array: [...testCase.array],
        target: testCase.target,
        expected: testCase.expected,
        actual: null,
        passed: false,
        error: error instanceof Error ? error.message : "Execution error",
      });
    }
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    ok: passed === results.length,
    results,
    passed,
    total: results.length,
    error: null,
    logs: logs.slice(0, 20),
  };
}
