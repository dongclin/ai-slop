import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServerApp } from './app.mjs';
import { InMemoryFirestore } from './dev/inMemoryFirestore.mjs';
import { loadServerConfig } from './services/config.mjs';
import { buildOwnerDocId } from './services/validators.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEV_PERSONA_TOKENS = {
  'dev-token-owner': {
    uid: 'dev_owner',
    email: 'dev-owner@domain-lingo.local',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'dev-token-friend': {
    uid: 'dev_friend',
    email: 'dev-friend@domain-lingo.local',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'dev-token-stranger': {
    uid: 'dev_stranger',
    email: 'stranger@domain-lingo.local',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
};

const INITIAL_OWNER_CARDS = [
  {
    cardId: 'local-en-01',
    topic: 'AI Engineering',
    language: 'en',
    sourceTitle: 'Local Staging Deck · AI Engineering',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '描述「AI 寫程式速度很快，但關鍵變更還是得靠工程師把關」',
    clozeEn: 'We keep a ____ for every production schema migration.',
    answerPhrase: 'human in the loop',
    fullSentenceEn: 'We keep a human in the loop for every production schema migration.',
    plainEn: 'a person reviewing automated steps',
    nuanceZh: 'AI 與工程團隊高頻術語，強調在自動化管線的關鍵節點保留人工覆核。',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    cardId: 'local-en-02',
    topic: 'AI Engineering',
    language: 'en',
    sourceTitle: 'Local Staging Deck · AI Engineering',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '解釋把系統拆成小模組，出錯時比較容易有邏輯地推敲行為',
    clozeEn: 'Pure functions with explicit inputs are much easier to ____.',
    answerPhrase: 'reason about',
    fullSentenceEn: 'Pure functions with explicit inputs are much easier to reason about.',
    plainEn: 'understand and trace logically',
    nuanceZh: '資深工程師在 Code Review 討論的招牌動詞片語。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    cardId: 'local-en-03',
    topic: 'Product Strategy',
    language: 'en',
    sourceTitle: 'Local Staging Deck · Product Strategy',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '建議先推出小範圍試點，低成本驗證市場反應再決定是否放大',
    clozeEn: 'We shipped a lightweight local preview to ____ before rolling out.',
    answerPhrase: 'test the waters',
    fullSentenceEn: 'We shipped a lightweight local preview to test the waters before rolling out.',
    plainEn: 'try a small experiment first',
    nuanceZh: '商業與產品會議超常見的自然比喻，語氣專業輕鬆。',
    cardType: 'metaphor',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
];

export async function seedDevDatabase(db) {
  const nowMs = Date.now();
  const ownerId = 'dev_owner';
  const batch = db.batch();
  for (const card of INITIAL_OWNER_CARDS) {
    batch.set(db.collection('cards').doc(buildOwnerDocId(ownerId, card.cardId)), {
      ...card,
      ownerId,
      updatedAt: nowMs,
    });
  }
  batch.set(
    db.collection('vocabBookmarks').doc(buildOwnerDocId(ownerId, 'local-en-01')),
    {
      ownerId,
      cardId: 'local-en-01',
      savedAt: nowMs,
    }
  );
  batch.set(db.collection('userPreferences').doc(ownerId), {
    ownerId,
    displayMode: 'compact',
    speechRate: 1.0,
    spreadsheetId: '',
    lastSyncedAt: null,
  });
  await batch.commit();
}

export async function createLocalStagingApp({
  distDir = path.resolve(__dirname, '../dist'),
  disableRateLimit = true,
  configOverrides = {},
} = {}) {
  if (process.env.K_SERVICE) {
    throw new Error('REFUSING_TO_START_DEV_SERVER_ON_CLOUD_RUN');
  }

  const db = new InMemoryFirestore();
  await seedDevDatabase(db);

  const config = loadServerConfig({
    GCP_PROJECT_ID: 'local-staging-project',
    ALLOWLIST_EMAILS: 'dev-owner@domain-lingo.local,dev-friend@domain-lingo.local',
    ...configOverrides,
  });

  const innerApp = createServerApp({
    db,
    verifyIdToken: async (token) => {
      const user = DEV_PERSONA_TOKENS[token];
      if (!user) throw new Error('INVALID_LOCAL_DEV_TOKEN');
      return user;
    },
    distDir,
    config,
    disableRateLimit,
    auditLog: () => {},
  });

  const wrapper = express();
  wrapper.disable('x-powered-by');
  wrapper.post('/dev/reset', async (_req, res) => {
    db.clear();
    await seedDevDatabase(db);
    res.status(200).json({ ok: true, mode: 'local-staging' });
  });
  wrapper.use(innerApp);

  return { app: wrapper, db, config };
}

export async function startDevServer({
  port = Number(process.env.DEV_API_PORT || process.env.PORT || 8787),
  host = '127.0.0.1',
  distDir = path.resolve(__dirname, '../dist'),
  disableRateLimit = true,
  configOverrides = {},
} = {}) {
  const { app, db, config } = await createLocalStagingApp({
    distDir,
    disableRateLimit,
    configOverrides,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(port, host, () => resolve(s));
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  const baseUrl = `http://${host}:${actualPort}`;

  return {
    server,
    db,
    config,
    port: actualPort,
    baseUrl,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  startDevServer()
    .then(({ baseUrl }) => {
      console.log(`🧪 Domain Lingo Zero-GCP Local Staging BFF running at ${baseUrl}`);
      console.log('   Personas: dev-token-owner | dev-token-friend | dev-token-stranger (403)');
    })
    .catch((err) => {
      console.error('Failed to start local staging server:', err);
      process.exit(1);
    });
}
