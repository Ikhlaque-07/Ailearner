import { processTurn } from "@/lib/runService";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_LENGTH = 4000;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }

  let body: { message?: unknown };
  try {
    body = (await request.json()) as { message?: unknown };
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message : "";
  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: "Message is too long (4000 character limit)." }, { status: 413 });
  }

  try {
    const run = await processTurn({ runId: id, message });
    return Response.json({ run, runCompleted: run.phase === "complete" });
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Unknown error";
    if (messageText === "Run not found") {
      return Response.json({ error: "Run not found." }, { status: 404 });
    }
    if (messageText === "Run already complete") {
      return Response.json({ error: "This run has finished. Start a new run to continue." }, { status: 409 });
    }
    console.error("[api/runs/:id/turns] failed:", error);
    return Response.json({ error: "The tutor could not process that turn." }, { status: 500 });
  }
}
