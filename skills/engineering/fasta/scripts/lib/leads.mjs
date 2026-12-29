// Reads source and lists patterns that often cost time. These are leads to test, never findings.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fromTool } from './tool.mjs';

const SKIP =
  /(^|\/)(node_modules|vendor|dist|build|out|coverage|_generated|generated|__tests__|__mocks__|__evals__|__fixtures__|fixtures|tests?|e2e|storybook-static|\.next|venv|\.venv|migrations)\/|\.(test|spec|stories|d|min|bundle|config)\.[cm]?[jt]sx?$|(^|\/)(test_[^/]+|[^/]+_test|conftest)\.py$/;
const JS = /\.[cm]?[jt]sx?$/;
const UPKEEP =
  /(^|\/)(_admin|admin_scripts|scripts?|seeds?|seeding|tools?|bin|backfills?|sandbox|demos?|examples?|prototypes?|_?r&d|rnd|management\/commands)\/|(^|\/)_?(seed|migrat|backfill|repair|reset)[^/]*$|_(seed|migrate|backfill)[^/]*$/;
const WEIGHT = {
  'Query inside a loop': 5,
  'Request inside a loop': 5,
  'Reads a whole table': 5,
  'Filters after reading': 4,
  'Copies a growing list': 4,
  'Rebuilds a formatter in a loop': 3,
  'Clones with JSON in a loop': 3,
  'Sorts inside a loop': 3,
  'Waits one by one': 2,
  'Blocks on disk or shell': 2,
  'Loops over a table row by row': 3,
  'Searches a list inside a loop': 1,
};
const LOOPS = new Set(['ForStatement', 'ForOfStatement', 'ForInStatement', 'WhileStatement', 'DoWhileStatement']);
const EACH = new Set(['map', 'forEach', 'filter', 'reduce', 'flatMap', 'some', 'every', 'reduceRight']);
const FUNCS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const PRISMA = /^(findMany|findFirst|findUnique|findFirstOrThrow|findUniqueOrThrow|create|createMany|update|updateMany|upsert|delete|deleteMany|count|aggregate|groupBy)$/;
const NARROW = /^(eq|in|match|limit|range|single|maybeSingle|gt|gte|lt|lte|contains|or|filter|textSearch|take|where|first|unique|paginate|get)$/;

export function parseOptions(file) {
  const plugins = ['decorators-legacy', 'explicitResourceManagement'];
  if (/\.[cm]?tsx?$/.test(file)) plugins.push('typescript');
  if (!/\.[cm]?ts$/.test(file)) plugins.push('jsx');
  return { sourceType: 'unambiguous', errorRecovery: true, allowReturnOutsideFunction: true, plugins };
}

