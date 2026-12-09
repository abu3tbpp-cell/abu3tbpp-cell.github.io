import { listIntegrations, scanIntegrations } from "../../../lib/integrations/registry";
import {
  CACHED_X_PUBLIC,
  fetchGithubRepoSummary,
  fetchWebsiteStatus,
  fetchXProfile,
} from "../../../lib/integrations/clients";
import { ensureBootstrap } from "../../../lib/bootstrap";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);
  const integrations = await listIntegrations(identity.sub);

  const [website, github, xLive] = await Promise.all([
    fetchWebsiteStatus(),
    fetchGithubRepoSummary(),
    fetchXProfile(),
  ]);

  return privateJson({
    integrations,
    live: {
      website,
      github,
      x: xLive.ok
        ? xLive
        : {
            ok: false,
            source: "cached_public",
            reason: xLive.reason,
            requirements: xLive.requirements,
            cachedPublic: CACHED_X_PUBLIC,
          },
    },
  });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const result = await scanIntegrations(identity.sub);
  return privateJson(result);
}
