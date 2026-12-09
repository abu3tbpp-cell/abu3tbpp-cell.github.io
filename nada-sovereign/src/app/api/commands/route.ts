import { z } from "zod";
import { ensureBootstrap } from "../../../lib/bootstrap";
import { runMasterCommand } from "../../../lib/engine/commands";
import { listExecutionLogs } from "../../../lib/engine/logs";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

const schema = z.object({
  command: z.string().min(1).max(500),
});

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const logs = await listExecutionLogs(identity.sub, 80);
  return privateJson({ logs });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return privateJson({ error: "validation_failed" }, { status: 400 });
  }

  const result = await runMasterCommand({
    ownerSub: identity.sub,
    actorSub: identity.sub,
    raw: parsed.data.command,
  });
  return privateJson(result);
}
