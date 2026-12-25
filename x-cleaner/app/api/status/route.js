import {
  authCapability,
  estimateCleanupCostUsd,
  hasXCredentials,
  isLiveDeleteEnabled,
  isPaidApiEnabled,
} from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { getSession } from "../../../lib/oauth.js";
import { getCachedInventory } from "../../../lib/inventory-cache.js";
import { findActiveDeleteJob, isJobWorkerActive } from "../../../lib/job-runner.js";
import { loadKnownDeletedIds } from "../../../lib/file-store.js";
import { getCredentialStatus, getSettings } from "../../../lib/secrets-store.js";
import { buildRetrievalPlan } from "../../../lib/retrieval-plan.js";

export const dynamic = "force-dynamic";

/** Public metrics previously observed for @c2shm7 — used for pre-approval cost totals without paid reads. */
const KNOWN_METRICS = {
  tweetCount: 438,
  likeCount: 342,
};

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const session = await getSession(identity.sub);
  const capability = await authCapability();
  const credsReady = await hasXCredentials();
  const paidOn = await isPaidApiEnabled();
  const liveOn = await isLiveDeleteEnabled();
  const credStatus = await getCredentialStatus();
  const fullCleanCost = estimateCleanupCostUsd({
    posts: KNOWN_METRICS.tweetCount,
    likes: KNOWN_METRICS.likeCount,
  });

  const retrievalPlan = buildRetrievalPlan({
    xConnected: Boolean(session),
    paidApiEnabled: paidOn,
    liveDeletesEnabled: liveOn,
  });
  const cached = await getCachedInventory(identity.sub);
  const settings = await getSettings();
  const knownDeletedIds = await loadKnownDeletedIds();
  const cachedItems = cached?.items || {};
  const cachedUnits =
    (cachedItems.originals?.length || 0) +
    (cachedItems.replies?.length || 0) +
    (cachedItems.reposts?.length || 0) +
    (cachedItems.likes?.length || 0) +
    (cachedItems.ghostCandidates?.length || 0);
  const cachedDeleteCost = Number((cachedUnits * 0.01).toFixed(2));
  const liveCost =
    cachedUnits > 0
      ? estimateCleanupCostUsd({
          posts:
            (cachedItems.originals?.length || 0) +
            (cachedItems.replies?.length || 0) +
            (cachedItems.reposts?.length || 0) +
            (cachedItems.ghostCandidates?.length || 0),
          likes: cachedItems.likes?.length || 0,
        })
      : fullCleanCost;

  return json({
    viewer: {
      name: identity.name || "",
      email: identity.email || "",
      simulated: Boolean(identity.simulated),
    },
    xConnected: Boolean(session),
    xUser: session
      ? {
          id: session.x_user_id,
          username: session.x_username,
          name: session.x_name,
        }
      : null,
    credentialsConfigured: credsReady,
    connectReady: credsReady,
    credentialStatus: {
      source: credStatus.source,
      clientIdHint: credStatus.clientIdHint,
      hasClientSecret: credStatus.hasClientSecret,
    },
    paidApiEnabled: paidOn,
    liveDeletesEnabled: liveOn,
    liveDeletesArmed: settings.liveDeletesArmed === true,
    demoDataEnabled: false,
    priorDeletions: {
      count: knownDeletedIds.length || Number(settings.priorDeletedCount || 0),
      beforeTweetCount: Number(settings.priorTweetCountBefore || 537),
      afterTweetCount: Number(settings.priorTweetCountAfter || KNOWN_METRICS.tweetCount),
      likeCount: Number(settings.priorLikeCount || KNOWN_METRICS.likeCount),
      note:
        settings.priorDeleteNote ||
        "Already-deleted ids are skipped without calling Interaction: Delete again.",
    },
    retrievalPlan,
    capability,
    knownMetrics: KNOWN_METRICS,
    cachedInventory: {
      present: cachedUnits > 0,
      units: cachedUnits,
      counts: cached?.counts || null,
      deleteCostUsd: cachedDeleteCost,
      fromCache: Boolean(cached?.fromCache || cached?.cachedAt),
    },
    activeDeleteJob: await (async () => {
      const active = await findActiveDeleteJob(identity.sub);
      if (!active) return null;
      return {
        id: active.id,
        status: active.status,
        progress: active.progress,
        workerActive: isJobWorkerActive(active.id),
        pollUrl: `/api/jobs/${active.id}`,
      };
    })(),
    totalDeletionCost: {
      ...liveCost,
      basedOn:
        cachedUnits > 0
          ? `cached live inventory (${cachedUnits} units)`
          : "profile counters for @c2shm7 (537 posts + 345 likes)",
      chargedYet: false,
      deletesLocked: !liveOn,
      readsLocked: !paidOn,
      headlineUsd: liveCost.totalEstimateUsd,
      deletionOnlyUsd:
        cachedUnits > 0 ? cachedDeleteCost : liveCost.deleteEstimateUsd,
      cachedUnits,
    },
    preservation: {
      account: "محفوظ",
      followers: "محفوظ",
      username: "محفوظ",
      premiumPlus: "محفوظ",
      verificationBadge: "محفوظ",
      profilePicture: "محفوظ",
      header: "محفوظ",
      bio: "محفوظ",
      deactivation: "لن يتم تعطيل الحساب — التطبيق لا يستدعي أي واجهة لإلغاء التفعيل",
    },
  });
}
