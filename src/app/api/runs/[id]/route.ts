import { loadRun } from "@/lib/runService";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }
  try {
    const run = await loadRun(id);
    if (!run) return Response.json({ error: "Run not found." }, { status: 404 });
    return Response.json({ run });
  } catch (error) {
    console.error("[api/runs/:id] failed:", error);
    return Response.json({ error: "Could not load the run." }, { status: 500 });
  }
}
