/**
 * Formats server-authoritative Asia/Taipei YYYY-MM-DD, week-YYYY-MM-DD (Monday), and YYYY-MM keys
 * so clients can never spoof timezone/date strings to bypass weekly/monthly limits.
 */
export function getTaipeiDateKeys(nowMs = Date.now()) {
  const dayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
  const monthKey = dayKey.slice(0, 7);
  const utcDay = new Date(`${dayKey}T00:00:00Z`);
  const daysSinceMonday = (utcDay.getUTCDay() + 6) % 7;
  utcDay.setUTCDate(utcDay.getUTCDate() - daysSinceMonday);
  const weekKey = `week-${utcDay.toISOString().slice(0, 10)}`;
  return { dayKey, weekKey, monthKey };
}

export function estimateCostUsd(
  inputTokens,
  outputTokens,
  { inputUsdPer1MTokens = 0.3, outputUsdPer1MTokens = 2.5 } = {}
) {
  const inCost = (Math.max(inputTokens, 0) / 1_000_000) * inputUsdPer1MTokens;
  const outCost = (Math.max(outputTokens, 0) / 1_000_000) * outputUsdPer1MTokens;
  return Number((inCost + outCost).toFixed(6));
}

/**
 * Reads current weekly & monthly quota status for a user (non-mutating).
 */
export async function getQuotaStatus(db, uid, config, nowMs = Date.now()) {
  const { dayKey, weekKey, monthKey } = getTaipeiDateKeys(nowMs);
  const weeklyRef = db.collection('ingestQuota').doc(`${uid}__${weekKey}`);
  const monthlyRef = db.collection('ingestMonthly').doc(monthKey);

  const [weeklySnap, monthlySnap] = await Promise.all([
    weeklyRef.get(),
    monthlyRef.get(),
  ]);

  const weeklyUsed = weeklySnap.exists ? Number(weeklySnap.data()?.count ?? 0) : 0;
  const weeklyLimit = config.weeklyUserVideoLimit ?? config.dailyUserVideoLimit ?? 35;
  const monthlyData = monthlySnap.exists ? monthlySnap.data() : {};
  const monthlyVideos = Number(monthlyData?.videos ?? 0);
  const monthlyUsd = Number(Number(monthlyData?.estimatedUsd ?? 0).toFixed(4));
  const monthlyBlocked =
    monthlyVideos >= config.monthlyMaxVideos ||
    monthlyUsd >= config.monthlyMaxUsd;

  return {
    dayKey,
    weekKey,
    monthKey,
    weeklyUsed,
    weeklyLimit,
    monthlyVideos,
    monthlyMaxVideos: config.monthlyMaxVideos,
    monthlyUsd,
    monthlyMaxUsd: config.monthlyMaxUsd,
    monthlyBlocked,
  };
}

/**
 * Atomic Reserve-First transaction:
 * 1. Enforces per-user weekly cap (35/week, Monday reset Asia/Taipei)
 * 2. Enforces global monthly hard-stop (50 videos OR US$2)
 * 3. Uses Compare-and-Set on `hardStopNotifiedAt` so Owner Notification fires ONCE per month (no alert flooding)
 */
