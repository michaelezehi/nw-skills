#!/usr/bin/env node
// One entry point for the fasta skill. Run with no arguments for help.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { VERSION, ensureTool, runTool } from './lib/tool.mjs';
import { scanProject } from './lib/leads.mjs';
import { describe } from './lib/evidence.mjs';
import { build } from './lib/report.mjs';

const HELP = `fasta: measure a project with Fast Anything ${VERSION} and write a report

  start <project> [name]        make a run folder and print its path
  leads <run> [folder ...]      list costly patterns in the source
  save <run> <name> [--in <folder>] <command>
                                run a Fast Anything command and keep its JSON
  tool <command>                run Fast Anything directly in this folder
  build <run>                   turn report.json into report.html
  setup                         install the pinned tool`;

const fail = (message) => {
  console.error(`fasta: ${message}`);
  process.exit(1);
};
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' }).stdout?.trim() ?? '';
const config = (run) => {
  const file = path.join(path.resolve(run ?? ''), 'run.json');
  if (!run || !fs.existsSync(file)) fail('give the run folder that "start" printed');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};

function start([project, name]) {
  const root = path.resolve(project ?? '.');
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) fail(`no folder at ${root}`);
  const top = git(root, 'rev-parse', '--show-toplevel') || root;
  const slug = (name ?? path.basename(root)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const day = new Date().toLocaleDateString('en-CA');
  const base = path.join(process.env.FASTA_REPORTS ?? path.join(os.homedir(), '.claude/reports'), `fasta-${slug}-${day}`);
  let run = base;
  for (let n = 2; fs.existsSync(run); n++) run = `${base}-${n}`;
  for (const folder of ['evidence', 'patches', 'work']) fs.mkdirSync(path.join(run, folder), { recursive: true });
  const meta = {
    project: root,
    repo: top,
    name: name ?? path.basename(root),
    date: day,
    commit: git(root, 'rev-parse', '--short', 'HEAD'),
    dirty: Boolean(git(root, 'status', '--porcelain', '--untracked-files=no')),
    node: process.version,
    machine: `${os.cpus()[0]?.model ?? os.arch()}, ${Math.round(os.totalmem() / 2 ** 30)} GB`,
    tool: VERSION,
  };
  fs.writeFileSync(path.join(run, 'run.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(run);
}

function save([run, name, ...args]) {
  const meta = config(run);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name ?? '')) fail('name the result with lowercase letters, digits and hyphens');
  const cwd = args[0] === '--in' ? path.resolve(args.splice(0, 2)[1] ?? '') : meta.project;
  if (!fs.existsSync(cwd)) fail(`no folder at ${cwd}`);
  if (!args.length) fail('add the Fast Anything command to run');
  if (['apply', 'undo'].includes(args[0]) && !process.env.FASTA_ALLOW_APPLY) {
    fail(`"${args[0]}" edits the project. Ask first, then set FASTA_ALLOW_APPLY=1`);
  }
  // --json has to sit before "--", or it is passed to the measured program.
  const out = runTool([args[0], '--json', ...args.slice(1)], cwd);
  let data;
  try {
    data = JSON.parse(out.stdout);
  } catch {
    fail(`no JSON came back (exit ${out.status}).\n${(out.stderr || out.stdout).slice(0, 1500)}`);
  }
  if (data.error) fail(`${data.error.message}${data.hint ? `\n${data.hint}` : ''}`);
  const file = path.join(run, 'evidence', `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  if (typeof data.diff === 'string' && data.diff) {
    fs.writeFileSync(path.join(run, 'patches', `${name}.patch`), data.diff);
  }
  console.log(describe(data).join('\n'));
  console.log(`saved evidence/${name}.json (exit ${out.status})`);
}

function leads([run, ...folders]) {
  const meta = config(run);
  const found = scanProject(meta.project, folders);
  fs.writeFileSync(path.join(run, 'leads.json'), JSON.stringify(found));
  const { files, functions, signals, byFolder } = found.summary;
  console.log(`${functions} functions in ${files} files, ${found.items.length} kept, ${signals.total} patterns`);
  for (const [kind, n] of Object.entries(signals.byKind)) console.log(`  ${String(n).padStart(5)}  ${kind}`);
  console.log('by folder: ' + Object.entries(byFolder).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', '));
  console.log('\nstrongest leads (source reading only, nothing measured yet)');
  for (const item of found.items.slice(0, 20)) {
    console.log(`  ${item.file}:${item.line} ${item.name}  ${[...new Set(item.signals.map((s) => s[0]))].join(', ')}`);
  }
  console.log('saved leads.json');
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'start') start(rest);
  else if (command === 'save') save(rest);
  else if (command === 'leads') leads(rest);
  else if (command === 'build') {
    config(rest[0]);
    build(path.resolve(rest[0]));
  } else if (command === 'setup') console.log(ensureTool());
  else if (command === 'tool') {
    const out = runTool(rest, process.cwd(), 'inherit');
    process.exitCode = out.status ?? 1;
  } else console.log(HELP);
} catch (error) {
  fail(error.message);
}
