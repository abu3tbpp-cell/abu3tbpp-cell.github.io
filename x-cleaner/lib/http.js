import { getIdentity } from "../cursor/identity.js";
import {
  passwordGateEnabled,
  readSessionCookie,
  selfHostIdentity,
} from "./password-auth.js";

export function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...headers,
    },
  });
}

/**
 * Prefer Cursor identity on Cursor Apps hosting.
 * Otherwise accept a private ADMIN_PASSWORD session (self-host / tunnel).
 */
export async function requireViewer(request) {
  const identity = await getIdentity(request);
  if (identity.verified) {
    if (identity.kind === "key") {
      return { error: json({ error: "person_required" }, 403) };
    }
    return { identity };
  }

  if (passwordGateEnabled()) {
    const session = readSessionCookie(request);
    if (session) {
      return { identity: selfHostIdentity(session) };
    }
    return { error: json({ error: "login_required" }, 401) };
  }

  return { error: json({ error: "unauthorized", reason: identity.reason }, 401) };
}
