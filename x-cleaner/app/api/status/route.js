import { authCapability, hasXCredentials } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { getSession } from "../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const session = await getSession(identity.sub);
  const capability = authCapability();

  return json({
    viewer: {
      name: identity.name || "",
      email: identity.email || "",
      simulated: Boolean(identity.simulated),
    },
    xConnected: Boolean(session),
    xUser: session
      ? {
          id: session.x_user_id,
          username: session.x_username,
          name: session.x_name,
        }
      : null,
    credentialsConfigured: hasXCredentials(),
    capability,
    preservation: {
      account: "محفوظ",
      followers: "محفوظ",
      username: "محفوظ",
      premiumPlus: "محفوظ",
      verificationBadge: "محفوظ",
      profilePicture: "محفوظ",
      header: "محفوظ",
      bio: "محفوظ",
      deactivation: "لن يتم تعطيل الحساب — التطبيق لا يستدعي أي واجهة لإلغاء التفعيل",
    },
  });
}
