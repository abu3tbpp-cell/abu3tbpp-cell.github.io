import { createBackup, listBackups, rollbackLatest } from "../../../lib/modules/backup";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const backups = await listBackups(identity.sub);
  return privateJson({ backups });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "create" | "rollback";
    label?: string;
  };

  if (body.action === "rollback") {
    const result = await rollbackLatest(identity.sub, identity.sub);
    return privateJson(result);
  }

  const backup = await createBackup(identity.sub, body.label || `backup-${Date.now()}`);
  return privateJson(backup, { status: 201 });
}
