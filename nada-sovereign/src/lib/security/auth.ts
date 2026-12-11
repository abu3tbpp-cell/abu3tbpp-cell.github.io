import { getIdentity, requireIdentity } from "../../../cursor/identity";

export type VerifiedIdentity = Extract<
  Awaited<ReturnType<typeof getIdentity>>,
  { verified: true }
>;

export async function requireViewer(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind === "key") {
    return Response.json(
      { error: "api_keys_not_permitted", message: "مفاتيح API غير مسموحة لهذا المسار حالياً." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }
  return identity;
}

export function privateJson(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "private, no-store");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { ...init, headers });
}
