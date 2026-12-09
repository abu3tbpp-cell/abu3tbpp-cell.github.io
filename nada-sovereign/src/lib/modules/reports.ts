import { randomUUID } from "node:crypto";
import { sql } from "../db";
import { listTasks } from "../engine/tasks";
import { listIntegrations } from "../integrations/registry";
import { getExecutionMode } from "../engine/mode";
import { MODULES } from "./catalog";

export async function buildExecutiveReport(ownerSub: string) {
  const [tasks, integrations, approvals, audits, mode] = await Promise.all([
    listTasks(ownerSub),
    listIntegrations(ownerSub),
    sql<{ status: string; count: string }>(
      `select status, count(*)::text as count from approvals where owner_sub = $1 group by status`,
      [ownerSub],
    ),
    sql<{ count: string }>(`select count(*)::text as count from audit_logs where owner_sub = $1`, [
      ownerSub,
    ]),
    getExecutionMode(ownerSub),
  ]);

  const content = {
    generatedAt: new Date().toISOString(),
    mode,
    modules: MODULES.length,
    tasks: {
      total: tasks.length,
      byStatus: tasks.reduce<Record<string, number>>((acc, t) => {
        acc[t.status] = (acc[t.status] ?? 0) + 1;
        return acc;
      }, {}),
    },
    integrations: {
      total: integrations.length,
      ready: integrations.filter((i) => (i as { status: string }).status === "ready").length,
      disabled: integrations.filter((i) => (i as { status: string }).status === "disabled").length,
      partial: integrations.filter((i) => (i as { status: string }).status === "partial").length,
    },
    approvals,
    auditEvents: Number(audits[0]?.count ?? 0),
    policy: {
      noProductionOverwrite: true,
      privateByDefault: true,
      evidenceBasedCompletion: true,
    },
  };

  const id = randomUUID();
  await sql(
    `insert into reports (id, owner_sub, title, report_type, content)
     values ($1::uuid, $2, $3, 'executive', $4::jsonb)`,
    [id, ownerSub, "تقرير تنفيذي NADA", JSON.stringify(content)],
  );

  return { id, content };
}
