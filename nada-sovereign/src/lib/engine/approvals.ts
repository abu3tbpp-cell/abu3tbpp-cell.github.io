import { sql } from "../db";
import { writeAudit } from "../security/audit";
import { executeTask } from "./tasks";
import { logExecution } from "./logs";

export async function listApprovals(ownerSub: string, status?: string) {
  if (status) {
    return sql(
      `select id::text, task_id::text, action_type, title, summary, status, risk_level,
              requested_by, decided_by, decision_note, created_at, decided_at
       from approvals where owner_sub = $1 and status = $2
       order by created_at desc`,
      [ownerSub, status],
    );
  }
  return sql(
    `select id::text, task_id::text, action_type, title, summary, status, risk_level,
            requested_by, decided_by, decision_note, created_at, decided_at
     from approvals where owner_sub = $1
     order by case status when 'pending' then 0 else 1 end, created_at desc`,
    [ownerSub],
  );
}

export async function decideApproval(input: {
  ownerSub: string;
  actorSub: string;
  approvalId: string;
  decision: "approved" | "rejected";
  note?: string;
}) {
  const rows = await sql<{ id: string; task_id: string; status: string }>(
    `select id::text, task_id::text, status from approvals
     where id = $1::uuid and owner_sub = $2`,
    [input.approvalId, input.ownerSub],
  );
  const approval = rows[0];
  if (!approval) return { ok: false as const, error: "not_found" };
  if (approval.status !== "pending") return { ok: false as const, error: "already_decided" };

  await sql(
    `update approvals
     set status = $2, decided_by = $3, decision_note = $4, decided_at = now()
     where id = $1::uuid`,
    [input.approvalId, input.decision, input.actorSub, input.note ?? ""],
  );

  if (approval.task_id) {
    await sql(
      `update tasks
       set approval_status = $2,
           status = case when $2 = 'approved' then 'queued' else 'cancelled' end,
           updated_at = now()
       where id = $1::uuid`,
      [approval.task_id, input.decision],
    );
  }

  await writeAudit({
    ownerSub: input.ownerSub,
    actorSub: input.actorSub,
    action: `approval.${input.decision}`,
    moduleId: "approvals",
    details: { approvalId: input.approvalId, taskId: approval.task_id, note: input.note ?? "" },
  });

  await logExecution({
    ownerSub: input.ownerSub,
    taskId: approval.task_id,
    level: "info",
    message: `قرار موافقة: ${input.decision}`,
  });

  if (input.decision === "approved" && approval.task_id) {
    await executeTask(approval.task_id, input.ownerSub, input.actorSub);
  }

  return { ok: true as const };
}
