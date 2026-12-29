// node --test ~/.claude/skills/fasta/tests/fasta.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { cleanEnv, fromTool } from '../scripts/lib/tool.mjs';
import { scanSource } from '../scripts/lib/leads.mjs';
import { leak, show, trial } from '../scripts/lib/evidence.mjs';
import { contrast, readable } from '../scripts/lib/render.mjs';
import { build } from '../scripts/lib/report.mjs';

const { parse } = fromTool('@babel/parser');
const labels = (code, file = 'src/a.ts') => scanSource(code, file, parse).units.flatMap((u) => u.signals.map((s) => s[0]));

test('finds costly patterns', () => {
  const cases = {
    'Reads a whole table': [
      "export const a = query({ handler: async (ctx) => ctx.db.query('users' as any).collect() })",
      'async function a() { return prisma.user.findMany() }',
      "async function a() { return supabase.from('users').select('*') }",
      'async function a() { return db.select().from(users) }',
      "async function a() { return pool.query('SELECT * FROM users') }",
      'async function a() { return User.find({}) }',
    ],
    'Query inside a loop': ['async function a(ids) { for (const id of ids) await prisma.user.findUnique({ where: { id } }) }', 'const a = (ctx, ids) => Promise.all(ids.map((id) => ctx.db.get(id)))'],
    'Request inside a loop': ['async function a(us) { for (const u of us) await fetch(u) }'],
    'Copies a growing list': ['const a = (xs) => xs.reduce((acc, x) => [...acc, x], [])', 'function a(xs) { let o = []; for (const x of xs) o = [...o, x]; return o }'],
    'Rebuilds a formatter in a loop': ["const a = (xs) => xs.map((x) => x.toLocaleDateString('en-GB'))"],
    'Waits one by one': ['async function a(xs) { for (const x of xs) await work(x) }'],
    'Filters after reading': ["const a = (ctx) => ctx.db.query('t').filter((q) => q.eq(q.field('x'), 1)).collect()"],
  };
  for (const [label, codes] of Object.entries(cases)) for (const code of codes) assert.ok(labels(code).includes(label), `${label}: ${code}`);
});

test('leaves cheap code alone', () => {
  for (const code of [
    "const a = (ctx) => ctx.db.query('t').withIndex('by_x', (q) => q.eq('x', 1)).collect()",
    'async function a() { return prisma.user.findMany({ take: 20 }) }',
    "async function a() { return supabase.from('users').select('*').eq('id', 1) }",
    'async function a(xs) { for (const x of await load(xs)) use(x) }',
    'const a = (xs) => xs.find((x) => x.id === 1)',
    "async function a() { return pool.query('SELECT * FROM users WHERE id = 1') }",
  ]) assert.deepEqual(labels(code), [], code);
});

test('keeps secrets out of workloads', () => {
  const env = cleanEnv({ PATH: '/bin', HOME: '/h', OPENAI_API_KEY: 'x', DATABASE_URL: 'x', GH_TOKEN: 'x', NODE_ENV: 'test' });
  assert.deepEqual(Object.keys(env), ['PATH', 'HOME', 'NODE_ENV']);
});

test('shows units people use', () => {
  assert.equal(show(0.0846, 'seconds'), '84.6 ms');
  assert.equal(show(0.065, 'seconds'), '65.0 ms');
  assert.equal(show(8666046, 'bytes'), '8.26 MiB');
  assert.equal(show(302, 'bytes'), '302 B');
  assert.equal(show(null, 'bytes'), 'not measured');
});

test('darkens a brand colour until white text is readable', () => {
  for (const hex of ['#fde047', '#00b894', '#1240e0']) assert.ok(contrast(readable(hex), '#ffffff') >= 5);
  assert.equal(readable('#1240e0'), '#1240e0');
});

