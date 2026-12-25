import { getJob } from "../../../../lib/cleaner.js";
import { json, requireViewer } from "../../../../lib/http.js";

export const dynamic = "force-dynamic";

export async function GET(request, context) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const { id } = await context.params;
  const job = await getJob(id, identity.sub);
  if (!job) return json({ error: "not_found" }, 404);
  return json({ job });
}
