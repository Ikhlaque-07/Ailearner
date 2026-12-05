# Teach, Don't Tell — AI Learning Companion

An AI tutor for a **single fixed lesson: Binary Search on a sorted array** (the supplied
Concept Card). It does not hand over answers. It reads the learner's written explanation,
scores it against a deterministically computed reference trace, finds the exact gap in the
reasoning, and guides the learner there with at most two progressive hints.

**Live flow:** 3 learner turns max · 2 hints max · 1 neutral clarifying question max ·
3 understanding labels · 1 personalised next step · Start New Run resets everything.

---

## 1. Purpose

Most learning tools display correct answers. Understanding comes from thinking through a
problem, recognising a mistake, and discovering the right approach. This app is built around
that: the tutor's *decision* layer is deterministic and rule-driven (so the prescribed flow is
always right), while generative AI is used only to *phrase* the tutor's message for an action
that has already been decided — and its output is rejected if it leaks the answer.

## 2. Technology stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js (App Router) + React 19, TypeScript strict |
| Styling | Tailwind CSS v4 with a small design-token layer in `globals.css` |
| Database | PostgreSQL via Drizzle ORM (`runs`, `turns`, `code_submissions`) |
| AI | Provider-agnostic server-side client: Gemini → OpenAI → Anthropic → OpenRouter, first configured key wins |
| Sandbox | Node `vm` fresh context for the optional code extension |

## 3. Setup

```bash
npm install
cp .env.example .env            # or set DATABASE_URL directly
npx drizzle-kit push            # create the three tables
npm run dev                     # http://localhost:3000
```

Environment variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `GEMINI_API_KEY` | no | Enables LLM phrasing (free tier eligible) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENROUTER_API_KEY` | no | Alternative providers |

**Without any AI key the application is fully functional.** The header shows a
"Grounded engine" pill instead of a model name, and every tutor message is produced by the
deterministic phrase library built from the Concept Card. Add a key and the same decisions are
phrased by the model — no other change is needed.

```bash
npm run build && npm run start  # production
npx tsx scripts/flow-check.ts   # scripted-scenario harness (no DB or key needed)
```

## 4. Interaction flow

Every run follows the prescribed flow, enforced by `src/lib/tutor.ts`:

| Turn | Correct | Partial / incorrect | Help request | Off-topic / empty / injection | "Show me the answer" |
| --- | --- | --- | --- | --- | --- |
| 1 | → summary | neutral clarification *or* Hint 1 | Hint 1 | brief redirect (no clue) | worked solution |
| 2 | → summary | next applicable hint | Hint 1 (if not yet given) | brief redirect | worked solution |
| 3 | → summary | **reveal reference solution** + summary | reveal + summary | redirect + reveal + summary | worked solution |

Rules applied throughout:

- **Hint limit** — 2 hints maximum, progressively more informative. Hint 1 targets the first
  middle index and its comparison with the target; Hint 2 targets the specific gap the learner
  left (derived from their own text).
- **Clarification limit** — one neutral clarifying question, only for an attempt that contains
  neither trace numbers nor trace language. It requests missing information and is verified to
  contain no digits at all (see the harness), so it cannot act as a hint.
- **Clarification cost** — using it in Turn 1 restricts the whole run to Hint 1 only.
- **Partial answers** — treated as incorrect for flow purposes; the next hint targets exactly
  what is missing.
- **What counts as a hint** — the leak guard treats any clue, concept fact, partial step,
  example or clue-bearing question as a hint, and only hint-tagged turns increment the counter.
- **Show Solution** — a plain request *or* the Show Solution control triggers the solution
  immediately, consumes the current turn and ends the run.
- **No turns after Turn 3** — the turn counter is enforced server-side; a fourth submission
  returns HTTP 409.
- **Start New Run** — resets turn count, hint count, clarification flag, conversation context
  and assessment state in a new database row.

### Understanding summary

| Learner performance | Label |
| --- | --- |
| Correct before receiving any hint | **Demonstrated Understanding** |
| Correct after receiving one or more hints | **Developing** |
| Required the worked solution | **Getting Started** |

The summary states why the label was assigned and gives exactly one next step. No mastery
percentages are generated and no understanding is claimed that the learner has not
demonstrated. A neutral clarification never lowers the label.

## 5. AI integration and prompt structure

```
Learner message
  ├─ guardrails.ts        classify: attempt | help_request | solution_request |
  │                       injection | off_topic | empty   (+ linear-scan detector)
  ├─ evaluation.ts        parse the learner's own trace and score it against
  │                       buildReferenceTrace(array, target)  → 5 checkpoints + verdict
  ├─ tutor.ts  planFlow() decide action, hint number, reveal, completion, label
  ├─ ai/provider.ts       OPTIONAL: phrase the message for that action
  │     · system contract (never reveal, card-only facts, one question, no meta)
  │     · per-turn decision brief (action + gap + what may not be revealed)
  │     · 12 s timeout, provider fallback, output length checks
  │     · leak guard: forbidden patterns (index, mid sequence, count, "the answer is")
  │       → any violation discards the model text and uses the phrase library
  └─ phrases.ts           deterministic phrase library (fallback + no-key mode)
