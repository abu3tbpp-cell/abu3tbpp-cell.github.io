import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ensureBootstrap } from "../../../lib/bootstrap";
import { MODULES, getModule } from "../../../lib/modules/catalog";
import { sql } from "../../../lib/db";
import { privateJson, requireViewer } from "../../../lib/security/auth";
import { writeAudit } from "../../../lib/security/audit";
import { TRACKING_REFS } from "../../../lib/owner";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);

  const moduleId = new URL(request.url).searchParams.get("id");
  const runtime = await sql<{ module_id: string; enabled: boolean; status: string; requirements: unknown }>(
    `select module_id, enabled, status, requirements from modules_runtime`,
  );

  if (moduleId) {
    const def = getModule(moduleId);
    if (!def) return privateJson({ error: "unknown_module" }, { status: 404 });

    const data: Record<string, unknown> = {
      module: def,
      runtime: runtime.find((r) => r.module_id === moduleId) ?? null,
    };

    if (moduleId === "gov-requests") {
      data.cases = await sql(
        `select id::text, agency, reference_code, title, status, private, notes, updated_at
         from government_cases where owner_sub = $1 order by updated_at desc`,
        [identity.sub],
      );
      data.refs = { riyadhEmirate: TRACKING_REFS.riyadhEmirate };
    }
    if (moduleId === "spl") {
      data.addresses = await sql(
        `select id::text, reference_code, label, status, private, notes, updated_at
         from spl_addresses where owner_sub = $1 order by updated_at desc`,
        [identity.sub],
      );
    }
    if (moduleId === "heritage" || moduleId === "salihiya") {
      data.entries = await sql(
        `select id::text, category, title, body, location, source_url, private, created_at
         from heritage_entries where owner_sub = $1 order by created_at desc`,
        [identity.sub],
      );
    }
    if (moduleId === "files") {
      data.documents = await sql(
        `select id::text, title, category, private, created_at
         from documents where owner_sub = $1 order by created_at desc`,
        [identity.sub],
      );
    }
    if (moduleId === "reports") {
      data.reports = await sql(
        `select id::text, title, report_type, content, created_at
         from reports where owner_sub = $1 order by created_at desc limit 20`,
        [identity.sub],
      );
    }
    if (moduleId === "backup") {
      data.backups = await sql(
        `select id::text, label, status, created_at from backups where owner_sub = $1 order by created_at desc`,
        [identity.sub],
      );
    }

    return privateJson(data);
  }

  return privateJson({
    modules: MODULES.map((m) => ({
      ...m,
      runtime: runtime.find((r) => r.module_id === m.id) ?? {
        status: m.defaultStatus,
        enabled: m.defaultStatus !== "disabled",
        requirements: m.requirements,
      },
    })),
  });
}

const writeSchema = z.object({
  moduleId: z.string(),
  action: z.enum(["add_document", "add_heritage", "update_gov_note", "update_spl_note"]),
  title: z.string().max(200).optional(),
  body: z.string().max(5000).optional(),
  category: z.string().max(100).optional(),
  referenceCode: z.string().max(64).optional(),
  notes: z.string().max(2000).optional(),
});

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const parsed = writeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return privateJson({ error: "validation_failed" }, { status: 400 });
  }

  const { action, moduleId } = parsed.data;

  if (action === "add_document") {
    const id = randomUUID();
    await sql(
      `insert into documents (id, owner_sub, title, category, private)
       values ($1::uuid, $2, $3, $4, true)`,
      [id, identity.sub, parsed.data.title ?? "مستند", parsed.data.category ?? "general"],
    );
    await writeAudit({
      ownerSub: identity.sub,
      actorSub: identity.sub,
      action: "files.add",
      moduleId,
      details: { id },
    });
    return privateJson({ id });
  }

  if (action === "add_heritage") {
    const id = randomUUID();
    await sql(
      `insert into heritage_entries (id, owner_sub, category, title, body, private)
       values ($1::uuid, $2, $3, $4, $5, true)`,
      [
        id,
        identity.sub,
        parsed.data.category ?? "family",
        parsed.data.title ?? "مدخل",
        parsed.data.body ?? "",
      ],
    );
    return privateJson({ id });
  }

  if (action === "update_gov_note" && parsed.data.referenceCode) {
    await sql(
      `update government_cases set notes = $3, updated_at = now()
       where owner_sub = $1 and reference_code = $2`,
      [identity.sub, parsed.data.referenceCode, parsed.data.notes ?? ""],
    );
    return privateJson({ ok: true });
  }

  if (action === "update_spl_note" && parsed.data.referenceCode) {
    await sql(
      `update spl_addresses set notes = $3, updated_at = now()
       where owner_sub = $1 and reference_code = $2`,
      [identity.sub, parsed.data.referenceCode, parsed.data.notes ?? ""],
    );
    return privateJson({ ok: true });
  }

  return privateJson({ error: "unsupported_action" }, { status: 400 });
}
