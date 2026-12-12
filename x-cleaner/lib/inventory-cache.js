import {
  loadInventoryCacheFile,
  saveInventoryCacheFile,
} from "./file-store.js";

export async function getCachedInventory(viewerSub) {
  if (!viewerSub) return null;
  const row = await loadInventoryCacheFile(viewerSub);
  if (!row?.payload) return null;
  return {
    ...row.payload,
    fromCache: true,
    cachedAt: row.fetchedAt,
    cachedItemCount: row.itemCount,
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

  await saveInventoryCacheFile(viewerSub, payload, itemCount);
  return itemCount;
}

export async function clearInventoryCache(viewerSub) {
  await saveInventoryCacheFile(viewerSub, null, 0);
}
