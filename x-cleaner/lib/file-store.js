import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), ".data");

async function ensure() {
  await mkdir(root, { recursive: true });
}

async function readJson(name, fallback) {
  await ensure();
  try {
    return JSON.parse(await readFile(path.join(root, name), "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(name, value) {
  await ensure();
  const target = path.join(root, name);
  const tmp = `${target}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(value), "utf8");
  await rename(tmp, target);
}

export async function loadSettings() {
  return readJson("settings.json", {});
}

export async function saveSettings(value) {
  await writeJson("settings.json", value || {});
  return value;
}

export async function loadSecretsBlob() {
  return readJson("secrets.json", null);
}

export async function saveSecretsBlob(value) {
  await writeJson("secrets.json", value);
  return value;
}

export async function clearSecretsBlob() {
  await writeJson("secrets.json", null);
}

export async function loadInventoryCacheFile(viewerSub) {
  const all = await readJson("inventory-cache.json", {});
  return all[viewerSub] || null;
}

export async function saveInventoryCacheFile(viewerSub, payload, itemCount) {
  const all = await readJson("inventory-cache.json", {});
  all[viewerSub] = {
    payload,
    itemCount,
    fetchedAt: new Date().toISOString(),
  };
  await writeJson("inventory-cache.json", all);
}

export async function loadSession(viewerSub) {
  const all = await readJson("sessions.json", {});
  return all[viewerSub] || null;
}

export async function saveSession(viewerSub, session) {
  const all = await readJson("sessions.json", {});
  all[viewerSub] = session;
  await writeJson("sessions.json", all);
}

export async function deleteSession(viewerSub) {
  const all = await readJson("sessions.json", {});
  delete all[viewerSub];
  await writeJson("sessions.json", all);
}

export async function loadJobs() {
  return readJson("jobs.json", {});
}

export async function saveJobRecord(job) {
  const all = await loadJobs();
  all[job.id] = job;
  await writeJson("jobs.json", all);
  return job;
}

export async function getJobRecord(id) {
  const all = await loadJobs();
  return all[id] || null;
}

export async function listJobs() {
  const all = await loadJobs();
  return Object.values(all);
}

export async function loadOAuthState(state) {
  const all = await readJson("oauth-states.json", {});
  return all[state] || null;
}

export async function saveOAuthState(state, row) {
  const all = await readJson("oauth-states.json", {});
  all[state] = row;
  await writeJson("oauth-states.json", all);
}

export async function deleteOAuthState(state) {
  const all = await readJson("oauth-states.json", {});
  delete all[state];
  await writeJson("oauth-states.json", all);
}

/** IDs already deleted successfully — skip paid Interaction: Delete on resume. */
export async function loadKnownDeletedIds() {
  const row = await readJson("known-deleted.json", { ids: [] });
  return Array.isArray(row?.ids) ? row.ids.map(String) : [];
}

export async function saveKnownDeletedIds(ids) {
  const unique = [...new Set((ids || []).map(String))];
  await writeJson("known-deleted.json", {
    ids: unique,
    count: unique.length,
    updatedAt: new Date().toISOString(),
  });
  return unique.length;
}

export async function mergeKnownDeletedIds(ids) {
  const current = await loadKnownDeletedIds();
  return saveKnownDeletedIds([...current, ...(ids || [])]);
}
