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
    vertexLocation: env.VERTEX_LOCATION || 'global',
    vertexModel: env.VERTEX_MODEL || 'gemini-3-flash-preview',
    allowlist,
    weeklyUserVideoLimit: Number(env.WEEKLY_USER_VIDEO_LIMIT) || 35,
    monthlyMaxVideos: Number(env.MONTHLY_MAX_VIDEOS) || 50,
    monthlyMaxUsd: Number(env.MONTHLY_MAX_USD) || 2.0,
    maxTranscriptChars: Number(env.MAX_TRANSCRIPT_CHARS) || 30_000,
    maxOutputTokens: Number(env.MAX_OUTPUT_TOKENS) || 8192,
    maxConcurrentIngests: Number(env.MAX_CONCURRENT_INGESTS) || 2,
    allowDirectYouTubeFallback: env.ALLOW_DIRECT_YOUTUBE_FALLBACK !== 'false',
    // Conservative 20-min video reservation (~300 tokens/sec) so direct-video calls cannot slip past monthly USD hard-stop
    directVideoReserveInputTokens:
      Number(env.DIRECT_VIDEO_RESERVE_INPUT_TOKENS) || 360_000,
    maxCardsPerUpsert: 100,
    // Conservative Vertex AI Flash pricing ($0.30/1M in, $2.50/1M out) for cost guardrails
    inputUsdPer1MTokens: 0.3,
    outputUsdPer1MTokens: 2.5,
  };
}
