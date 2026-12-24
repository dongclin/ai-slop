import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleAuth } from 'google-auth-library';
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

// IAM Application Default Credentials (ZERO static API keys) for Vertex AI
const googleAuth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});

async function getVertexAccessToken() {
  const client = await googleAuth.getClient();
  const res = await client.getAccessToken();
  const token = typeof res === 'string' ? res : res?.token;
  if (!token) {
    throw new Error('ADC_ACCESS_TOKEN_UNAVAILABLE');
  }
  return token;
}

const app = createServerApp({
  db,
  verifyIdToken: (token, checkRevoked) =>
    adminAuth.verifyIdToken(token, checkRevoked),
  getAccessToken: getVertexAccessToken,
  distDir,
  config,
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Zero-Trust Server listening on http://localhost:${port}`);
});
