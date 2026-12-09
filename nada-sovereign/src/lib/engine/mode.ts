import { DEFAULT_EXECUTION_MODE, type ExecutionMode } from "../owner";
import { sql } from "../db";

export async function getExecutionMode(ownerSub: string): Promise<ExecutionMode> {
  const rows = await sql<{ value: { mode?: ExecutionMode } }>(
    `select value from system_state where key = $1`,
    [`mode:${ownerSub}`],
  );
  return rows[0]?.value?.mode ?? DEFAULT_EXECUTION_MODE;
}

export async function setExecutionMode(ownerSub: string, mode: ExecutionMode) {
  await sql(
    `insert into system_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [`mode:${ownerSub}`, JSON.stringify({ mode })],
  );
  return mode;
}
