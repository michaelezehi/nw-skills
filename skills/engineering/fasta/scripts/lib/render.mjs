// HTML pieces for the report. Each takes checked data and returns a string.
import { num, pct, show } from './evidence.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Prose may use `code` and nothing else. */
export const prose = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const p = (s, cls) => (s ? `<p${cls ? ` class="${cls}"` : ''}>${prose(s)}</p>` : '');
const paths = (files) => (files?.length ? `<p class="path">${files.map(esc).join('<br>')}</p>` : '');

// Validated for colour-blind readers in this order, on light and dark. Do not reorder.
export const HUES = [
  ['#257de0', '#338ced'],
  ['#f47230', '#e76624'],
  ['#00b894', '#00a888'],
  ['#f2a600', '#d28e05'],
  ['#ee7fac', '#e24d8b'],
  ['#008a17', '#0aac23'],
  ['#6a4ce2', '#9887ef'],
  ['#ec4647', '#eb6263'],
];
const channel = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** Darken a brand colour until white text on it is readable. */
export function readable(hex) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const join = () => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  while (contrast(join(), '#ffffff') < 5) [r, g, b] = [r * 0.94, g * 0.94, b * 0.94];
  return join();
}
const inkOn = (slot) => {
  if (!slot) return '#0c1020';
  const worst = (ink) => Math.min(...HUES[slot - 1].map((h) => contrast(h, ink)));
  return worst('#ffffff') >= worst('#0c1020') ? '#ffffff' : '#0c1020';
};

const ICON = {
  verified: '<path d="M3 8.5 6.5 12 13 4.5"/>',
  inconclusive: '<path d="M3 9c1.6-2.4 3.4-2.4 5-1s3.400 1.400 5-1"/>',
  rejected: '<path d="m4 4 8 8M12 4l-8 8"/>',
  estimate: '<path d="M3 6h10M3 10h10"/>',
  counted: '<path d="M4 3v10M8 3v10M12 3v10"/>',
};
const LABEL = { verified: 'Verified', inconclusive: 'Inconclusive', rejected: 'Rejected', estimate: 'Estimate', counted: 'Counted' };
export const verdict = (name, extra = '') =>
  `<span class="verdict ${name}"><svg viewBox="0 0 16 16" aria-hidden="true">${ICON[name]}</svg>${LABEL[name]}${extra ? `<span>${esc(extra)}</span>` : ''}</span>`;

const LESS = { time: 'less time', memory: 'less memory', cpu: 'less CPU time', gpu: 'less GPU time', vram: 'less graphics memory', read: 'less read from disk', write: 'less written to disk' };
/** "27.8% less time", or "12% more memory" when it got worse. */
export function change(m) {
  const cut = 1 - m.after / m.before;
  const words = m.noun ?? LESS[m.metric] ?? 'less';
  if (Math.abs(cut) < 0.0005) return 'No change';
  if (cut === 1) return m.none ?? 'None left';
  return cut > 0 ? `${pct(cut)} ${words}` : `${pct(-cut)} ${words.replace(/^(less|fewer)/, 'more')}`;
}
export const range = (m) => {
  const a = show(m.before, m.unit);
  const b = show(m.after, m.unit);
  const unit = a.split(' ').slice(1).join(' ');
  return unit && b.endsWith(` ${unit}`) ? `${a.split(' ')[0]} to ${b}` : `${a} to ${b}`;
};

const niceMax = (v) => {
  const step = 10 ** Math.floor(Math.log10(v));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => k * step).find((k) => k >= v * 1.02);
};
const axisMax = (m, v) => {
  const scale = m.unit === 'bytes' ? 2 ** (10 * Math.max(0, Math.floor(Math.log2(v) / 10))) : m.unit === 'seconds' && v < 1 ? 1e-3 : 1;
  return niceMax(v / scale) * scale;
};
const line = (label, body, value, cls = '') => `<div class="line ${cls}"><span>${label}</span><div class="plot">${body}</div><b>${value}</b></div>`;

