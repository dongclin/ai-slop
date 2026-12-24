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
  };
}
