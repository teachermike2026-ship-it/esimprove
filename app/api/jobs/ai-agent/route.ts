import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { internalJobSecret } from "@/lib/config";
import { safeEqual } from "@/lib/crypto";
import { claimAgentRequest, completeAgentJob, outcomeSchema } from "@/lib/ai-agent/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("claim"), jobId: z.string().max(80) }),
  z.object({ action: z.literal("complete"), jobId: z.string().max(80), outcome: outcomeSchema }),
]);

/** Only for netlify/functions/ai-agent-worker.ts: take a job, then hand in the answer. */
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-internal-job-secret");
  if (!secret || !safeEqual(secret, internalJobSecret())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const db = await getDb();
    if (body.data.action === "claim") {
      return NextResponse.json({ request: await claimAgentRequest(db, body.data.jobId) });
    }
    return NextResponse.json({ saved: await completeAgentJob(db, body.data.jobId, body.data.outcome) });
  } catch (error) {
    console.error("AI agent job request failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json({ error: "Job request failed" }, { status: 500 });
  }
}
