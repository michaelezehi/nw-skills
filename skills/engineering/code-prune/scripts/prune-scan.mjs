#!/usr/bin/env node
/**
 * Read-only baseline and hygiene scanner for /code-prune.
 * Zero external dependencies. Runs on any JS/TS or multi-language git repository.
 *
 * Usage:
 *   node prune-scan.mjs [repoPath] [--json]
 *   node prune-scan.mjs --diff <before.json> <after.json>
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  '.next',
  'dist',
  'build',
  '.turbo',
  'coverage',
  '_generated',
  '.convex',
  '.cache',
  '.vercel',
  '.output',
  '__pycache__',
  '.venv',
  'venv',
  'target',
]);

const SOURCE_EXTS = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.rb', '.java', '.kt', '.swift',
  '.css', '.scss', '.vue', '.svelte', '.astro',
]);

const JUNK_FILE_RE = /(?:^|\/)(?:\.DS_Store|Thumbs\.db|npm-debug\.log.*|yarn-error\.log.*)$|\.(?:orig|bak|swp|swo|tmp|tsbuildinfo)$/i;
const TEST_FILE_RE = /(?:^|\/)(?:__tests__\/.*|.*\.(?:test|spec)\.[cm]?[jt]sx?|test_.*\.py|.*_test\.(?:py|go))$/i;
const NEXT_SPECIAL_RE = /(?:^|\/)(?:page|layout|template|loading|error|global-error|not-found|default|route|middleware|proxy|instrumentation|opengraph-image|twitter-image|robots|sitemap|manifest)\.[cm]?[jt]sx?$/i;
const CODE_COMMENT_TOKEN_RE = /^\s*\/\/\s*(?:import\s|export\s|const\s|let\s|var\s|function\s|return\b|if\s*\(|for\s*\(|while\s*\(|switch\s*\(|class\s|interface\s|type\s+\w+\s*=|async\s|await\s|<\/?[A-Z]|<\/?(?:div|span|button|section|form|input)\b|.*=>\s*\{?)/;
const LOCAL_SCRIPT_RE = /(?:^|[;&|]\s*|\b(?:node|tsx|ts-node|bash|sh|python3?|bun|zx)\s+(?:-[a-zA-Z]+\s+)*)['"]?(\.?\/?(?:scripts|tools|bin)\/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+)['"]?/g;
const FILTER_PKG_RE = /--filter(?:=|\s+)['"]?(@?[a-z0-9._-]+(?:\/[a-z0-9._-]+)?)(\^\.\.\.|\.\.\.)?['"]?/g;

function runGit(repo, args) {
  try {
    return execFileSync('git', ['-C', repo, ...args], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

function walkFiles(root, rel = '', out = []) {
  const full = rel ? path.join(root, rel) : root;
  let entries;
  try {
    entries = fs.readdirSync(full, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      walkFiles(root, rel ? `${rel}/${entry.name}` : entry.name, out);
    } else if (entry.isFile()) {
      out.push(rel ? `${rel}/${entry.name}` : entry.name);
    }
  }
  return out;
}

function listRepoFiles(repo) {
  const gitOut = runGit(repo, ['ls-files', '-z']);
  if (gitOut !== null) {
    return gitOut.split('\0').filter(Boolean);
  }
  return walkFiles(repo);
}

function isIgnoredPath(rel) {
  const parts = rel.split('/');
  if (parts.some((p) => IGNORE_DIRS.has(p))) return true;
  if (rel.includes('/public/audio/') || rel.startsWith('public/audio/')) return true;
  if (/\.min\.[cm]?js$|\.min\.css$/i.test(rel)) return true;
  return false;
}

function workspaceBucket(rel) {
  const parts = rel.split('/');
  if (parts.length >= 2 && ['apps', 'packages', 'services', 'libs', 'crates'].includes(parts[0])) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts.length === 1 ? '(root)' : parts[0];
}

function countLines(text) {
  if (!text) return 0;
  let n = 1;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) n++;
  }
  return text.endsWith('\n') ? n - 1 : n;
}

function scanCommentedBlocks(text) {
  const lines = text.split('\n');
  const blocks = [];
  let start = -1;
  let commentCount = 0;
  let codeLikeCount = 0;

  const flush = (endLine) => {
    if (commentCount >= 8 && codeLikeCount >= 4) {
      blocks.push({ startLine: start + 1, endLine, lines: commentCount });
    }
    start = -1;
    commentCount = 0;
    codeLikeCount = 0;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\/\//.test(line)) {
      if (start === -1) start = i;
      commentCount++;
      if (CODE_COMMENT_TOKEN_RE.test(line)) codeLikeCount++;
    } else if (/^\s*$/.test(line) && start !== -1) {
      // Allow a single blank line inside a commented block only if next line is also //
      if (i + 1 < lines.length && /^\s*\/\//.test(lines[i + 1])) {
        continue;
      }
      flush(i);
    } else if (start !== -1) {
      flush(i);
    }
  }
  if (start !== -1) flush(lines.length);
  return blocks;
}

function scanTestFile(rel, text) {
  const skips = (text.match(/\b(?:(?:it|test|describe)\.(?:skip|todo)|(?:xit|xtest|xdescribe))\s*\(/g) || []).length;
  const onlys = (text.match(/\b(?:(?:it|test|describe)\.only|(?:fit|fdescribe))\s*\(/g) || []).length;
  const cases = (text.match(/\b(?:it|test)\s*\(/g) || []).length;
  const hasAssertion = /\b(?:expect|assert|should|expectTypeOf|assertType|toThrow|toMatch|rejects|resolves)\b/.test(text);
  const assertionless = cases > 0 && !hasAssertion;

  const titleCounts = new Map();
  const titleRe = /\b(?:it|test)\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\]){1,140})\1/g;
  let m;
  while ((m = titleRe.exec(text)) !== null) {
    const title = m[2].trim();
    if (!title) continue;
    titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
  }
  const duplicateTitles = [...titleCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([title, count]) => ({ title, count }));

  return { file: rel, skips, onlys, cases, assertionless, duplicateTitles };
}

function scanPackageScripts(repo, rel, text, knownPkgNames) {
  const broken = [];
  let pkg;
  try {
    pkg = JSON.parse(text);
  } catch {
    return broken;
  }
  const scripts = pkg.scripts;
  if (!scripts || typeof scripts !== 'object') return broken;
  const pkgDir = path.dirname(path.join(repo, rel));
  for (const [name, cmd] of Object.entries(scripts)) {
    if (typeof cmd !== 'string') continue;
    let m;
    LOCAL_SCRIPT_RE.lastIndex = 0;
    while ((m = LOCAL_SCRIPT_RE.exec(cmd)) !== null) {
      const target = m[1];
      if (target.includes('$') || target.includes('*')) continue;
      const fromPkg = path.resolve(pkgDir, target);
      const fromRepo = path.resolve(repo, target);
      if (!fs.existsSync(fromPkg) && !fs.existsSync(fromRepo)) {
        broken.push({ packageJson: rel, script: name, missingPath: target });
      }
    }
    if (knownPkgNames.size > 1) {
      FILTER_PKG_RE.lastIndex = 0;
      while ((m = FILTER_PKG_RE.exec(cmd)) !== null) {
        const pkgName = m[1];
        if (!pkgName || pkgName.startsWith('.') || pkgName.includes('*')) continue;
        if (!knownPkgNames.has(pkgName)) {
          broken.push({ packageJson: rel, script: name, missingPath: `workspace:${pkgName}` });
        }
      }
    }
  }
  return broken;
}

function scanRepo(repoInput) {
  const repo = path.resolve(repoInput || '.');
  const statusOut = runGit(repo, ['status', '--porcelain']) || '';
  const dirtyFiles = statusOut.split('\n').filter(Boolean);
  const files = listRepoFiles(repo);
  const fileSet = new Set(files);

  const workspaces = {};
  const ensureWs = (name) => {
    if (!workspaces[name]) {
      workspaces[name] = { sourceFiles: 0, sourceLoc: 0, testFiles: 0, testLoc: 0 };
    }
    return workspaces[name];
  };

  let totalSourceFiles = 0;
  let totalSourceLoc = 0;
  let totalTestFiles = 0;
  let totalTestLoc = 0;

  const trackedJunk = [];
  const orphanedSnapshots = [];
  const brokenScripts = [];
  const commentedBlocks = [];
  const skippedTestFiles = [];
  const focusedTestFiles = [];
  const assertionlessTests = [];
  const duplicateTitleFiles = [];

  const traps = {
    anyApiFiles: 0,
    nextSpecialFiles: 0,
    templateDynamicImports: 0,
    convexEntryFiles: [],
    indirectConfigs: [],
  };

  const knownPkgNames = new Set();
  const packageManifests = [];
  for (const rel of files) {
    if (isIgnoredPath(rel) || path.basename(rel) !== 'package.json') continue;
    const abs = path.join(repo, rel);
    if (!fs.existsSync(abs)) continue;
    try {
      const pkgText = fs.readFileSync(abs, 'utf8');
      packageManifests.push({ rel, text: pkgText });
      const parsed = JSON.parse(pkgText);
      if (typeof parsed.name === 'string' && parsed.name) {
        knownPkgNames.add(parsed.name);
      }
    } catch {
      // Skip unreadable manifests
    }
  }
  for (const mf of packageManifests) {
    brokenScripts.push(...scanPackageScripts(repo, mf.rel, mf.text, knownPkgNames));
  }

  let totalSkippedCases = 0;

  for (const rel of files) {
    if (JUNK_FILE_RE.test(rel)) {
      trackedJunk.push(rel);
      continue;
    }

    const abs = path.join(repo, rel);
    if (!fs.existsSync(abs)) continue;

    if (rel.endsWith('.snap')) {
      const base = rel.replace(/\/__snapshots__\//, '/').replace(/\.snap$/, '');
      if (!fileSet.has(base) && !fs.existsSync(path.join(repo, base))) {
        orphanedSnapshots.push(rel);
      }
      continue;
    }

    if (isIgnoredPath(rel)) continue;

    const baseName = path.basename(rel);
    if (/^(?:tailwind|postcss|next|eslint|vitest|vite|jest|tsup)\.config\.[cm]?[jt]s$/i.test(baseName)) {
      traps.indirectConfigs.push(rel);
    }
    if (/(?:^|\/)convex\/(?:crons|http|schema)\.ts$/.test(rel)) {
      traps.convexEntryFiles.push(rel);
    }
    if (NEXT_SPECIAL_RE.test(rel)) {
      traps.nextSpecialFiles++;
    }

    if (baseName === 'package.json') {
      continue;
    }

    const ext = path.extname(rel).toLowerCase();
    if (!SOURCE_EXTS.has(ext)) continue;

    let text;
    try {
      const stat = fs.statSync(abs);
      if (stat.size > 2 * 1024 * 1024) continue;
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }

    const loc = countLines(text);
    const ws = ensureWs(workspaceBucket(rel));
    const isTest = TEST_FILE_RE.test(rel);

    if (isTest) {
      totalTestFiles++;
      totalTestLoc += loc;
      ws.testFiles++;
      ws.testLoc += loc;

      if (/\.[cm]?[jt]sx?$/.test(ext)) {
        const res = scanTestFile(rel, text);
        if (res.skips > 0) {
          totalSkippedCases += res.skips;
          skippedTestFiles.push({ file: rel, count: res.skips });
        }
        if (res.onlys > 0) {
          focusedTestFiles.push({ file: rel, count: res.onlys });
        }
        if (res.assertionless) {
          assertionlessTests.push({ file: rel, cases: res.cases });
        }
        if (res.duplicateTitles.length > 0) {
          duplicateTitleFiles.push({ file: rel, duplicates: res.duplicateTitles });
        }
      }
    } else {
      totalSourceFiles++;
      totalSourceLoc += loc;
      ws.sourceFiles++;
      ws.sourceLoc += loc;

      if (/\banyApi\b/.test(text)) traps.anyApiFiles++;
      const dynMatches = text.match(/import\(\s*`[^`]*\$\{/g);
      if (dynMatches) traps.templateDynamicImports += dynMatches.length;

      const blocks = scanCommentedBlocks(text);
      for (const b of blocks) {
        commentedBlocks.push({ file: rel, ...b });
      }
    }
  }

  return {
    repo,
    scannedAt: new Date().toISOString(),
    git: {
      dirtyCount: dirtyFiles.length,
      dirtySample: dirtyFiles.slice(0, 25),
    },
    totals: {
      sourceFiles: totalSourceFiles,
      sourceLoc: totalSourceLoc,
      testFiles: totalTestFiles,
      testLoc: totalTestLoc,
      skippedTestCalls: totalSkippedCases,
      skippedTestFiles: skippedTestFiles.length,
      focusedTestFiles: focusedTestFiles.length,
      assertionlessTests: assertionlessTests.length,
      duplicateTitleFiles: duplicateTitleFiles.length,
      orphanedSnapshots: orphanedSnapshots.length,
      trackedJunkFiles: trackedJunk.length,
      brokenLocalScripts: brokenScripts.length,
      commentedCodeBlocks: commentedBlocks.length,
    },
    workspaces,
    findings: {
      trackedJunk,
      orphanedSnapshots,
      brokenScripts,
      skippedTestFiles,
      focusedTestFiles,
      assertionlessTests,
      duplicateTitleFiles,
      commentedBlocks: commentedBlocks.slice(0, 50),
    },
    traps,
  };
}

function formatReport(data) {
  const lines = [];
  const t = data.totals;
  lines.push(`# Code prune scan: ${path.basename(data.repo)}`);
  lines.push('');
  lines.push(`Dirty or untracked git entries: ${data.git.dirtyCount}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('|---|---:|');
  lines.push(`| Source files | ${t.sourceFiles} |`);
  lines.push(`| Source LOC | ${t.sourceLoc} |`);
  lines.push(`| Test files | ${t.testFiles} |`);
  lines.push(`| Test LOC | ${t.testLoc} |`);
  lines.push(`| Skipped or todo test calls | ${t.skippedTestCalls} (${t.skippedTestFiles} files) |`);
  lines.push(`| Focused (.only) test files | ${t.focusedTestFiles} |`);
  lines.push(`| Assertionless test files | ${t.assertionlessTests} |`);
  lines.push(`| Duplicate test title files | ${t.duplicateTitleFiles} |`);
  lines.push(`| Orphaned snapshots | ${t.orphanedSnapshots} |`);
  lines.push(`| Tracked junk files | ${t.trackedJunkFiles} |`);
  lines.push(`| Broken local package scripts | ${t.brokenLocalScripts} |`);
  lines.push(`| Large commented code blocks | ${t.commentedCodeBlocks} |`);

  const wsKeys = Object.keys(data.workspaces).sort();
  if (wsKeys.length > 0) {
    lines.push('');
    lines.push('## Workspaces');
    lines.push('');
    lines.push('| Area | Source files | Source LOC | Test files | Test LOC |');
    lines.push('|---|---:|---:|---:|---:|');
    for (const k of wsKeys) {
      const w = data.workspaces[k];
      lines.push(`| ${k} | ${w.sourceFiles} | ${w.sourceLoc} | ${w.testFiles} | ${w.testLoc} |`);
    }
  }

  lines.push('');
  lines.push('## Safety traps detected');
  lines.push('');
  lines.push(`- \`anyApi\` dynamic caller files: ${data.traps.anyApiFiles}`);
  lines.push(`- Next.js App Router special files: ${data.traps.nextSpecialFiles}`);
  lines.push(`- Template-literal dynamic imports: ${data.traps.templateDynamicImports}`);
  lines.push(`- Convex entry files: ${data.traps.convexEntryFiles.length}`);
  lines.push(`- Indirect plugin configs: ${data.traps.indirectConfigs.length}`);

  const appendList = (title, items, fmt) => {
    if (!items.length) return;
    lines.push('');
    lines.push(`## ${title} (${items.length})`);
    lines.push('');
    for (const item of items.slice(0, 20)) {
      lines.push(`- ${fmt(item)}`);
    }
    if (items.length > 20) {
      lines.push(`- ... and ${items.length - 20} more (use --json for full list)`);
    }
  };

  appendList('Tracked junk files', data.findings.trackedJunk, (x) => `\`${x}\``);
  appendList('Orphaned snapshots', data.findings.orphanedSnapshots, (x) => `\`${x}\``);
  appendList(
    'Broken local scripts',
    data.findings.brokenScripts,
    (x) => `\`${x.packageJson}\` script \`${x.script}\` -> missing \`${x.missingPath}\``
  );
  appendList(
    'Skipped or todo tests',
    data.findings.skippedTestFiles,
    (x) => `\`${x.file}\` (${x.count})`
  );
  appendList(
    'Focused (.only) test files',
    data.findings.focusedTestFiles,
    (x) => `\`${x.file}\` (${x.count})`
  );
  appendList(
    'Assertionless test files',
    data.findings.assertionlessTests,
    (x) => `\`${x.file}\` (${x.cases} cases)`
  );
  appendList(
    'Duplicate test titles',
    data.findings.duplicateTitleFiles,
    (x) => `\`${x.file}\` (${x.duplicates.map((d) => `"${d.title}" x${d.count}`).join(', ')})`
  );
  appendList(
    'Large commented code blocks',
    data.findings.commentedBlocks,
    (x) => `\`${x.file}:${x.startLine}-${x.endLine}\` (${x.lines} lines)`
  );

  return lines.join('\n') + '\n';
}

function formatDiff(beforePath, afterPath) {
  const before = JSON.parse(fs.readFileSync(beforePath, 'utf8'));
  const after = JSON.parse(fs.readFileSync(afterPath, 'utf8'));
  const rows = [
    ['Source files', 'sourceFiles'],
    ['Source LOC', 'sourceLoc'],
    ['Test files', 'testFiles'],
    ['Test LOC', 'testLoc'],
    ['Skipped or todo test calls', 'skippedTestCalls'],
    ['Assertionless test files', 'assertionlessTests'],
    ['Orphaned snapshots', 'orphanedSnapshots'],
    ['Tracked junk files', 'trackedJunkFiles'],
    ['Broken local scripts', 'brokenLocalScripts'],
    ['Large commented code blocks', 'commentedCodeBlocks'],
  ];

  const lines = [
    '# Code prune before/after delta',
    '',
    '| Metric | Before | After | Delta |',
    '|---|---:|---:|---:|',
  ];
  for (const [label, key] of rows) {
    const b = before.totals[key] ?? 0;
    const a = after.totals[key] ?? 0;
    const d = a - b;
    const deltaStr = d > 0 ? `+${d}` : String(d);
    lines.push(`| ${label} | ${b} | ${a} | ${deltaStr} |`);
  }
  return lines.join('\n') + '\n';
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(
    'Usage:\n' +
    '  node prune-scan.mjs [repoPath] [--json]\n' +
    '  node prune-scan.mjs --diff <before.json> <after.json>\n'
  );
  process.exit(0);
}

const diffIdx = args.indexOf('--diff');
if (diffIdx !== -1) {
  const beforePath = args[diffIdx + 1];
  const afterPath = args[diffIdx + 2];
  if (!beforePath || !afterPath) {
    process.stderr.write('Error: --diff requires <before.json> and <after.json>\n');
    process.exit(1);
  }
  process.stdout.write(formatDiff(beforePath, afterPath));
  process.exit(0);
}

const asJson = args.includes('--json');
const repoArg = args.find((a) => !a.startsWith('-')) || '.';
const result = scanRepo(repoArg);
process.stdout.write(asJson ? JSON.stringify(result, null, 2) + '\n' : formatReport(result));
