import { json, requireViewer } from "../../../../lib/http.js";
import { clearSession } from "../../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;
  await clearSession(identity.sub);
  return json({ ok: true });
}
