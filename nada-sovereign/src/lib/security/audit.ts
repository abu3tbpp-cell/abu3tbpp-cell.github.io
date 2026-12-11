import { sql } from "../db";

export async function writeAudit(input: {
  ownerSub: string;
  actorSub: string;
  action: string;
  moduleId?: string;
  severity?: "info" | "warn" | "error" | "critical";
  details?: Record<string, unknown>;
  evidence?: Record<string, unknown>;
}) {
  await sql(
    `insert into audit_logs (owner_sub, actor_sub, action, module_id, severity, details, evidence)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
    [
      input.ownerSub,
      input.actorSub,
      input.action,
      input.moduleId ?? null,
      input.severity ?? "info",
      JSON.stringify(input.details ?? {}),
      JSON.stringify(input.evidence ?? {}),
    ],
  );
}

export async function listAudit(ownerSub: string, limit = 50) {
  return sql<{
    id: string;
    action: string;
    module_id: string | null;
    severity: string;
    details: Record<string, unknown>;
    evidence: Record<string, unknown>;
    created_at: string;
  }>(
    `select id::text, action, module_id, severity, details, evidence, created_at
     from audit_logs where owner_sub = $1
     order by created_at desc limit $2`,
    [ownerSub, limit],
  );
}
