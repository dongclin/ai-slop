import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServerApp } from './server/app.mjs';
import { loadServerConfig } from './server/services/config.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

const config = loadServerConfig(process.env);

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({ projectId: config.projectId });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, config.databaseId);

const app = createServerApp({
  db,
  verifyIdToken: (token, checkRevoked) =>
    adminAuth.verifyIdToken(token, checkRevoked),
  distDir,
  config,
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Zero-Trust Server listening on http://localhost:${port}`);
});
