import {
  hasXCredentials,
  isLiveDeleteEnabled,
  isPaidApiEnabled,
} from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { getSession } from "../../../../lib/oauth.js";
import { buildRetrievalPlan } from "../../../../lib/retrieval-plan.js";

export const dynamic = "force-dynamic";

/**
 * Zero-cost capability report: pagination plan, timeline cap coverage, cost.
 * Does not call api.x.com.
 */
export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const session = await getSession(identity.sub);
  const plan = buildRetrievalPlan({
    xConnected: Boolean(session),
    paidApiEnabled: await isPaidApiEnabled(),
    liveDeletesEnabled: await isLiveDeleteEnabled(),
  });

  return json({
    ...plan,
    credentialsConfigured: await hasXCredentials(),
    xUser: session
      ? { id: session.x_user_id, username: session.x_username }
      : null,
  });
}
