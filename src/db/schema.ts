import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * One tutoring run = one learner journey through the prescribed flow
 * (max 3 learner turns, max 2 hints, max 1 neutral clarification).
 * Nothing here stores personal data: no names, emails, or identifiers.
 */
export const runs = pgTable("runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  scenarioId: text("scenario_id").notNull().default("practice-problem"),
  phase: text("phase").notNull().default("awaiting_first_attempt"),
  turnCount: integer("turn_count").notNull().default(0),
  hintCount: integer("hint_count").notNull().default(0),
  clarificationUsed: boolean("clarification_used").notNull().default(false),
  lastVerdict: text("last_verdict"),
  understandingLabel: text("understanding_label"),
  labelReason: text("label_reason"),
  nextStep: text("next_step"),
  endedBy: text("ended_by"),
  aiProvider: text("ai_provider"),
  aiModel: text("ai_model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const turns = pgTable(
  "turns",
  {
    id: serial("id").primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    turnNumber: integer("turn_number").notNull(),
    learnerMessage: text("learner_message").notNull(),
    classification: text("classification").notNull(),
    verdict: text("verdict"),
    action: text("action").notNull(),
    hintNumber: integer("hint_number"),
    tutorMessage: text("tutor_message").notNull(),
    checkpoints: jsonb("checkpoints"),
    learnerTrace: jsonb("learner_trace"),
    aiUsed: boolean("ai_used").notNull().default(false),
    aiFallbackReason: text("ai_fallback_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("turns_run_id_idx").on(table.runId)],
);

/** Stretch feature: sandboxed Binary Search code submissions (no personal data). */
export const codeSubmissions = pgTable("code_submissions", {
  id: serial("id").primaryKey(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  passedCount: integer("passed_count").notNull().default(0),
  totalCount: integer("total_count").notNull().default(0),
  detail: jsonb("detail"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type RunRow = typeof runs.$inferSelect;
export type TurnRow = typeof turns.$inferSelect;
export type CodeSubmissionRow = typeof codeSubmissions.$inferSelect;
