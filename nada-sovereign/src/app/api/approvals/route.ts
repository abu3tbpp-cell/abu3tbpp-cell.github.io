import { z } from "zod";
import { decideApproval, listApprovals } from "../../../lib/engine/approvals";
import { ensureBootstrap } from "../../../lib/bootstrap";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

const decideSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(1000).optional(),
});

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);
  const status = new URL(request.url).searchParams.get("status") ?? undefined;
  const approvals = await listApprovals(identity.sub, status ?? undefined);
  return privateJson({ approvals });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const parsed = decideSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return privateJson({ error: "validation_failed" }, { status: 400 });
  }
  const result = await decideApproval({
    ownerSub: identity.sub,
    actorSub: identity.sub,
    ...parsed.data,
  });
  return privateJson(result, { status: result.ok ? 200 : 400 });
}
