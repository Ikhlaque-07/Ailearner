import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { codeSubmissions } from "@/db/schema";
import { runBinarySearchSubmission } from "@/lib/sandbox";
import { loadRun } from "@/lib/runService";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CODE_LENGTH = 4000;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }

  let body: { code?: unknown };
  try {
    body = (await request.json()) as { code?: unknown };
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code : "";
  if (code.length > MAX_CODE_LENGTH) {
    return Response.json({ error: "Submission exceeds 4000 characters." }, { status: 413 });
  }

  try {
    const run = await loadRun(id);
    if (!run) return Response.json({ error: "Run not found." }, { status: 404 });

    const result = runBinarySearchSubmission(code);

    await db.insert(codeSubmissions).values({
      runId: id,
      code: code.slice(0, MAX_CODE_LENGTH),
      passedCount: result.passed,
      totalCount: result.total,
      detail: result.results,
      error: result.error,
    });

    const [latest] = await db
      .select()
      .from(codeSubmissions)
      .where(and(eq(codeSubmissions.runId, id)))
      .orderBy(desc(codeSubmissions.id))
      .limit(1);

    return Response.json({
      ok: result.ok,
      passed: result.passed,
      total: result.total,
      results: result.results,
      logs: result.logs,
      error: result.error,
      submissionId: latest?.id ?? null,
    });
  } catch (error) {
    console.error("[api/runs/:id/code] failed:", error);
    return Response.json({ error: "Could not run the submission." }, { status: 500 });
  }
}
