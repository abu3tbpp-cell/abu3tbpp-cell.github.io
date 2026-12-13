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
 * Prefer real Cursor identity on Cursor Apps hosting (not the local simulated viewer).
 * When ADMIN_PASSWORD is set (self-host / tunnel), require that private session instead.
 */
export async function requireViewer(request) {
  const identity = await getIdentity(request);
  const realCursorPerson =
    identity.verified && identity.kind !== "key" && !identity.simulated;

  if (passwordGateEnabled()) {
    const session = readSessionCookie(request);
    if (session) {
      return { identity: selfHostIdentity(session) };
    }
    // Do not fall through to simulated Cursor identity while the password gate is on.
    if (realCursorPerson) {
      return { identity };
    }
    return { error: json({ error: "login_required" }, 401) };
  }

  if (identity.verified) {
    if (identity.kind === "key") {
      return { error: json({ error: "person_required" }, 403) };
    }
    return { identity };
  }

  return { error: json({ error: "unauthorized", reason: identity.reason }, 401) };
}