/** Every timed run as a dot, from zero, so the gap on screen is the real gap. */
export function runs(m) {
  const all = [...m.runs.before, ...m.runs.again, ...m.runs.after];
  const max = axisMax(m, Math.max(...all));
  const dots = (list, name, mid) =>
    list
      .map((v, i) => `<i style="left:${((v / max) * 100).toFixed(2)}%;top:${18 + ((i * 41) % 65)}%" data-tip="${esc(`${name}, run ${i + 1}: ${show(v, m.unit)}`)}"></i>`)
      .join('') + (mid == null ? '' : `<u style="left:${((mid / max) * 100).toFixed(2)}%"></u>`);
  const median = (list) => {
    const s = [...list].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const again = m.runs.again.length ? line('Repeat', dots(m.runs.again, 'Repeat of now', median(m.runs.again)), show(median(m.runs.again), m.unit), 'again') : '';
  return `<div class="chart dots" role="img" aria-label="${esc(`${m.label}: median ${range(m)}`)}">${line('Now', dots(m.runs.before, 'Now', m.before), show(m.before, m.unit), 'was')}${again}${line('Changed', dots(m.runs.after, 'Changed', m.after), show(m.after, m.unit), 'is')}<div class="axis"><span>0</span><span>${show(max, m.unit).replace(/\.0+ /, ' ')}</span></div></div>`;
}
function bars(m) {
  const max = Math.max(m.before, m.after) || 1;
  const bar = (v, name) => `<em style="width:${((v / max) * 100).toFixed(2)}%" data-tip="${esc(`${name}: ${show(v, m.unit)}`)}"></em>`;
  return `<div class="chart" role="img" aria-label="${esc(`${m.label}: ${range(m)}`)}">${line('Now', bar(m.before, 'Now'), show(m.before, m.unit), 'was')}${line('Changed', bar(m.after, 'Changed'), show(m.after, m.unit), 'is')}</div>`;
}
const chart = (m) => (m.runs?.before.length ? runs(m) : bars(m));

export function gains(changes) {
  const rows = changes.map((c) => {
    const m = c.measures[0];
    const left = Math.min(100, (m.after / m.before) * 100);
    return `<a class="row c${c.slot}" href="#${c.id}"><span>${esc(c.title)}</span><span class="trk" role="img" aria-label="${esc(change(m))}" data-tip="${esc(`${m.label}: ${range(m)}`)}"><i class="a" style="width:${left.toFixed(2)}%"></i></span><span class="val"><b>${change(m)}</b><small>${range(m)}</small></span></a>`;
  });
  return `<div class="gains">${rows.join('')}</div><div class="key"><span><i class="solid"></i>What is left</span><span><i class="pale"></i>What you save</span></div>`;
}

/** The ratio range in words. Below 1 means the change made it worse. */
function spread(m) {
  if (!m.low) return 'not measured';
  if (m.high < 1) return `${num(1 / m.high, 2)} to ${num(1 / m.low, 2)} times worse`;
  if (m.low <= 1) return 'no clear change';
  return `${num(m.low, 2)} to ${num(m.high, 2)} times better`;
}
function technical(c) {
  const measured = c.measures.filter((m) => m.low != null || m.runs);
  const extra = c.trial ? Object.entries(c.trial.metrics).filter(([k]) => !measured.some((m) => m.metric === k)).map(([k, v]) => ({ ...v, metric: k, label: NAMES[k] ?? k })) : [];
  const rows = [...measured, ...extra].map(
    (m) =>
      `<tr><td>${esc(m.label)}</td><td data-l="Now">${show(m.before, m.unit)}</td><td data-l="Changed">${show(m.after, m.unit)}</td><td data-l="Difference">${change(m)}</td><td data-l="95% range">${spread(m)}</td><td data-l="Noise">${m.noise == null ? 'not measured' : pct(m.noise)}</td></tr>`,
  );
  const t = c.trial;
  const facts = [
    t && t.metrics.time?.runs && `${t.metrics.time.runs.before.length} runs of each version, taken in turns, with the current code run twice to measure noise.`,
    t?.minGain != null && `A change needed at least ${pct(t.minGain)} less time, and had to clear the noise.`,
    t?.recheck != null && (t.recheck ? 'A second calculation from the same runs agreed.' : 'A second calculation from the same runs disagreed, so treat this with care.'),
    t?.checks.length && `Project checks passed: ${t.checks.join(', ')}.`,
    t?.replay && `${num(t.replay.cases)} recorded and generated calls gave the same answers, including ${num(t.replay.heldOut)} kept hidden until the end. The test caught ${t.replay.caught} of ${t.replay.planted} bugs planted on purpose.`,
    t && !t.replay && 'The whole command had to print the same output. Individual calls were not compared.',
    c.caution,
    t && `Session ${t.session}, trial ${t.id}${t.focus ? `, ${t.focus}` : ''}.`,
  ].filter(Boolean);
  const head = ['Measurement', 'Now', 'Changed', 'Difference', '95% range', 'Noise'].map((h) => `<th scope="col">${h}</th>`).join('');
  const sources = c.measures.filter((m) => m.source).map((m) => `${esc(m.label)}: ${esc(m.source)}`);
  if (!rows.length && !facts.length && !sources.length) return '';
  return `<details class="tech"><summary>Technical detail</summary>${rows.length ? `<table class="stack"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>` : ''}<ul>${facts.map((f) => `<li>${prose(f)}</li>`).join('')}${sources.length ? `<li class="path">${sources.join('<br>')}</li>` : ''}</ul></details>`;
}
export const NAMES = { time: 'Time', memory: 'Peak memory', cpu: 'CPU time', gpu: 'GPU time', vram: 'Graphics memory', read: 'Disk read', write: 'Disk written', resident: 'Resident memory' };

function patch(c) {
  if (!c.diff) return '';
  const rows = c.diff.split('\n').filter((l) => !/^(diff --git|index |new file|deleted file)/.test(l)).map((l) => {
    const cls = /^(---|\+\+\+)/.test(l) ? 'file' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : l.startsWith('@@') ? 'hunk' : '';
    return `<span${cls ? ` class="${cls}"` : ''}>${esc(l) || ' '}</span>`;
  });
  return `<details class="diff"><summary>The edit, line by line</summary><button type="button" data-copy>Copy</button><pre tabindex="0">${rows.join('\n')}</pre></details>`;
}

export function changeBand(c) {
  const [first, ...rest] = c.measures;
  const side = c.trial?.metrics.time?.runs?.before.length;
  const state = c.verdict === 'verified' && side ? `in ${side} runs per version` : '';
  return `<section class="band tint c${c.slot}" id="${c.id}"><div class="in split"><div><p class="area"><i></i>${esc(c.area)}</p><h2>${prose(c.title)}</h2>${p(c.plain, 'say')}<h3>What to change</h3>${p(c.change)}${paths(c.files)}</div>
<div><p class="n big">${change(first)}</p><p class="sub">${esc(first.label)}, ${range(first)}</p>${chart(first)}${rest.map((m) => `<p class="also"><b>${esc(m.label)}</b> ${change(m)}</p>${chart(m)}`).join('')}<p class="state">${verdict(c.verdict, state)}</p></div>
<div class="wide">${technical(c)}${patch(c)}</div></div></section>`;
}

export function spend(s) {
  const total = s.items.reduce((sum, i) => sum + i.value, 0);
  const blocks = s.items.map((i) => {
    const share = i.value / total;
    const tip = `${i.name}: ${show(i.value, s.unit)}, ${pct(share)}`;
    return `<i class="c${i.slot}" style="flex:${share.toFixed(5)};color:${inkOn(i.slot)}" data-tip="${esc(tip)}">${share >= 0.08 ? pct(share, 0) : ''}</i>`;
  });
  const legend = s.items.map((i) => `<li class="c${i.slot}"><i></i>${esc(i.name)}<b>${show(i.value, s.unit)}</b></li>`);
  const w = s.whatif;
  const slider = w
    ? `<div class="whatif"><div><label for="cut">${prose(w.label)} <output id="cut-is"></output></label><input type="range" id="cut" min="0" max="100" step="0.1" value="${(w.cut * 100).toFixed(1)}" data-part="${w.value}" data-total="${total}" data-unit="${esc(s.unit)}"></div><p><b class="n" id="cut-saves"></b><span id="cut-leaves"></span></p></div>`
    : '';
  return `<section class="band sheet" id="now"><div class="in"><h2>${prose(s.title)}</h2>${p(s.plain, 'lead')}<div class="whole" role="img" aria-label="${esc(s.items.map((i) => `${i.name} ${pct(i.value / total)}`).join(', '))}">${blocks.join('')}</div><ul class="legend">${legend.join('')}</ul>${slider}${p(s.note, 'note')}</div></section>`;
}

export function memory(m) {
  const all = m.lines.flat();
  const low = Math.min(...all);
  const high = Math.max(...all) || 1;
  const floor = low > high * 0.6 ? low - (high - low) * 0.2 : 0;
  const at = (v) => 100 - ((v - floor) / (high - floor || 1)) * 92 - 4;
  const lines = m.lines.map((l, n) => `<polyline class="pass${n}" points="${l.map((v, i) => `${((i / (l.length - 1)) * 100).toFixed(2)},${at(v).toFixed(2)}`).join(' ')}"/>`);
  const status = { growth: 'Memory keeps growing', stable: 'Memory stays level' }[m.status] ?? 'No clear trend';
  return `<section class="band tint c${m.slot}" id="${m.id}"><div class="in split"><div><p class="area"><i></i>${esc(m.area)}</p><h2>${prose(m.title)}</h2>${p(m.plain, 'say')}${m.sites.length ? `<h3>Where it is kept</h3>${paths(m.sites.map((s) => `${s.file}:${s.line}, ${show(s.bytes, 'bytes')}`))}` : ''}</div>
<div><p class="n big">${status}</p><p class="sub">${m.status === 'growth' ? `${show(m.growth, 'bytes')} kept after ten batches of ${num(m.calls)} calls, ${show(m.perCall, 'bytes')} per call` : `Checked after each of ten batches of ${num(m.calls)} calls`}</p><div class="trend" role="img" aria-label="${esc(`Memory after each batch, from ${show(m.lines[0][0], 'bytes')} to ${show(m.lines[0].at(-1), 'bytes')}`)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg><span>${show(high, 'bytes')}</span><span>${floor ? show(floor, 'bytes') : '0'}</span></div><div class="axis"><span>Start</span><span>After 10 batches</span></div><p class="note">Two separate runs. Memory is read after a forced clean-up, so what remains is still in use.</p></div></div></section>`;
}

export const left = (items) =>
  `<section class="band" id="left"><div class="in"><h2>Tested and left alone</h2><p class="lead">These did not earn their place. Leave the code as it is.</p><div class="cols">${items.map((i) => `<article class="it"><h3>${prose(i.title)}</h3>${p(i.plain)}<p class="state">${verdict(i.verdict, i.measure ? `${i.measure.label.toLowerCase()} ${range(i.measure)}` : '')}</p>${paths(i.files)}</article>`).join('')}</div></div></section>`;

export function dataTable(t) {
  // A column is a name, or { name, unit } so raw values can be checked and still read well.
  const columns = t.columns.map((c) => (typeof c === 'string' ? { name: c } : c));
  const head = columns.map((c) => `<th scope="col">${esc(c.name)}</th>`).join('');
  const rows = t.rows.map((r) => `<tr>${r.map((v, i) => `<td data-l="${esc(columns[i]?.name)}">${typeof v === 'number' ? show(v, columns[i]?.unit) : prose(v)}</td>`).join('')}</tr>`);
  const more = rows.length > 12;
  return `<section class="band" id="${t.id}"><div class="in"><h2>${prose(t.title)}</h2>${p(t.plain, 'lead')}<table class="stack${more ? ' cut' : ''}"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>${more ? `<button type="button" class="after" data-more>Show all ${num(rows.length)}</button>` : ''}${p(t.note, 'note')}</div></section>`;
}

export const watch = (items) =>
  `<section class="band" id="watch"><div class="in"><h2>What gets expensive next</h2><p class="lead">We did not measure these as slow. Each one costs more as the project grows.</p><div class="cols">${items.map((i) => `<article class="it"><h3>${prose(i.title)}</h3>${p(i.plain)}${paths(i.files)}</article>`).join('')}</div></div></section>`;

export const index = (s) =>
  `<section class="band" id="code"><div class="in"><h2>Search the code</h2><p class="lead">${num(s.functions)} functions in ${num(s.files)} files were read. ${num(s.kept + (s.dropped ?? 0))} of them touch data, call another service or match a pattern that often costs time. A match is a place to look. Only the changes above were measured.${s.dropped ? ` The list stops at the ${num(s.kept)} strongest matches and leaves out ${num(s.dropped)}.` : ''}</p>
<div class="tools"><label class="grow">Find a function<input id="q" type="search" placeholder="Name or file"></label><label>Pattern<select id="pattern"><option value="">Any</option></select></label><label>Kind<select id="kind"><option value="">Any</option></select></label><label>Code<select id="where"><option value="product">Product</option><option value="upkeep">Scripts and demos</option><option value="">All</option></select></label><button type="button" id="reset">Reset</button><button type="button" id="csv">Export CSV</button></div>
<div class="page"><span id="count" aria-live="polite">Loading</span><div><button type="button" id="back">Previous</button><button type="button" id="next">Next</button></div></div><table class="stack" id="index"></table></div></section>`;

const WORDS = [
  [/noise/i, 'Noise', 'How much the time moves when nothing changes. We run the current code twice to find out.'],
  [/median/i, 'Median', 'The middle result. Half the runs were faster and half were slower.'],
  [/95% range/i, '95% range', 'Where the true improvement most likely sits. A narrow range means a steady result.'],
  [/\bP95\b/, 'P95', 'The time that 95 of every 100 calls beat. It shows what the slow ones feel like.'],
  [/>Verified</, 'Verified', 'The output matched and the gain was larger than the noise.'],
  [/>Counted</, 'Counted', 'A count of work done, such as rows read. It does not depend on machine speed.'],
  [/>Estimate</, 'Estimate', 'Worked out from other figures. Check it after release.'],
  [/>Inconclusive</, 'Inconclusive', 'The gain was too small to tell apart from noise.'],
  [/\b[KMG]iB\b/, 'KiB, MiB and GiB', 'Units of memory or data. One MiB is 1,024 KiB, a little over a million bytes.'],
];
export function method(m, meta, body) {
  const words = [...WORDS.filter(([re]) => re.test(body)).map(([, term, means]) => ({ term, means })), ...(m.words ?? [])];
  return `<footer class="band" id="method"><div class="in"><h2>How we measured</h2>${m.figures?.length ? `<div class="three">${m.figures.map((f) => `<div><div class="n big">${esc(f.value)}</div><p>${prose(f.label)}</p></div>`).join('')}</div>` : ''}
<div class="cols">${(m.notes ?? []).map((n) => `<article class="it"><h3>${prose(n.title)}</h3>${p(n.plain)}</article>`).join('')}<article class="it"><h3>Setup</h3><p>${esc(meta.name)}${meta.commit ? ` at commit <code>${esc(meta.commit)}</code>${meta.dirty ? ', with uncommitted edits' : ''}` : ''}, ${esc(meta.day)}. Fast Anything ${esc(meta.tool)}, Node ${esc(meta.node.replace(/^v/, ''))}, ${esc(meta.machine)}. Tests ran in private copies.</p></article></div>
${m.commands?.length ? `<h3 class="gap">Run it again</h3><pre tabindex="0">${m.commands.map(esc).join('\n')}</pre>` : ''}
${words.length ? `<h3 class="gap">Words used here</h3><dl class="words">${words.map((w) => `<div><dt>${esc(w.term)}</dt><dd>${prose(w.means)}</dd></div>`).join('')}</dl>` : ''}
${m.sources?.length ? `<p class="note">${m.sources.map((s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`).join(' &nbsp; ')}</p>` : ''}</div></footer>`;
}