const samples = (v) => ({ base: [v, v * 1.01, v * 0.99], control: [v, v, v], trial: [v / 2, v / 2, v / 2] });
const evidence = (status = 'keep') => ({
  session: 's1',
  winner: status === 'keep' ? 'a1' : null,
  attempts: [{ id: 'a1', focus: { file: 'a.mjs', name: 'work' }, objective: { goal: 'speed' }, result: { status, reason: 'because', checks: ['test'], timing: { goal: 'speed', before: 0.2, after: 0.1, low: 1.9, high: 2.1, noise: 0.02, minGain: 0.03, samples: samples(0.2), resources: { memory: { unit: 'bytes', before: 2e6, after: 1e6, low: 1.9, high: 2.1, noise: 0.01, samples: samples(2e6) }, gpu: null } } } }],
});
const spec = () => ({
  headline: 'The report does its work twice',
  summary: 'One change halves the time.',
  changes: [{ area: 'Report', title: 'Do it once', plain: 'It repeats itself.', change: 'Keep the first result.', files: ['a.mjs:1'], measures: [{ from: 'evidence/t.json' }, { label: 'Rows read', before: 400, after: 100, unit: 'rows', source: 'evidence/rows.txt' }] }],
});
function run(s, status, data = evidence(status)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fasta-test-'));
  fs.mkdirSync(path.join(dir, 'evidence'));
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ name: 'demo', date: '2026-01-02', commit: 'abc1234', node: 'v24.1.0', machine: 'test', tool: '4.0.1' }));
  fs.writeFileSync(path.join(dir, 'evidence/t.json'), JSON.stringify(data));
  fs.writeFileSync(path.join(dir, 'evidence/rows.txt'), 'rows now 400, changed 100, lost 0');
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(s));
  const log = console.log;
  console.log = () => {};
  try {
    return fs.readFileSync(build(dir), 'utf8');
  } finally {
    console.log = log;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('builds one file with nothing loaded from the network', () => {
  const html = run(spec());
  assert.match(html, /50% less time/);
  assert.match(html, /75% less/);
  assert.doesNotMatch(html, /@@|(src|href)="https?:/);
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('says so when a change made something worse', () => {
  const worse = evidence();
  Object.assign(worse.attempts[0].result.timing.resources.memory, { before: 1e6, after: 1.1e6, low: 0.9, high: 0.93 });
  const html = run(spec(), 'keep', worse);
  assert.match(html, /10% more memory/);
  assert.match(html, /1\.08 to 1\.11 times worse/);
});

test('words a result of zero', () => {
  const s = spec();
  s.changes[0].measures[1] = { label: 'Rows lost', before: 100, after: 0, none: 'No rows lost', source: 'evidence/rows.txt' };
  assert.match(run(s), /No rows lost/);
});

test('refuses numbers and claims the evidence does not hold', () => {
  const typed = spec();
  typed.changes[0].measures[1].after = 90;
  assert.throws(() => run(typed), /90 is not in evidence\/rows.txt/);
  assert.throws(() => run(spec(), 'inconclusive'), /Move it to "left"/);
  const outside = spec();
  outside.changes[0].measures[0].from = '../../etc/hosts';
  assert.throws(() => run(outside), /no file/);
});

test('refuses copy that reads like a machine wrote it', () => {
  for (const [text, reason] of [['Fast \u2014 now', /long dash/], ['A robust fix', /stock word/], ['Not just fast', /not just/], ['The AI part', /says "AI"/], ['fast - now', /hyphen as a dash/]]) {
    assert.throws(() => run({ ...spec(), summary: text }), reason, text);
  }
});

test('escapes text from the project', () => {
  const s = spec();
  s.changes[0].title = '<img src=x onerror=alert(1)>';
  assert.doesNotMatch(run(s), /<img/);
});

test('reads verdicts and leaks', () => {
  assert.equal(trial(evidence()).verdict, 'verified');
  assert.equal(trial(evidence('discard')).verdict, 'rejected');
  const l = leak({ leaks: { status: 'growth', growthBytes: 10, bytesPerCall: 1, callsPerBatch: 8, passes: [{ checkpoints: [{ bytes: 1 }, { bytes: 2 }] }] } });
  assert.deepEqual(l.lines, [[1, 2]]);
});
