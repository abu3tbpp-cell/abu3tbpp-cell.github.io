import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { OWNER, TRACKING_REFS } from "./owner";
import { scanIntegrations } from "./integrations/registry";
import { setExecutionMode } from "./engine/mode";
import { writeAudit } from "./security/audit";

export async function ensureBootstrap(ownerSub: string) {
  const flag = await sql<{ value: { ready?: boolean } }>(
    `select value from system_state where key = $1`,
    [`bootstrap:${ownerSub}`],
  );
  if (flag[0]?.value?.ready) {
    return { bootstrapped: false };
  }

  await setExecutionMode(ownerSub, "AUTONOMOUS");
  await scanIntegrations(ownerSub);

  await sql(
    `insert into government_cases (id, owner_sub, agency, reference_code, title, status, private, notes)
     values ($1::uuid, $2, $3, $4, $5, 'tracked', true, $6)
     on conflict (owner_sub, agency, reference_code) do nothing`,
    [
      randomUUID(),
      ownerSub,
      "Riyadh Emirate",
      TRACKING_REFS.riyadhEmirate,
      "طلب إمارة الرياض",
      "مرجع تتبع خاص — لا تُعرض التفاصيل الحساسة علناً.",
    ],
  );

  for (const code of TRACKING_REFS.spl) {
    await sql(
      `insert into spl_addresses (id, owner_sub, reference_code, label, status, private, notes)
       values ($1::uuid, $2, $3, $4, 'tracked', true, $5)
       on conflict (owner_sub, reference_code) do nothing`,
      [
        randomUUID(),
        ownerSub,
        code,
        `SPL ${code}`,
        "تتبع عنوان وطني خاص.",
      ],
    );
  }

  const heritageExisting = await sql(
    `select id from heritage_entries where owner_sub = $1 limit 1`,
    [ownerSub],
  );
  if (!heritageExisting[0]) {
    await sql(
      `insert into heritage_entries (id, owner_sub, category, title, body, location, private)
       values ($1::uuid, $2, 'family', $3, $4, $5, true)`,
      [
        randomUUID(),
        ownerSub,
        "أرشيف بن بلعوس",
        `سجل تأسيسي لنظام ${OWNER.system} لصاحب الهوية ${OWNER.fullNameAr}.`,
        "Al-Salihiya / Riyadh context",
      ],
    );
  }

  await sql(
    `insert into system_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [
      `bootstrap:${ownerSub}`,
      JSON.stringify({
        ready: true,
        system: OWNER.system,
        version: OWNER.version,
        at: new Date().toISOString(),
      }),
    ],
  );

  await writeAudit({
    ownerSub,
    actorSub: ownerSub,
    action: "system.bootstrap",
    details: { version: OWNER.version },
  });

  return { bootstrapped: true };
}
