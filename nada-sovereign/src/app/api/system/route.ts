import { ensureBootstrap } from "../../../lib/bootstrap";
import { getExecutionMode, setExecutionMode } from "../../../lib/engine/mode";
import { OWNER, type ExecutionMode } from "../../../lib/owner";
import { privateJson, requireViewer } from "../../../lib/security/auth";
import { writeAudit } from "../../../lib/security/audit";
import { secretsInventory } from "../../../lib/security/secret-presence";
import { MODULES } from "../../../lib/modules/catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;

  await ensureBootstrap(identity.sub);
  const mode = await getExecutionMode(identity.sub);

  return privateJson({
    system: OWNER.system,
    version: OWNER.version,
    owner: {
      nameAr: OWNER.fullNameAr,
      brand: OWNER.brand,
      website: OWNER.website,
    },
    viewer: {
      name: identity.name,
      email: identity.email,
      simulated: identity.simulated,
      stage: identity.stage,
    },
    mode,
    modules: MODULES.length,
    secretsPresent: secretsInventory(),
  });
}

export async function PATCH(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;

  const body = (await request.json().catch(() => ({}))) as { mode?: ExecutionMode };
  const allowed: ExecutionMode[] = ["READ_ONLY", "ADVANCED", "AUTONOMOUS", "OMEGA_MAXIMUM"];
  if (!body.mode || !allowed.includes(body.mode)) {
    return privateJson({ error: "invalid_mode" }, { status: 400 });
  }

  const mode = await setExecutionMode(identity.sub, body.mode);
  await writeAudit({
    ownerSub: identity.sub,
    actorSub: identity.sub,
    action: "system.mode_change",
    details: { mode },
  });
  return privateJson({ mode });
}
