import { startNewRun } from "@/lib/runService";
import { SCENARIOS } from "@/lib/conceptCard";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { scenarioId?: string };
    const requested = typeof body.scenarioId === "string" ? body.scenarioId : undefined;
    const scenario = SCENARIOS.find((s) => s.id === requested);
    const run = await startNewRun(scenario?.id ?? SCENARIOS[0].id);
    return Response.json({ run }, { status: 201 });
  } catch (error) {
    console.error("[api/runs] failed:", error);
    return Response.json({ error: "Could not start a new run." }, { status: 500 });
  }
}
