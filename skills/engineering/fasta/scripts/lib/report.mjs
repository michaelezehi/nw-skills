// Checks report.json against the saved evidence, then writes one self-contained HTML file.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { NAMES, change, changeBand, contrast, dataTable, esc, gains, index, left, memory, method, prose, range, readable, spend, watch } from './render.mjs';
import { autoTable, leak, show, trial } from './evidence.mjs';

const ASSETS = new URL('../../assets/', import.meta.url);
const asset = (name, as = 'utf8') => fs.readFileSync(new URL(name, ASSETS), as);

const THEMES = { cobalt: '#1240e0', forest: '#0d7a52', clay: '#b93c0b', teal: '#0f766e', rose: '#be185d', ink: '#1f2a44', plum: '#6d28d9' };
const AUTO = ['cobalt', 'forest', 'clay', 'teal', 'rose'];

const BANNED =
  /\b(additionally|delv(?:e|es|ing)|leverag(?:e|es|ing)|utili[sz](?:e|es|ing)|pivotal|seamless(?:ly)?|robust|showcas(?:e|es|ing)|foster(?:s|ing)?|crucial(?:ly)?|enhanc(?:e|es|ed|ing)|comprehensive|vibrant|testament|intricate|meticulous(?:ly)?|groundbreaking|game.chang\w+|blazing(?:ly)?|lightning.fast)\b/i;
const RULES = [
  [/[\u2013\u2014]/, 'has a long dash. Use a period or a comma'],
  [/\s-\s/, 'uses a hyphen as a dash. Use a period or a comma'],
  [/[\u2018\u2019\u201c\u201d]/, 'has curly quotes. Use straight ones'],
  [/\p{Extended_Pictographic}/u, 'has an emoji'],
  [/\bAI\b/, 'says "AI". Say what the code does'],
  [/\bnot (just|only|merely)\b/i, 'uses "not just X, but Y". Say the point directly'],
  [BANNED, 'uses a stock word'],
];