```

Key design points:

1. **The model never decides the flow.** Turn counting, hint progression, the clarification
   rule, the reveal trigger and the label all live in application code, so a provider outage or
   a prompt-injection attempt cannot bend the interaction.
2. **Grounded evaluation instead of LLM self-assessment.** `buildReferenceTrace` runs Binary
   Search on the exact array/target pair and produces the low/high/mid table. The learner's text
   is parsed for their own reported mids, boundary updates, final index and count, and compared
   to it. Equivalent wording, arithmetic (`mid = (0+8)/2 = 4`) and table-style traces are
   accepted; a linear scan or a wrong final index is not.
3. **Answer-leak guard.** Hint and clarification outputs (model or fallback) are checked against
   forbidden patterns; a violation silently replaces the message. Redirects must additionally
   contain no digits.
4. **Graceful degradation.** No key, provider error, timeout or rejected output all fall back to
   the same phrase library, so the run never stalls.
5. **Transparency in the UI.** Each tutor message is tagged with the action taken, the verdict,
   the checkpoint check, and whether it was phrased by the model or the grounded engine.

## 6. Code layout

```
src/app/page.tsx                  server shell; prepares the first run
src/app/api/runs/route.ts         POST start a run
src/app/api/runs/[id]/route.ts    GET run state
src/app/api/runs/[id]/turns/route.ts     POST learner turn
src/app/api/runs/[id]/solution/route.ts  POST Show Solution control
src/app/api/runs/[id]/code/route.ts      POST sandboxed code submission (stretch)
src/app/api/health/route.ts       health probe
src/lib/conceptCard.ts            the supplied card + deterministic reference tracer
src/lib/guardrails.ts             input classification + misconception detection
src/lib/evaluation.ts             trace parsing, 5 checkpoints, verdict
src/lib/tutor.ts                  flow state machine, summary builder, prompt contract
src/lib/phrases.ts                grounded phrase library
src/lib/ai/provider.ts            provider client (server-only)
src/lib/sandbox.ts                vm-isolated code runner
src/lib/runService.ts             orchestration + persistence
src/components/                   ConceptPanel, TutorWorkspace, TraceBoard, Assessment
scripts/flow-check.ts             scripted-scenario harness
```

## 7. Security and privacy

- **API keys stay server-side.** They are read from `process.env` inside route handlers and
  `src/lib/ai/provider.ts`; the browser only ever talks to `/api/runs/...`. No key is ever sent
  to the client, logged, or included in an API response.
- **Server-side proxy by design** — there is no client-side model call.
- **Input handling** — learner messages are length-capped at 4000 characters, run ids are
  UUID-validated, malformed bodies return 400, and every classification treats
  instruction-override text as a redirect rather than as instructions.
- **Privacy** — no accounts, no login, no names, emails, cookies or identifiers. Stored rows
  contain the scenario id, counters, the learner's message and the tutor's response only.
- **Code execution (stretch)** — the submitted function runs in a fresh V8 context with no
  `require`, `process`, `import`, `eval`, `Function`, `fetch`, `globalThis`, `__proto__` or
  `constructor` access, a 500 ms timeout per execution, and a 4000-character source cap. Risky
  tokens are rejected before execution. The core tutoring experience never depends on it.

## 8. Testing and reliability

`npx tsx scripts/flow-check.ts` runs the Concept Card's own scripted learner scenarios plus
extra assertions, with no database and no API key:

- fully correct first attempt → straight to summary, **Demonstrated Understanding**
- partial attempt → hint, hint, reveal, **Getting Started**
- linear-scan misconception → Hint 1 targeting the first middle index
- help request → Hint 1, never a clarification
- off-topic, empty and injection messages → clue-free redirects that consume a turn
- "show me the answer" → immediate reveal, **Getting Started**
- vague attempt → exactly one neutral, digit-free clarification, then Hint 1 only
- three equivalent phrasings of the same trace → all scored correct
- the card's absent-target case → correct `-1` reasoning
- every generated hint passes the leak guard and no hint repeats an answer
- all six card test cases traced correctly by the reference engine
- sandbox: correct implementation passes 6/6; `require` and infinite loops are blocked

Operational reliability: provider timeouts (12 s) and HTTP failures fall back to the phrase
library; database errors return typed JSON errors; a finished run rejects further turns with
409; `/api/health` verifies connectivity.

## 9. Accessibility and usability

Semantic landmarks and headings, labelled form controls, `role="log"` with `aria-live="polite"`
for the transcript, visible focus rings, full keyboard support (⌘/Ctrl + Enter to send),
whitespace-preserving text, tabular-numeric monospace for all indexes, 4.5:1+ contrast on the
dark palette, and `prefers-reduced-motion` support. The layout is a two-column workspace on
desktop and a single column on mobile, with the concept card becoming sticky on large screens.

## 10. Known limitations

- **Single concept.** By design, the tutor only knows the supplied Binary Search Concept Card;
  the five practice scenarios are the card's own test cases.
- **Natural-language parsing.** The trace parser is deliberately conservative. Very unusual
  phrasings can score as partial rather than correct, in which case the learner gets a hint —
  never a wrong confirmation. Tables and equivalent arithmetic are handled.
- **LLM phrasing is optional.** Quality of prose improves with a key; correctness of the flow
  does not depend on it.
- **`node:vm` is not a hard security boundary.** The code extension is isolated as far as the
  runtime allows (fresh context, no globals, timeouts, token blocklist) and is clearly marked
  as an optional stretch feature.
- **Free-tier rate limits.** If a provider rate-limits, that turn is phrased by the fallback
  engine and the UI says so.

## 11. Project description (150 words)

*Teach, Don't Tell* is a Socratic AI tutor for one fixed lesson — Binary Search, taught from the
supplied Concept Card. The learner writes an explanation; the app parses their own trace (mids,
boundary updates, final index, count), scores it against a reference trace computed for the exact
array and target, and identifies the precise missing checkpoint. Generative AI is used narrowly:
it phrases the tutor's message for an action the state machine has already chosen, under a strict
system contract, and its output is discarded if a leak guard detects the answer inside it. With
no provider configured the same decisions are phrased by a grounded phrase library, so the
prescribed flow — three turns, two progressive hints, one neutral clarification, worked solution
on the final turn, three understanding labels and one next step — is always enforced
deterministically. Every run resets cleanly, each tutor message is transparently tagged, and no
personal data is collected.
