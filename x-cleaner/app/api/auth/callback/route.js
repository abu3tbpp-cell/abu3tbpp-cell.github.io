import { exchangeCode } from "../../../../lib/oauth.js";
import { resolveBaseUrl } from "../../../../lib/config.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const base = resolveBaseUrl(request);

  if (oauthError) {
    return Response.redirect(
      `${base}/?auth=error&reason=${encodeURIComponent(oauthError)}`,
      302,
    );
  }

  if (!code || !state) {
    return Response.redirect(`${base}/?auth=error&reason=missing_code`, 302);
  }

  try {
    await exchangeCode(request, { code, state });
    return Response.redirect(`${base}/?auth=ok`, 302);
  } catch (err) {
    return Response.redirect(
      `${base}/?auth=error&reason=${encodeURIComponent(err.message || "exchange_failed")}`,
      302,
    );
  }
}