/** Every string a person wrote, with its place in the file. */
function* written(value, at = '') {
  const skip = /(^|\.)(id|color|from|trial|metric|unit|source|patch|url|commands|files|commit)(\.|\[|$)/;
  if (typeof value === 'string') {
    if (!skip.test(at)) yield [at, value];
  } else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* written(v, `${at}[${i}]`);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* written(v, at ? `${at}.${k}` : k);
}
const numbersIn = (s) => (s.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

export function build(run) {
  const meta = JSON.parse(fs.readFileSync(path.join(run, 'run.json'), 'utf8'));
  const specFile = path.join(run, 'report.json');
  if (!fs.existsSync(specFile)) throw new Error('write report.json first. references/report.md shows the shape');
  const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
  const problems = [];
  const bad = (at, message) => problems.push(`${at}: ${message}`);
  const cache = new Map();

  // Evidence files must sit inside the run folder.
  const file = (name, at) => {
    const full = path.resolve(run, name ?? '');
    if (!name || !full.startsWith(run + path.sep) || !fs.existsSync(full)) return void bad(at, `no file "${name}" in the run folder`);
    if (!cache.has(full)) cache.set(full, fs.readFileSync(full, 'utf8'));
    return cache.get(full);
  };
  const tryRead = (at, fn) => {
    try {
      return fn();
    } catch (error) {
      bad(at, error.message);
    }
  };
  const need = (obj, at, ...keys) => {
    for (const k of keys) if (!obj?.[k] || (Array.isArray(obj[k]) && !obj[k].length)) bad(`${at}.${k}`, 'is missing');
  };
  const inSource = (values, source, at) => {
    const body = file(source, `${at}.source`);
    if (body == null) return;
    const known = new Set(numbersIn(body));
    for (const v of values) if (!known.has(Number(v))) bad(at, `${v} is not in ${source}. Copy the raw number from the evidence`);
  };

  // Colours belong to an area of the project and stay with it through the page.
  const slots = new Map();
  const slot = (area) => {
    if (!area) return 0;
    if (!slots.has(area)) slots.set(area, slots.size + 1);
    return slots.get(area) > 8 ? 0 : slots.get(area);
  };

  need(spec, 'report', 'headline', 'summary');
  const measure = (m, at) => {
    if (m.from) {
      const body = file(m.from, `${at}.from`);
      const t = body && tryRead(at, () => trial(JSON.parse(body), m.trial));
      if (!t) return null;
      const metric = m.metric ?? { speed: 'time', balanced: 'time' }[t.goal] ?? t.goal;
      const found = t.metrics[metric];
      if (!found) return void bad(at, `trial ${t.id} has no reading for ${metric}`);
      return { ...found, metric, noun: m.noun, none: m.none, label: m.label ?? NAMES[metric] ?? metric, trial: t };
    }
    need(m, at, 'label', 'source');
    if (!(m.before > 0) || !(m.after >= 0)) return void bad(at, 'needs "from", or numbers for before and after');
    inSource([m.before, m.after], m.source, at);
    return { ...m, typed: true };
  };

  if (spec.spend) {
    const s = spec.spend;
    need(s, 'spend', 'title', 'items', 'source');
    if (s.items?.length > 9) bad('spend.items', 'shows at most 8 parts. Fold the rest into one marked "other": true');
    s.items = (s.items ?? []).map((i) => ({ ...i, slot: i.other ? 0 : slot(i.area ?? i.name) }));
    inSource(s.items.map((i) => i.value), s.source, 'spend.items');
    if (s.whatif) {
      const part = s.items.find((i) => (i.area ?? i.name) === s.whatif.area);
      if (!part) bad('spend.whatif.area', 'does not match a part');
      else s.whatif.value = part.value;
      if (!(s.whatif.cut >= 0 && s.whatif.cut <= 1)) {
        const from = (spec.changes ?? []).find((c) => c.area === s.whatif.area)?.measures?.[s.whatif.measure ?? 0];
        const m = from && measure(from, 'spend.whatif');
        if (m) s.whatif.cut = 1 - m.after / m.before;
        else bad('spend.whatif', 'needs "cut", or a change in the same area to take it from');
      }
    }
  }

  const changes = (spec.changes ?? []).map((c, i) => {
    const at = `changes[${i}]`;
    need(c, at, 'title', 'area', 'plain', 'change', 'measures', 'files');
    const measures = (c.measures ?? []).map((m, j) => measure(m, `${at}.measures[${j}]`)).filter(Boolean);
    const proven = measures.find((m) => m.trial)?.trial;
    const verdict = proven?.verdict ?? (measures.some((m) => m.estimate) ? 'estimate' : 'counted');
    if (proven && verdict !== 'verified') bad(at, `trial ${proven.id} was ${verdict} (${proven.reason}). Move it to "left"`);
    for (const m of measures) if (m.trial && m.trial.verdict !== 'verified') bad(at, `${m.label} comes from a trial that was ${m.trial.verdict}`);
    const diff = c.patch ? file(c.patch, `${at}.patch`) : null;
    return { ...c, id: `change-${i + 1}`, slot: slot(c.area), measures, trial: proven, verdict, diff };
  });
  const leaks = (spec.memory ?? []).map((m, i) => {
    const at = `memory[${i}]`;
    need(m, at, 'title', 'area', 'plain', 'from');
    const body = file(m.from, `${at}.from`);
    const found = body && tryRead(at, () => leak(JSON.parse(body)));
    return found && { ...m, ...found, id: `memory-${i + 1}`, slot: slot(m.area) };
  }).filter(Boolean);
  const kept = (spec.left ?? []).map((l, i) => {
    const at = `left[${i}]`;
    need(l, at, 'title', 'plain');
    const m = l.from ? measure(l, at) : null;
    return { ...l, measure: m, verdict: m?.trial.verdict ?? 'counted' };
  });
  for (const [i, l] of kept.entries()) if (!l.from) bad(`left[${i}].from`, 'is missing. Name the evidence file of the trial');
  const tables = (spec.tables ?? []).map((t, i) => {
    const at = `tables[${i}]`;
    need(t, at, 'title');
    if (t.from) {
      const body = file(t.from, `${at}.from`);
      const auto = body && tryRead(at, () => autoTable(JSON.parse(body)));
      return { ...auto, ...t, id: `table-${i + 1}` };
    }
    need(t, at, 'columns', 'rows', 'source');
    inSource((t.rows ?? []).flat().filter((v) => typeof v === 'number'), t.source, at);
    return { ...t, id: `table-${i + 1}` };
  });
  for (const [i, w] of (spec.watch ?? []).entries()) need(w, `watch[${i}]`, 'title', 'plain', 'files');

  const figures = (spec.figures ?? []).map((f, i) => {
    const at = `figures[${i}]`;
    need(f, at, 'label');
    if (f.change == null) {
      need(f, at, 'value', 'source');
      inSource(numbersIn(String(f.value ?? '')), f.source, at);
      return f;
    }
    const m = changes[f.change - 1]?.measures[f.measure ?? 0];
    if (!m) return void bad(at, `there is no change ${f.change}`);
    return { label: f.label, value: f.show === 'percent' ? change(m) : range(m) };
  }).filter(Boolean);
  if (figures.length > 4) bad('figures', 'shows at most 4');
  for (const [i, f] of (spec.method?.figures ?? []).entries()) {
    need(f, `method.figures[${i}]`, 'label', 'value', 'source');
    inSource(numbersIn(String(f.value ?? '')), f.source, `method.figures[${i}]`);
  }

  // Writing checks, then a list of numbers in the prose that no evidence backs up.
  const known = new Set();
  for (const body of cache.values()) for (const n of numbersIn(body)) known.add(n);
  for (const c of [...changes, ...kept]) {
    for (const m of c.measures ?? [c.measure].filter(Boolean)) for (const n of numbersIn(`${range(m)} ${change(m)}`)) known.add(n);
  }
  for (const n of numbersIn(JSON.stringify(meta))) known.add(n);
  const loose = [];
  for (const [at, value] of written(spec)) {
    for (const [re, message] of RULES) if (re.test(value)) bad(at, `${message}: "${value.match(re)[0].trim()}"`);
    const odd = numbersIn(value.replace(/`[^`]*`/g, '')).filter((n) => n > 12 && !known.has(n));
    if (odd.length) loose.push(`${at}: ${odd.join(', ')}`);
  }
  if (problems.length) throw new Error(`report.json needs ${problems.length} fix${problems.length > 1 ? 'es' : ''}\n  ${problems.join('\n  ')}`);

  // Assemble
  const theme = (() => {
    const picked = THEMES[spec.color] ?? spec.color;
    if (/^#[0-9a-f]{6}$/i.test(picked ?? '')) return readable(picked);
    const sum = [...meta.name].reduce((n, ch) => (n * 31 + ch.codePointAt(0)) >>> 0, 7);
    return THEMES[AUTO[sum % AUTO.length]];
  })();
  const leadsFile = path.join(run, 'leads.json');
  const leads = spec.index !== false && fs.existsSync(leadsFile) ? JSON.parse(fs.readFileSync(leadsFile, 'utf8')) : null;
  meta.day = new Date(`${meta.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const passed = changes.length;
  const nav = [
    spec.spend && ['now', 'Today'],
    passed && ['gains', 'Gains'],
    ...leaks.map((l) => [l.id, 'Memory']).slice(0, 1),
    kept.length && ['left', 'Left alone'],
    spec.watch?.length && ['watch', 'Next'],
    leads && ['code', 'Search'],
    ['method', 'Method'],
  ].filter(Boolean);
  // Plain and tinted bands take turns, whichever sections a report has.
  let shade = false;
  const plain = (section) => {
    shade = !shade;
    return shade ? section : section.replace('class="band', 'class="band zone');
  };
  const hero = `<header class="band hero"><div class="in top"><div><h1>${prose(spec.headline)}</h1><p>${prose(spec.summary)}</p><nav>${nav.map(([id, name]) => `<a href="#${id}">${name}</a>`).join('')}</nav></div>${figures.length ? `<dl class="figs">${figures.map((f) => `<div><dt>${prose(f.label)}</dt><dd class="n">${esc(f.value)}</dd></div>`).join('')}</dl>` : ''}</div></header>`;
  const body = [
    hero,
    spec.spend ? plain(spend(spec.spend)) : '',
    passed ? plain(`<section class="band" id="gains"><div class="in"><h2>${['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][passed - 1] ?? passed} ${passed === 1 ? 'change' : 'changes'} passed the test</h2><p class="lead">Each colour stands for one part of the project and stays the same down the page.</p>${gains(changes)}<button type="button" id="open-all">Show all technical detail</button></div></section>`) : '',
    ...changes.map((c) => ((shade = false), changeBand(c))),
    ...leaks.map(memory),
    kept.length ? plain(left(kept)) : '',
    ...tables.map((t) => plain(dataTable(t))),
    spec.watch?.length ? plain(watch(spec.watch)) : '',
    leads ? plain(index(leads.summary)) : '',
  ].join('\n');
  const foot = plain(method(spec.method ?? {}, meta, body));

  const b64 = (name) => asset(name, 'base64');
  const items = leads ? zlib.gzipSync(JSON.stringify(leads.items.map((u) => [u.name, u.kind, u.file, u.line, u.signals, u.uses, u.refs, u.upkeep ? 1 : 0, u.data, u.http])), { level: 9 }).toString('base64') : '';
  const css = asset('report.css').replace('@@inter', b64('inter.woff2')).replace('@@space', b64('space.woff2')).replace('@@strip', theme);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(meta.name)}: ${esc(spec.headline)}</title><style>${css}</style></head><body>
${body}
${foot}
<div id="tip" role="status" hidden></div>
${items ? `<script type="application/octet-stream" id="items">${items}</script>\n` : ''}<script>${asset('report.js')}</script></body></html>
`;
  const out = path.join(run, 'report.html');
  fs.writeFileSync(out, html);
  console.log(`${out}\n${Math.round(html.length / 1024)} KB, ${passed} change${passed === 1 ? '' : 's'}, hero ${theme} (white text ${contrast(theme, '#ffffff').toFixed(1)} to 1)`);
  if (loose.length) console.log(`\ncheck these by hand, no evidence file holds them:\n  ${loose.join('\n  ')}`);
  return out;
}
export { show };