/** Unwind a.b(x).c(y) into its names and the calls along the way. */
function chain(node) {
  const names = [];
  const calls = [];
  let n = node;
  for (;;) {
    if (n.type === 'CallExpression' || n.type === 'OptionalCallExpression') {
      calls.unshift(n);
      n = n.callee;
    } else if (n.type === 'MemberExpression' || n.type === 'OptionalMemberExpression') {
      names.unshift(n.computed ? '[]' : (n.property.name ?? ''));
      n = n.object;
    } else if (n.type === 'TSNonNullExpression' || n.type === 'TSAsExpression' || n.type === 'AwaitExpression') {
      n = n.expression ?? n.argument;
    } else break;
  }
  names.unshift(n.type === 'Identifier' ? n.name : n.type === 'ThisExpression' ? 'this' : '');
  return { names, calls };
}
const bare = (n) => (n?.type?.startsWith('TS') && n.expression ? bare(n.expression) : n);
const text = (node) => {
  const n = bare(node);
  return n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.raw).join(' ? ') : '';
};
const has = (obj, key) => obj?.type === 'ObjectExpression' && obj.properties.some((p) => p.key?.name === key);
const wholeSql = (sql) => /\bselect\b[\s\S]*\bfrom\b/i.test(sql) && !/\b(where|limit|join|count\s*\()\b/i.test(sql);

/** Say what a call touches: { type: 'data' | 'http' | 'disk', all } or null. */
export function touch(node) {
  const { names, calls } = chain(node);
  const last = names.at(-1);
  const dotted = names.join('.');
  if (names[0] === 'fetch' && names.length === 1) return { type: 'http' };
  if (/^(axios|got|ky|ofetch|superagent)$/.test(names[0])) return { type: 'http' };
  if (/^(read|write|append|copy|unlink|mkdir|readdir|stat|exists|exec|execFile|spawn)\w*Sync$/.test(last)) return { type: 'disk' };
  // Convex
  const q = names.findIndex((n, i) => n === 'query' && names[i - 1] === 'db');
  if (q > 0 && text(calls[0]?.arguments[0])) {
    const rest = names.slice(q + 1);
    if (!rest.some((n) => /^(collect|first|unique|take|paginate)$/.test(n))) return { type: 'data' };
    const indexed = rest.some((n) => /^with(Search)?Index$/.test(n));
    return { type: 'data', all: last === 'collect' && !indexed && !rest.includes('filter'), late: rest.includes('filter') && !indexed };
  }
  if (names.at(-2) === 'db' && /^(get|insert|patch|replace|delete)$/.test(last)) return { type: 'data' };
  // Prisma and Drizzle relational queries
  if (names.length >= 3 && PRISMA.test(last) && /^(prisma|db|tx|this|client|ctx)$/i.test(names[0])) {
    const arg = calls.at(-1).arguments[0];
    const open = !arg || (arg.type === 'ObjectExpression' && !has(arg, 'where') && !has(arg, 'take') && !has(arg, 'limit'));
    return { type: 'data', all: last === 'findMany' && open };
  }
  // Drizzle and Supabase builders
  const from = names.indexOf('from');
  if (names.includes('select') && from > 0) return { type: 'data', all: !names.some((n) => NARROW.test(n)) };
  if (/^(db|tx)$/.test(names[0]) && /^(insert|update|delete)$/.test(names[1])) return { type: 'data' };
  // Mongoose and the Mongo driver. An array's find takes a function, so an object argument is the tell.
  const find = names.indexOf('find');
  if (find > 0 && calls.length) {
    const call = calls.find((c) => c.callee.property?.name === 'find');
    const arg = call?.arguments[0];
    if (/^[A-Z]/.test(names[0]) && (!arg || arg.type === 'ObjectExpression')) {
      return { type: 'data', all: (!arg || !arg.properties.length) && !names.includes('limit') };
    }
  }
  if (/^(findOne|findById|findOneAndUpdate|insertOne|insertMany|updateOne|deleteOne)$/.test(last)) return { type: 'data' };
  // Raw SQL
  if (/^(query|execute|raw|unsafe|\$queryRawUnsafe|prepare)$/.test(last) && names.length > 1) {
    const sql = text(calls.at(-1).arguments[0]);
    if (/\b(select|insert|update|delete)\b/i.test(sql)) return { type: 'data', all: wholeSql(sql) };
  }
  return dotted.endsWith('.rpc') && names[0] !== 'this' ? { type: 'data' } : null;
}

function kindOf(name, file, callee, server) {
  if (callee && /^(internal)?(query|mutation|action)$|^httpAction$|^internal(Query|Mutation|Action)$/i.test(callee)) return callee;
  if (/(^|\/)route\.[jt]sx?$/.test(file) && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(name)) return 'route';
  if (/^use[A-Z]/.test(name)) return 'hook';
  if (/^[A-Z]/.test(name) && /x$/.test(file)) return 'component';
  if (server) return 'server action';
  return name.includes('.') ? 'method' : 'function';
}

/** Scan one JS or TS file. Exported so the tests can feed it snippets. */
export function scanSource(source, file, parse) {
  const ast = parse(source, parseOptions(file));
  const units = [];
  const uses = [];
  const server = ast.program.directives?.some((d) => d.value.value === 'use server');
  const inner = new Set();

  const open = (name, node, callee) => {
    const unit = { name, kind: kindOf(name, file, callee, server), file, line: node.loc.start.line, signals: [], data: 0, http: 0 };
    units.push(unit);
    return unit;
  };
  const flag = (unit, label, node) => {
    const line = node.loc.start.line;
    if (unit && !unit.signals.some((s) => s[0] === label && s[1] === line)) unit.signals.push([label, line]);
  };
  const handler = (n) =>
    n?.type === 'CallExpression' &&
    n.arguments.some((a) => FUNCS.has(a.type) || (a.type === 'ObjectExpression' && a.properties.some((p) => p.type === 'ObjectMethod' || FUNCS.has(p.value?.type))));

  // state: the enclosing unit, how deep in loops we are, and the running value of a reduce callback.
  function walk(node, s) {
    if (!node || typeof node.type !== 'string') return;
    let next = s;
    if (!s.unit) {
      if (node.type === 'FunctionDeclaration') next = { ...s, unit: open(node.id?.name ?? 'default', node) };
      else if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier') {
        const init = node.init?.type?.startsWith('TS') ? node.init.expression : node.init;
        if (FUNCS.has(init?.type)) next = { ...s, unit: open(node.id.name, node) };
        else if (handler(init)) next = { ...s, unit: open(node.id.name, node, chain(init).names.at(-1)) };
        else if (init?.type === 'ObjectExpression') next = { ...s, owner: node.id.name };
      } else if (node.type === 'ClassDeclaration') next = { ...s, owner: node.id?.name ?? 'default' };
      else if (/^(ClassMethod|ObjectMethod|ClassPrivateMethod)$/.test(node.type) || (/^(ClassProperty|ObjectProperty)$/.test(node.type) && FUNCS.has(node.value?.type))) {
        const key = node.key.name ?? node.key.value ?? node.key.id?.name ?? 'computed';
        next = { ...s, unit: open(s.owner ? `${s.owner}.${key}` : String(key), node) };
      } else if (node.type === 'ExportDefaultDeclaration' && FUNCS.has(node.declaration.type) && !node.declaration.id) {
        next = { ...s, unit: open('default', node) };
      }
    }
    const { unit } = next;

    if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier') uses.push([node.name.name, node.loc.start.line]);
    if (node.type === 'MemberExpression' && !inner.has(node)) {
      const { names } = chain(node);
      if (/^(api|internal|anyApi)$/.test(names[0]) && names.length > 2) {
        uses.push([`${names.slice(1, -1).join('/')}:${names.at(-1)}`, node.loc.start.line]);
        for (let n = node.object; n?.type === 'MemberExpression'; n = n.object) inner.add(n);
      }
    }
    if (node.type === 'NewExpression' && s.loop) {
      const { names } = chain(node.callee);
      if (names[0] === 'Intl' || (names[0] === 'RegExp' && names.length === 1)) flag(unit, 'Rebuilds a formatter in a loop', node);
    }
    if (node.type === 'AssignmentExpression' && s.loop && node.left.type === 'Identifier') {
      const spread = (node.right.elements ?? node.right.properties)?.some((e) => e?.type === 'SpreadElement' && e.argument.name === node.left.name);
      if (spread) flag(unit, 'Copies a growing list', node);
    }
    if (/^(ArrayExpression|ObjectExpression)$/.test(node.type) && s.acc) {
      if ((node.elements ?? node.properties).some((e) => e?.type === 'SpreadElement' && e.argument.name === s.acc)) flag(unit, 'Copies a growing list', node);
    }
    if (node.type === 'TaggedTemplateExpression') {
      const tag = chain(node.tag).names.at(-1);
      const sql = text(node.quasi);
      if (/^(sql|\$queryRaw|\$executeRaw)$/.test(tag) && /\b(select|insert|update|delete)\b/i.test(sql) && unit) {
        unit.data++;
        if (s.loop) flag(unit, 'Query inside a loop', node);
        if (wholeSql(sql)) flag(unit, 'Reads a whole table', node);
      }
    }

    const isCall = node.type === 'CallExpression' || node.type === 'OptionalCallExpression';
    if (isCall) {
      const { names, calls } = chain(node);
      const last = names.at(-1);
      if (names.length === 1 && names[0]) uses.push([names[0], node.loc.start.line]);
      if (!inner.has(node)) {
        for (const c of calls) if (c !== node) inner.add(c);
        const t = touch(node);
        if (t && unit) {
          if (t.type === 'disk') {
            if (!UPKEEP.test(file)) flag(unit, 'Blocks on disk or shell', node);
          } else {
            unit[t.type]++;
            if (s.loop) flag(unit, t.type === 'http' ? 'Request inside a loop' : 'Query inside a loop', node);
            if (t.all) flag(unit, 'Reads a whole table', node);
            if (t.late) flag(unit, 'Filters after reading', node);
          }
        } else if (s.loop && names.length > 1) {
          if (/^toLocale(Date|Time)?String$/.test(last)) flag(unit, 'Rebuilds a formatter in a loop', node);
          else if (/^(sort|toSorted)$/.test(last)) flag(unit, 'Sorts inside a loop', node);
          else if (/^(includes|indexOf|find|findIndex|filter|some)$/.test(last) && node.callee.object.type !== 'StringLiteral') flag(unit, 'Searches a list inside a loop', node);
          else if (names[0] === 'JSON' && last === 'parse' && chainIs(node.arguments[0], 'JSON.stringify')) flag(unit, 'Clones with JSON in a loop', node);
        }
      }
    }
    if (node.type === 'AwaitExpression' && s.serial && /CallExpression$/.test(node.argument.type) && !touch(node.argument)) flag(unit, 'Waits one by one', node);

    const loops = LOOPS.has(node.type);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'typeAnnotation' || key.endsWith('Comments')) continue;
      const value = node[key];
      const list = Array.isArray(value) ? value : [value];
      for (const child of list) {
        if (!child || typeof child.type !== 'string') continue;
        let state = next;
        // The list a for...of walks is read once, so it sits outside the loop.
        if (loops && key !== 'right' && key !== 'init') state = { ...next, loop: true, serial: true, acc: null };
        else if (isCall && key === 'arguments' && FUNCS.has(child.type)) {
          const method = node.callee.property?.name;
          if (EACH.has(method)) state = { ...next, loop: true, serial: false, acc: /^reduce/.test(method) ? child.params[0]?.name : null };
          else state = { ...next, serial: false };
        } else if (FUNCS.has(child.type) && s.unit) state = { ...next, serial: false };
        walk(child, state);
      }
    }
  }
  walk(ast.program, { unit: null, owner: null, loop: false, serial: false, acc: null });
  return { units, uses };
}
const chainIs = (node, dotted) => Boolean(node && /CallExpression$/.test(node.type) && chain(node).names.join('.') === dotted);

