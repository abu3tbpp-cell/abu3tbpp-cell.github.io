import { getIdentity } from "../cursor/identity.js";

export function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...headers,
    },
  });
}

export async function requireViewer(request) {
  const identity = await getIdentity(request);
  if (!identity.verified) {
    return { error: json({ error: "unauthorized", reason: identity.reason }, 401) };
  }
  if (identity.kind === "key") {
    return { error: json({ error: "person_required" }, 403) };
  }
  return { identity };
}
