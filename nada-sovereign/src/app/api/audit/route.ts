import { listAudit } from "../../../lib/security/audit";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const logs = await listAudit(identity.sub, 100);
  return privateJson({ logs });
}
