import { processTurn } from "@/lib/runService";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The application's Show Solution control. It behaves exactly like a plain
 * "show me the answer" request: consumes the current learner turn and ends the
 * run, with the label "Getting Started".
 */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }

  try {
    const run = await processTurn({ runId: id, message: "Show me the solution please.", viaControl: true });
    return Response.json({ run, runCompleted: run.phase === "complete" });
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Unknown error";
    if (messageText === "Run not found") {
      return Response.json({ error: "Run not found." }, { status: 404 });
    }
    if (messageText === "Run already complete") {
      return Response.json({ error: "This run has already finished." }, { status: 409 });
    }
    console.error("[api/runs/:id/solution] failed:", error);
    return Response.json({ error: "Could not reveal the solution." }, { status: 500 });
  }
}
