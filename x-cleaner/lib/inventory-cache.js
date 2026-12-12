import { sql } from "./db.js";

export async function getCachedInventory(viewerSub) {
  if (!viewerSub) return null;
  const rows = await sql(
    "select payload, item_count, fetched_at from inventory_cache where viewer_sub = $1",
    [viewerSub],
  );
  const row = rows[0];
  if (!row?.payload) return null;
  return {
    ...row.payload,
    fromCache: true,
    cachedAt: row.fetched_at,
    cachedItemCount: row.item_count,
  };
}

export async function saveInventoryCache(viewerSub, inventory) {
  if (!viewerSub || !inventory || inventory.sampleData || inventory.liveBlocked) {
    return null;
  }
  const items = inventory.items || {};
  const itemCount =
    (items.originals?.length || 0) +
    (items.replies?.length || 0) +
    (items.reposts?.length || 0) +
    (items.likes?.length || 0) +
    (items.ghostCandidates?.length || 0);

  const payload = {
    ...inventory,
    fromCache: false,
    cachedAt: null,
  };

  await sql(
    `insert into inventory_cache (viewer_sub, payload, item_count, fetched_at, updated_at)
     values ($1, $2::jsonb, $3, now(), now())
     on conflict (viewer_sub) do update set
       payload = excluded.payload,
       item_count = excluded.item_count,
       fetched_at = now(),
       updated_at = now()`,
    [viewerSub, JSON.stringify(payload), itemCount],
  );
  return itemCount;
}

export async function clearInventoryCache(viewerSub) {
  await sql("delete from inventory_cache where viewer_sub = $1", [viewerSub]);
}
