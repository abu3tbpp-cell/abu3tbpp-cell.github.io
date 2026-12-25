import { json } from "../../../lib/http.js";
import {
  checkPassword,
  passwordGateEnabled,
  sessionCookieValue,
  sessionSetCookieHeader,
} from "../../../lib/password-auth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!passwordGateEnabled()) {
    return json({ error: "password_gate_disabled" }, 400);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!checkPassword(body.password || "")) {
    return json({ error: "invalid_password" }, 401);
  }

  const token = sessionCookieValue();
  return json(
    { ok: true },
    200,
    { "Set-Cookie": sessionSetCookieHeader(token) },
  );
}
