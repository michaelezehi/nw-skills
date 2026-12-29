// Reads Fast Anything JSON. Every measured number in a report comes through here.

const VERDICT = { keep: 'verified', inconclusive: 'inconclusive' };

export const pct = (n, d = 1) => `${Number((n * 100).toFixed(d))}%`;
export const num = (n, d = 0) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: d });
const fixed = (n, d) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Turn a raw value into the unit a person would use. */
export function show(value, unit) {
  if (value == null || !Number.isFinite(Number(value))) return 'not measured';
  const n = Number(value);
  if (unit === 'seconds') {
    if (n >= 60) return `${fixed(n / 60, 1)} min`;
    if (n >= 1) return `${fixed(n, 2)} s`;
    return n >= 0.001 ? `${fixed(n * 1e3, 1)} ms` : `${fixed(n * 1e6, 1)} µs`;
  }
  if (unit === 'bytes') {
    for (const [size, name] of [[2 ** 30, 'GiB'], [2 ** 20, 'MiB'], [2 ** 10, 'KiB']]) {
      if (Math.abs(n) >= size) return `${fixed(n / size, n / size < 10 ? 2 : 1)} ${name}`;
    }
    return `${num(n)} B`;
  }
  return `${num(n, 2)}${unit ? ` ${unit}` : ''}`;
}

const attemptsOf = (data) => data.attempts ?? (data.attempt ? [data.attempt] : []);

/** One trial from an optimize, go, verify, status or report result. */
export function trial(data, id) {
  const all = attemptsOf(data);
  const a = id ? all.find((x) => x.id === id) : (all.find((x) => x.id === data.winner) ?? all.at(-1));
  if (!a) throw new Error(`no trial${id ? ` ${id}` : ''} in this evidence`);
  if (!a.result) throw new Error(`trial ${a.id} was prepared but never verified`);
  const { result } = a;
  const t = result.timing;
  const series = (s) => s && { before: s.base ?? [], again: s.control ?? [], after: s.trial ?? [] };
  const metrics = {};
  if (t) {
    metrics.time = { unit: 'seconds', before: t.before, after: t.after, low: t.low, high: t.high, noise: t.noise, runs: series(t.samples) };
    for (const [name, r] of Object.entries(t.resources ?? {})) {
      if (r) metrics[name] = { unit: r.unit, before: r.before, after: r.after, low: r.low, high: r.high, noise: r.noise, runs: series(r.samples) };
    }
  }
  const replay = result.replay;
  return {
    session: data.session,
    id: a.id,
    verdict: VERDICT[result.status] ?? 'rejected',
    reason: result.reason ?? '',
    focus: a.focus ? `${a.focus.file}::${a.focus.name}` : '',
    goal: t?.goal ?? a.objective?.goal ?? 'speed',
    metrics,
    minGain: t?.minGain,
    recheck: t?.recheck?.agrees,
    checks: result.checks ?? [],
    level: result.level,
    replay: replay && { cases: (replay.recorded ?? 0) + (replay.generated ?? 0), heldOut: replay.heldOut ?? 0, caught: replay.caught ?? 0, planted: replay.mutants ?? 0 },
  };
}

export function leak(data) {
  const l = data.leaks;
  if (!l) throw new Error('this evidence has no leak check');
  return { status: l.status, reason: l.reason, growth: l.growthBytes, perCall: l.bytesPerCall, calls: l.callsPerBatch, sites: l.sites ?? [], lines: l.passes.map((p) => p.checkpoints.map((c) => c.bytes)) };
}

const plainName = (name) => (name === '(module)' ? 'Top level of the file' : name.replaceAll('.<locals>', ''));

/** Ready-made tables for results that are already lists. */
export function autoTable(data) {
  if (data.service?.routes) {
    return {
      columns: ['Route', 'Method', 'Requests', 'Median', 'P95'],
      rows: data.service.routes.map((r) => [r.name, r.method, num(r.requests), show(r.medianMs / 1e3, 'seconds'), show(r.p95Ms / 1e3, 'seconds')]),
    };
  }
  if (data.size?.largest) {
    return { columns: ['File', 'Size'], rows: data.size.largest.map((f) => [f.file, show(f.bytes, 'bytes')]) };
  }
  if (data.scan?.hot) {
    return {
      columns: ['Function', 'Share of run', 'Own time', 'Calls'],
      rows: data.scan.hot
        .filter((h) => h.self > 0)
        .map((h) => [`${plainName(h.symbol.name)} (${h.symbol.file}:${h.symbol.line})`, pct(h.share), show(h.self, 'seconds'), h.calls ? num(h.calls) : 'not counted']),
    };
  }
  throw new Error('this evidence has no list to show. Give columns and rows');
}

/** Short terminal summary, so the full JSON stays out of the conversation. */
export function describe(data) {
  const lines = [`${data.action}: ${data.outcome ?? 'done'}. ${data.summary ?? data.message ?? ''}`.trim()];
  if (data.session) lines.push(`session ${data.session}${data.winner ? `, winner ${data.winner}` : ''}`);
  for (const h of (data.scan?.hot ?? []).slice(0, 8)) {
    lines.push(`  ${pct(h.share ?? 0).padStart(6)}  ${h.symbol.file}:${h.symbol.line} ${h.symbol.name}${h.calls ? `, ${h.calls} calls` : ''}`);
  }
  for (const o of (data.scan?.opportunities ?? []).slice(0, 3)) lines.push(`  idea: ${o.suggestion}`);
  if (data.scan?.stdoutChecks && Object.values(data.scan.stdoutChecks).includes(false)) {
    lines.push('  WARNING: output changed under the profiler. Make the workload repeatable first');
  }
  const notes = (data.scan?.notes ?? []).filter((n) => !/cannot be watched|not watched in this process/.test(n));
  for (const note of notes.slice(0, 4)) lines.push(`  note: ${note}`);
  for (const a of attemptsOf(data)) {
    if (!a.result) lines.push(`  ${a.id}: prepared${a.workspace ? ` in ${a.workspace}` : ''}, not verified`);
    else {
      const t = trial(data, a.id);
      const m = t.metrics.time;
      const memory = t.metrics.memory;
      lines.push(`  ${t.id}: ${t.verdict}. ${m ? `${show(m.before, m.unit)} to ${show(m.after, m.unit)}, noise ${pct(m.noise ?? 0)}. ` : ''}${memory ? `Memory ${show(memory.before, 'bytes')} to ${show(memory.after, 'bytes')}. ` : ''}${t.reason}`);
    }
  }
  const r = data.resources;
  if (r) {
    for (const [name, m] of Object.entries(r.metrics)) if (m) lines.push(`  ${name}: ${show(m.median, m.unit)}`);
    lines.push(`  time: ${show(r.seconds, 'seconds')} over ${r.runs} runs`);
  }
  for (const c of data.check?.results ?? []) lines.push(`  ${c.id}: ${c.status}. ${c.summary}`);
  if (data.workspace) lines.push(`  edit here: ${typeof data.workspace === 'string' ? data.workspace : JSON.stringify(data.workspace)}`);
  if (data.project?.workloads) {
    lines.push(`  workloads: ${data.project.workloads.map((w) => w.name ?? w).join(', ') || 'none'}`);
    const scripts = data.project.packages.flatMap((p) => (Array.isArray(p.scripts) ? p.scripts : Object.keys(p.scripts ?? {})).map((s) => `${p.name}:${s.name ?? s}`));
    if (scripts.length) lines.push(`  scripts: ${scripts.slice(0, 40).join(', ')}`);
  }
  return lines;
}
