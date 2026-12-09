import { randomUUID } from "node:crypto";
import { sql } from "../db";
import { writeAudit } from "../security/audit";
import { listTasks } from "../engine/tasks";
import { listIntegrations } from "../integrations/registry";

export async function createBackup(ownerSub: string, label: string) {
  const [tasks, integrations, gov, spl] = await Promise.all([
    listTasks(ownerSub),
    listIntegrations(ownerSub),
    sql(`select id::text, agency, reference_code, title, status from government_cases where owner_sub = $1`, [
      ownerSub,
    ]),
    sql(`select id::text, reference_code, label, status from spl_addresses where owner_sub = $1`, [
      ownerSub,
    ]),
  ]);

  const snapshot = {
    createdAt: new Date().toISOString(),
    taskCount: tasks.length,
    integrationCount: integrations.length,
    governmentCaseCount: gov.length,
    splCount: spl.length,
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
    })),
    integrations: integrations.map((i) => ({
      id: (i as { id: string }).id,
      status: (i as { status: string }).status,
    })),
  };

  const id = randomUUID();
  await sql(
    `insert into backups (id, owner_sub, label, status, snapshot)
     values ($1::uuid, $2, $3, 'completed', $4::jsonb)`,
    [id, ownerSub, label, JSON.stringify(snapshot)],
  );

  await writeAudit({
    ownerSub,
    actorSub: ownerSub,
    action: "backup.create",
    moduleId: "backup",
    evidence: { backupId: id, label },
  });

  return { id, label, snapshot };
}

export async function listBackups(ownerSub: string) {
  return sql<{ id: string; label: string; status: string; created_at: string }>(
    `select id::text, label, status, created_at from backups where owner_sub = $1 order by created_at desc`,
    [ownerSub],
  );
}

export async function rollbackLatest(ownerSub: string, actorSub: string) {
  const latest = await sql<{ id: string; label: string; snapshot: Record<string, unknown> }>(
    `select id::text, label, snapshot from backups where owner_sub = $1 order by created_at desc limit 1`,
    [ownerSub],
  );
  if (!latest[0]) {
    return { ok: false as const, message: "لا توجد لقطة لاسترجاعها." };
  }

  await writeAudit({
    ownerSub,
    actorSub,
    action: "backup.rollback_plan",
    moduleId: "backup",
    severity: "warn",
    details: {
      backupId: latest[0].id,
      label: latest[0].label,
      policy: "logical_restore_only_no_production_overwrite",
    },
    evidence: { snapshotMeta: { taskCount: latest[0].snapshot.taskCount } },
  });

  return {
    ok: true as const,
    message:
      "تم تسجيل خطة التراجع من آخر لقطة. لا يتم الكتابة على bl3os.com تلقائياً. الاستعادة المنطقية متاحة للمراجعة.",
    data: { backupId: latest[0].id, label: latest[0].label },
  };
}
