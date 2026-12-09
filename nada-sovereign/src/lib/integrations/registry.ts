import { sql } from "../db";
import { MODULES } from "../modules/catalog";
import { configuredSecrets, missingSecrets, secretsInventory } from "../security/secret-presence";

const BASE_INTEGRATIONS = [
  {
    id: "x",
    name: "X / Twitter",
    category: "social",
    required_secrets: ["X_BEARER_TOKEN"],
    capabilities: ["read_profile", "read_posts"],
    notes: "القراءة فقط عند توفر الرمز. النشر يتطلب موافقة صريحة.",
  },
  {
    id: "github",
    name: "GitHub",
    category: "dev",
    required_secrets: ["GITHUB_TOKEN"],
    capabilities: ["read_repo", "list_commits"],
    notes: "لا حذف لملفات الإنتاج. الكتابة خلف موافقة.",
  },
  {
    id: "youtube",
    name: "YouTube",
    category: "media",
    required_secrets: ["YOUTUBE_API_KEY"],
    capabilities: ["channel_stats"],
    notes: "تحليلات القناة عند توفر المفتاح.",
  },
  {
    id: "meta",
    name: "Meta / Instagram",
    category: "social",
    required_secrets: ["META_ACCESS_TOKEN"],
    capabilities: ["profile_read"],
    notes: "غير مفعّل بدون META_ACCESS_TOKEN.",
  },
  {
    id: "ads",
    name: "Advertising APIs",
    category: "growth",
    required_secrets: ["ADS_API_TOKEN"],
    capabilities: ["campaign_read"],
    notes: "معطّل — لا وصول إعلانات مصرح.",
  },
  {
    id: "email",
    name: "Email Provider",
    category: "comms",
    required_secrets: ["EMAIL_API_TOKEN"],
    capabilities: ["inbox_read"],
    notes: "معطّل حتى ربط موفر بريد.",
  },
  {
    id: "gsc",
    name: "Google Search Console",
    category: "seo",
    required_secrets: ["GOOGLE_SEARCH_CONSOLE_TOKEN"],
    capabilities: ["search_analytics"],
    notes: "بدون الرمز تبقى فحوصات SEO العامة فقط.",
  },
  {
    id: "bing",
    name: "Bing Webmaster",
    category: "seo",
    required_secrets: ["BING_WEBMASTER_TOKEN"],
    capabilities: ["webmaster_stats"],
    notes: "معطّل بدون الرمز.",
  },
  {
    id: "website-public",
    name: "bl3os.com public monitor",
    category: "web",
    required_secrets: [],
    capabilities: ["http_head", "sitemap_check"],
    notes: "مراقبة قراءة عامة فقط — لا تعديل للإنتاج.",
  },
] as const;

export async function scanIntegrations(ownerSub: string) {
  const inventory = secretsInventory();
  const results = [];

  for (const item of BASE_INTEGRATIONS) {
    const configured = configuredSecrets([...item.required_secrets]);
    const missing = missingSecrets([...item.required_secrets]);
    const status =
      item.required_secrets.length === 0
        ? "ready"
        : missing.length === 0
          ? "ready"
          : configured.length > 0
            ? "partial"
            : "disabled";

    await sql(
      `insert into integrations (
         id, owner_sub, name, category, status, required_secrets, configured_secrets,
         capabilities, notes, last_checked_at, updated_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now()
       )
       on conflict (owner_sub, id) do update set
         status = excluded.status,
         configured_secrets = excluded.configured_secrets,
         last_checked_at = now(),
         updated_at = now()`,
      [
        item.id,
        ownerSub,
        item.name,
        item.category,
        status,
        [...item.required_secrets],
        configured,
        [...item.capabilities],
        item.notes,
      ],
    );

    results.push({
      id: item.id,
      name: item.name,
      status,
      missing,
      configured,
      notes: item.notes,
    });
  }

  for (const mod of MODULES) {
    const missing = missingSecrets(mod.requiredSecrets);
    const status =
      missing.length === 0 ? mod.defaultStatus : mod.requiredSecrets.length ? "disabled" : mod.defaultStatus;
    await sql(
      `insert into modules_runtime (module_id, enabled, status, requirements, last_scan_at, updated_at)
       values ($1, $2, $3, $4::jsonb, now(), now())
       on conflict (module_id) do update set
         status = excluded.status,
         requirements = excluded.requirements,
         last_scan_at = now(),
         updated_at = now()`,
      [
        mod.id,
        status !== "disabled",
        missing.length === 0 ? mod.defaultStatus : "disabled",
        JSON.stringify([...mod.requirements, ...missing.map((s) => `missing_secret:${s}`)]),
      ],
    );
  }

  return { inventoryPresence: inventory, integrations: results };
}

export async function listIntegrations(ownerSub: string) {
  const rows = await sql(
    `select id, name, category, status, required_secrets, configured_secrets, capabilities, notes, last_checked_at
     from integrations where owner_sub = $1 order by name`,
    [ownerSub],
  );
  if (rows.length === 0) {
    await scanIntegrations(ownerSub);
    return listIntegrations(ownerSub);
  }
  return rows;
}
