import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const apiPort = process.env.DEV_API_PORT || '8787';
const vitePort = process.env.PORT || '5173';

const env = {
  ...process.env,
  DEV_API_PORT: apiPort,
  VITE_LOCAL_DEV_AUTH: '1',
};

const apiProc = spawn(process.execPath, ['server/devServer.mjs'], {
  cwd: rootDir,
  env,
  stdio: 'inherit',
});

const viteBin = path.join(rootDir, 'node_modules', '.bin', 'vite');
const viteProc = spawn(viteBin, ['--host', '127.0.0.1', '--port', vitePort], {
  cwd: rootDir,
  env,
  stdio: 'inherit',
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  apiProc.kill('SIGTERM');
  viteProc.kill('SIGTERM');
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

apiProc.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
viteProc.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});

console.log(`\n🚀 Domain Lingo Zero-GCP Local Staging starting...`);
console.log(`   Frontend (Vite HMR): http://localhost:${vitePort}`);
console.log(`   Backend  (BFF API):  http://127.0.0.1:${apiPort}\n`);
