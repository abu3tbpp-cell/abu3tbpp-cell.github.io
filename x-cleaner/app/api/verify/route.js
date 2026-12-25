import { hasXCredentials, isPaidApiEnabled } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { verifyRemaining } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const confirmPaidReads = body.confirmPaidReads === true;

  try {
    const creds = await hasXCredentials();
    const paidOn = await isPaidApiEnabled();
    const wantLive = creds && paidOn && confirmPaidReads;
    if (creds && paidOn && !confirmPaidReads) {
      const report = await verifyRemaining(null);
      return json({
        ...report,
        paidReadsSkipped: true,
        demoDisabled: true,
        note: "Live verify requires confirmPaidReads=true. Demo data is disabled.",
      });
    }

    const session = wantLive
      ? await getValidAccessToken(identity.sub)
      : null;
    const report = await verifyRemaining(session?.access_token || null, {
      maxPostPages: 40,
      maxLikePages: 40,
      maxArchivePages: 5,
    });
    return json(report);
  } catch {
    return json({ error: "verify_failed" }, 500);
  }
}