export async function reserveIngestQuota(
  db,
  { uid, estimatedWorstCaseUsd, config, onMonthlyExceeded, nowMs = Date.now() }
) {
  const { dayKey, weekKey, monthKey } = getTaipeiDateKeys(nowMs);
  const weeklyRef = db.collection('ingestQuota').doc(`${uid}__${weekKey}`);
  const monthlyRef = db.collection('ingestMonthly').doc(monthKey);
  const weeklyLimit = config.weeklyUserVideoLimit ?? config.dailyUserVideoLimit ?? 35;

  let shouldNotifyMonthly = false;
  let notifyPayload = null;

  const txResult = await db.runTransaction(async (tx) => {
    shouldNotifyMonthly = false;
    notifyPayload = null;
    const [weeklySnap, monthlySnap] = await Promise.all([
      tx.get(weeklyRef),
      tx.get(monthlyRef),
    ]);

    const weeklyCount = weeklySnap.exists ? Number(weeklySnap.data()?.count ?? 0) : 0;
    const monthlyData = monthlySnap.exists ? monthlySnap.data() : {};
    const monthlyVideos = Number(monthlyData?.videos ?? 0);
    const monthlyUsd = Number(monthlyData?.estimatedUsd ?? 0);

    // Check Monthly Hard-Stop FIRST so no new requests ever proceed once budget is hit
    if (
      monthlyVideos >= config.monthlyMaxVideos ||
      monthlyUsd + estimatedWorstCaseUsd > config.monthlyMaxUsd
    ) {
      if (!monthlyData?.hardStopNotifiedAt) {
        shouldNotifyMonthly = true;
        notifyPayload = {
          monthKey,
          monthlyVideos,
          monthlyMaxVideos: config.monthlyMaxVideos,
          monthlyUsd: Number(monthlyUsd.toFixed(4)),
          monthlyMaxUsd: config.monthlyMaxUsd,
        };
        tx.set(
          monthlyRef,
          {
            monthKey,
            videos: monthlyVideos,
            estimatedUsd: monthlyUsd,
            hardStopNotifiedAt: nowMs,
            updatedAt: nowMs,
          },
          { merge: true }
        );
      }
      return {
        ok: false,
        reason: 'MONTHLY_QUOTA_EXCEEDED',
        dayKey,
        weekKey,
        monthKey,
        weeklyUsed: weeklyCount,
        monthlyVideos,
        monthlyUsd: Number(monthlyUsd.toFixed(4)),
      };
    }

    if (weeklyCount >= weeklyLimit) {
      return {
        ok: false,
        reason: 'WEEKLY_QUOTA_EXCEEDED',
        dayKey,
        weekKey,
        monthKey,
        weeklyUsed: weeklyCount,
        monthlyVideos,
        monthlyUsd: Number(monthlyUsd.toFixed(4)),
      };
    }

    const nextWeekly = weeklyCount + 1;
    const nextMonthlyVideos = monthlyVideos + 1;
    const nextMonthlyUsd = Number((monthlyUsd + estimatedWorstCaseUsd).toFixed(6));

    tx.set(
      weeklyRef,
      {
        uid,
        weekKey,
        count: nextWeekly,
        updatedAt: nowMs,
      },
      { merge: true }
    );
    tx.set(
      monthlyRef,
      {
        monthKey,
        videos: nextMonthlyVideos,
        estimatedUsd: nextMonthlyUsd,
        updatedAt: nowMs,
      },
      { merge: true }
    );

    return {
      ok: true,
      dayKey,
      weekKey,
      monthKey,
      weeklyUsed: nextWeekly,
      monthlyVideos: nextMonthlyVideos,
      monthlyUsd: Number(nextMonthlyUsd.toFixed(4)),
      reservedUsd: estimatedWorstCaseUsd,
    };
  });

  if (shouldNotifyMonthly && notifyPayload && typeof onMonthlyExceeded === 'function') {
    try {
      await onMonthlyExceeded(notifyPayload);
    } catch {
      // Never fail hard-stop response if notification transport errors
    }
  }

  return txResult;
}

/**
 * Rollback ONLY when failure occurs BEFORE Vertex AI is invoked (e.g., YouTube has no captions).
 * Never call after Vertex AI has been called (prevents Refund Abuse).
 */
export async function rollbackIngestQuota(db, { uid, weekKey, dayKey, monthKey, reservedUsd }) {
  const quotaKey = weekKey || dayKey;
  const weeklyRef = db.collection('ingestQuota').doc(`${uid}__${quotaKey}`);
  const monthlyRef = db.collection('ingestMonthly').doc(monthKey);

  await db.runTransaction(async (tx) => {
    const [weeklySnap, monthlySnap] = await Promise.all([
      tx.get(weeklyRef),
      tx.get(monthlyRef),
    ]);
    if (weeklySnap.exists) {
      const cur = Number(weeklySnap.data()?.count ?? 0);
      tx.set(
        weeklyRef,
        { count: Math.max(cur - 1, 0), updatedAt: Date.now() },
        { merge: true }
      );
    }
    if (monthlySnap.exists) {
      const curV = Number(monthlySnap.data()?.videos ?? 0);
      const curUsd = Number(monthlySnap.data()?.estimatedUsd ?? 0);
      tx.set(
        monthlyRef,
        {
          videos: Math.max(curV - 1, 0),
          estimatedUsd: Math.max(Number((curUsd - reservedUsd).toFixed(6)), 0),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    }
  });
}

/**
 * Reconciles worst-case reserved USD with actual Vertex AI usageMetadata tokens.
 */
export async function reconcileMonthlyCost(db, { monthKey, reservedUsd, actualUsd }) {
  const delta = Number((actualUsd - reservedUsd).toFixed(6));
  if (Math.abs(delta) < 0.000001) return;
  const monthlyRef = db.collection('ingestMonthly').doc(monthKey);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(monthlyRef);
    if (!snap.exists) return;
    const curUsd = Number(snap.data()?.estimatedUsd ?? 0);
    tx.set(
      monthlyRef,
      {
        estimatedUsd: Math.max(Number((curUsd + delta).toFixed(6)), 0),
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  });
}
