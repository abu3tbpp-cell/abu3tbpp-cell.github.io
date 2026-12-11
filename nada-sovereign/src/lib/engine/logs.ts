import { sql } from "../db";

export async function logExecution(input: {
  ownerSub: string;
  taskId?: string;
  command?: string;
  level?: "info" | "warn" | "error";
  message: string;
  data?: Record<string, unknown>;
}) {
  await sql(
    `insert into execution_logs (owner_sub, task_id, command, level, message, data)
     values ($1, $2::uuid, $3, $4, $5, $6::jsonb)`,
    [
      input.ownerSub,
      input.taskId ?? null,
      input.command ?? null,
      input.level ?? "info",
      input.message,
      JSON.stringify(input.data ?? {}),
    ],
  );
}

export async function listExecutionLogs(ownerSub: string, limit = 100) {
  return sql<{
    id: string;
    task_id: string | null;
    command: string | null;
    level: string;
    message: string;
    data: Record<string, unknown>;
    created_at: string;
  }>(
    `select id::text, task_id::text, command, level, message, data, created_at
     from execution_logs where owner_sub = $1
     order by created_at desc limit $2`,
    [ownerSub, limit],
  );
}
