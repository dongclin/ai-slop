export function loadServerConfig(env = process.env) {
  const allowlist = new Set(
    String(env.ALLOWLIST_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );

  return {
    projectId:
      env.GCP_PROJECT_ID ||
      env.GOOGLE_CLOUD_PROJECT ||
      env.GCLOUD_PROJECT ||
      '',
    databaseId: env.FIRESTORE_DATABASE_ID || 'english-swipe-db',
    allowlist,
    maxCardsPerUpsert: 100,
    automationApiKey: String(env.AUTOMATION_API_KEY ?? '').trim(),
    automationTargetUid: String(env.AUTOMATION_TARGET_UID ?? '').trim(),
    maxAutomationCardsPerPush: 30,
    maxAutomationInboxCards: 150,
  };
}

const MIN_AUTOMATION_KEY_LEN = 32;
const SAFE_OWNER_UID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

export function isAutomationConfigured(config) {
  const configuredKey = String(config?.automationApiKey ?? '');
  const targetUid = String(config?.automationTargetUid ?? '');
  return (
    configuredKey.length >= MIN_AUTOMATION_KEY_LEN &&
    SAFE_OWNER_UID_RE.test(targetUid) &&
    !targetUid.includes('..') &&
    !targetUid.includes('__')
  );
}
