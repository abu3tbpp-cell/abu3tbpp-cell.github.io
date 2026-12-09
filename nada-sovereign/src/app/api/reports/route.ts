import { buildExecutiveReport } from "../../../lib/modules/reports";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const report = await buildExecutiveReport(identity.sub);
  return privateJson(report, { status: 201 });
}
