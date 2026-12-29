// Installs one pinned Fast Anything release and runs it with secrets removed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const PIN = fileURLToPath(new URL('../../tool/', import.meta.url));
export const VERSION = JSON.parse(fs.readFileSync(path.join(PIN, 'package.json'), 'utf8')).dependencies['@el4cteo/fast-anything'];
const HOME = process.env.FASTA_TOOL_DIR ?? path.join(os.homedir(), '.fasta', 'tool', VERSION);
const CLI = path.join(HOME, 'node_modules/@el4cteo/fast-anything/dist/cli.js');

export function ensureTool() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 24 || (major === 24 && minor < 14)) {
    throw new Error(`Fast Anything needs Node 24.14 or newer. This is ${process.version}`);
  }
  if (fs.existsSync(CLI)) return HOME;
  fs.mkdirSync(HOME, { recursive: true });
  for (const file of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(PIN, file), path.join(HOME, file));
  // npm ci checks every download against the hashes in the lock file.
  const out = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: HOME, encoding: 'utf8' });
  if (out.status !== 0 || !fs.existsSync(CLI)) throw new Error(`install failed\n${(out.stderr || out.stdout).slice(-1200)}`);
  return HOME;
}

/** Load a package that ships with the tool, so the skill needs no install of its own. */
export function fromTool(name) {
  ensureTool();
  return createRequire(CLI)(name);
}

const SECRET = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|DSN|DATABASE_URL|REDIS_URL|MONGO|_URI)/i;
const KEEP = new Set((process.env.FASTA_KEEP_ENV ?? '').split(',').filter(Boolean));

/** Workloads run with your permissions. Without keys they cannot reach paid or live services by accident. */
export function cleanEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => KEEP.has(name) || !SECRET.test(name)));
}

export function runTool(args, cwd, stdio = 'pipe') {
  ensureTool();
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    env: cleanEnv(),
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    stdio: stdio === 'inherit' ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
}
