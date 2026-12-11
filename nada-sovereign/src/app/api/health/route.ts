import { sql } from "../../../lib/db";
import { OWNER } from "../../../lib/owner";
import { privateJson } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await sql(`select 1 as ok`);
    return privateJson({
      ok: true,
      system: OWNER.system,
      version: OWNER.version,
      db: "up",
    });
  } catch (error) {
    return privateJson(
      {
        ok: false,
        system: OWNER.system,
        version: OWNER.version,
        db: "down",
        error: error instanceof Error ? error.message : "db_error",
      },
      { status: 500 },
    );
  }
}