/** For folders that are not Git repositories. Hidden and skipped folders are never opened. */
function walkFolder(root, folder) {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith('.') || SKIP.test(`${file}/`) ? [] : walkFolder(root, file);
    return entry.isFile() ? [file] : [];
  });
}
function listFiles(root, folders) {
  const out = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...(folders.length ? folders : ['.'])], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const files = out.status === 0 ? out.stdout.split('\0') : (folders.length ? folders : ['.']).flatMap((f) => walkFolder(root, f));
  return [...new Set(files)].filter((f) => f && !SKIP.test(f) && (JS.test(f) || f.endsWith('.py')));
}

export function scanProject(root, folders = []) {
  const { parse } = fromTool('@babel/parser');
  const files = listFiles(root, folders);
  const units = [];
  const uses = new Map();
  const skipped = [];
  const use = (key, at) => (uses.get(key) ?? uses.set(key, []).get(key)).push(at);
  for (const file of files.filter((f) => JS.test(f))) {
    try {
      const full = path.join(root, file);
      if (fs.statSync(full).size > 1.5e6) throw new Error('larger than 1.5 MB');
      const found = scanSource(fs.readFileSync(full, 'utf8'), file, parse);
      units.push(...found.units);
      for (const [key, line] of found.uses) use(key, [file, line]);
    } catch (error) {
      skipped.push([file, String(error.message).split('\n')[0]]);
    }
  }
  const python = files.filter((f) => f.endsWith('.py'));
  if (python.length) {
    const script = fileURLToPath(new URL('./leads.py', import.meta.url));
    const out = spawnSync('python3', ['-I', script, root], { input: JSON.stringify(python), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (out.status === 0) {
      const found = JSON.parse(out.stdout);
      units.push(...found.units);
      for (const [key, file, line] of found.uses) use(key, [file, line]);
      skipped.push(...found.skipped);
    } else skipped.push([`${python.length} Python files`, out.stderr?.split('\n').at(-2) ?? 'python3 not found']);
  }

  const names = new Map();
  for (const u of units) names.set(u.name, (names.get(u.name) ?? 0) + 1);
  const byKind = {};
  const byFolder = {};
  for (const u of units) {
    const routed = u.file.match(/(?:^|\/)convex\/(.+)\.[jt]sx?$/)?.[1];
    // A shared name could be any of several functions, so only a unique one gets callers.
    const plain = names.get(u.name) === 1 && u.name.length > 3 ? (uses.get(u.name) ?? []) : [];
    const refs = [...(routed ? (uses.get(`${routed}:${u.name}`) ?? []) : []), ...plain];
    u.uses = refs.length;
    u.refs = refs.slice(0, 12);
    u.upkeep = UPKEEP.test(u.file);
    // Two hits of one pattern count, more do not, so long functions cannot win on length alone.
    const hits = {};
    for (const [label] of u.signals) hits[label] = (hits[label] ?? 0) + 1;
    const score = Object.entries(hits).reduce((sum, [label, n]) => sum + WEIGHT[label] * Math.min(n, 2), 0);
    u.weight = Number((score * (u.upkeep ? 0.2 : 1) * (1 + Math.min(refs.length, 10) / 10)).toFixed(1));
    for (const [label] of u.signals) byKind[label] = (byKind[label] ?? 0) + 1;
    if (u.signals.length) {
      const folder = u.file.split('/').slice(0, 2).join('/');
      byFolder[folder] = (byFolder[folder] ?? 0) + u.signals.length;
    }
  }
  const kept = units.filter((u) => u.signals.length || u.data || u.http || !/^(function|method|component|hook)$/.test(u.kind));
  kept.sort((a, b) => b.weight - a.weight || a.file.localeCompare(b.file) || a.line - b.line);
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));
  return {
    summary: {
      files: files.length - skipped.length,
      functions: units.length,
      kept: Math.min(kept.length, 6000),
      dropped: Math.max(0, kept.length - 6000),
      signals: { total: Object.values(byKind).reduce((a, b) => a + b, 0), byKind: sorted(byKind) },
      byFolder: sorted(byFolder),
      skipped,
    },
    items: kept.slice(0, 6000),
  };
}
