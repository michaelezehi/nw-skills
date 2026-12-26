#!/usr/bin/env python3
"""Build a self-contained interactive CodeGraph HTML Explorer for 1..N repos.

Usage:
  python3 build-explorer.py --data /tmp/code-tune-graph.json --out /tmp/code-tune-explorer.html
"""

import argparse
import json
from pathlib import Path

TEMPLATE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>CodeGraph Architecture Explorer</title>
<style>
  :root {
    --bg: #080c14;
    --bg-elev: #0e1422;
    --bg-panel: #121a2b;
    --bg-hover: #19243b;
    --fg: #edf2f7;
    --muted: #8b9bb4;
    --faint: #5b6b84;
    --border: rgba(148, 163, 184, 0.16);
    --border-strong: rgba(148, 163, 184, 0.30);
    --frontend: #38bdf8;
    --mobile: #2dd4bf;
    --shared: #a78bfa;
    --backend: #f59e0b;
    --tooling: #94a3b8;
    --tests: #f472b6;
    --danger: #fb7185;
    --ok: #34d399;
    --accent: #38bdf8;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; width: 100%;
    background: var(--bg); color: var(--fg);
    font-family: var(--sans); font-size: 13px; line-height: 1.45;
    overflow: hidden;
  }
  button, input { font-family: inherit; color: inherit; }
  .app { display: flex; flex-direction: column; height: 100vh; width: 100vw; }

  /* Top header */
  header {
    display: flex; align-items: center; justify-content: space-between; gap: 14px;
    padding: 10px 18px; border-bottom: 1px solid var(--border);
    background: rgba(14, 20, 34, 0.92); backdrop-filter: blur(10px);
    flex-shrink: 0; z-index: 20;
  }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand-dot {
    width: 10px; height: 10px; border-radius: 999px;
    background: linear-gradient(135deg, #34d399, #38bdf8, #818cf8);
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.55); flex-shrink: 0;
  }
  .brand h1 { margin: 0; font-size: 14px; font-weight: 650; letter-spacing: -0.01em; white-space: nowrap; }
  .brand-sub { color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .header-kpis { display: flex; align-items: center; gap: 14px; font-size: 12px; color: var(--muted); flex-shrink: 0; }
  .header-kpis strong { color: var(--fg); font-weight: 600; font-variant-numeric: tabular-nums; }

  /* Repo strip */
  .repo-bar {
    display: flex; align-items: center; gap: 6px; padding: 8px 18px;
    border-bottom: 1px solid var(--border); background: var(--bg-elev);
    overflow-x: auto; flex-shrink: 0; scrollbar-width: thin;
  }
  .repo-tab {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 6px 11px; border-radius: 8px;
    border: 1px solid transparent; background: transparent;
    cursor: pointer; font-size: 12px; font-weight: 500; color: var(--muted);
    white-space: nowrap; transition: background 0.14s, color 0.14s, border-color 0.14s;
  }
  .repo-tab:hover { background: var(--bg-hover); color: var(--fg); }
  .repo-tab.active {
    background: rgba(56, 189, 248, 0.12); color: var(--fg);
    border-color: rgba(56, 189, 248, 0.38);
  }
  .repo-tab .cnt {
    font-family: var(--mono); font-size: 11px; color: var(--faint);
    font-variant-numeric: tabular-nums;
  }
  .repo-tab.active .cnt { color: #7dd3fc; }
  .health-dot { width: 7px; height: 7px; border-radius: 999px; flex-shrink: 0; }
  .health-ok { background: var(--ok); }
  .health-warn { background: var(--backend); }
  .health-high { background: var(--danger); }

  /* Sub-toolbar inside a repo */
  .sub-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 8px 18px; border-bottom: 1px solid var(--border);
    background: var(--bg); flex-shrink: 0; flex-wrap: wrap;
  }
  .seg-group {
    display: inline-flex; background: var(--bg-elev);
    border: 1px solid var(--border); border-radius: 8px; padding: 2px; gap: 2px;
  }
  .seg-btn {
    padding: 5px 11px; border-radius: 6px; border: none; background: transparent;
    color: var(--muted); font-size: 12px; font-weight: 500; cursor: pointer;
    transition: background 0.14s, color 0.14s;
  }
  .seg-btn:hover { color: var(--fg); }
  .seg-btn.active { background: var(--bg-hover); color: var(--fg); }
  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pill-btn {
    padding: 5px 10px; border-radius: 7px; border: 1px solid var(--border);
    background: var(--bg-elev); color: var(--muted); font-size: 11.5px; cursor: pointer;
    transition: all 0.14s;
  }
  .pill-btn:hover { border-color: var(--border-strong); color: var(--fg); }
  .pill-btn.active {
    border-color: rgba(56, 189, 248, 0.45); background: rgba(56, 189, 248, 0.12); color: #e0f2fe;
  }
  .pill-btn.warn-active {
    border-color: rgba(251, 113, 133, 0.5); background: rgba(251, 113, 133, 0.14); color: #ffe4e6;
  }
  .search-input {
    width: 195px; padding: 5px 10px; border-radius: 7px;
    border: 1px solid var(--border); background: var(--bg-elev);
    font-size: 12px; outline: none;
  }
  .search-input:focus { border-color: rgba(56, 189, 248, 0.55); }
  .search-input::placeholder { color: var(--faint); }

  /* Workspace */
  .workspace { flex: 1; display: flex; min-height: 0; position: relative; overflow: hidden; }

  /* Graph stage */
  .stage {
    flex: 1; position: relative; overflow: hidden;
    background-color: var(--bg);
    background-image: radial-gradient(rgba(148, 163, 184, 0.11) 1px, transparent 1px);
    background-size: 22px 22px;
  }
  svg.graph-svg { width: 100%; height: 100%; display: block; cursor: grab; user-select: none; }
  svg.graph-svg.dragging { cursor: grabbing; }

  /* Animated flow lines */
  @keyframes flowDash {
    from { stroke-dashoffset: 28; }
    to { stroke-dashoffset: 0; }
  }
  .flow-anim {
    stroke-dasharray: 5 9;
    animation: flowDash 1.35s linear infinite;
    pointer-events: none;
  }
  .flow-paused .flow-anim { animation-play-state: paused; opacity: 0; }

  .node-g { cursor: pointer; transition: opacity 0.16s; }
  .node-g.dimmed { opacity: 0.16; }
  .edge-g { transition: opacity 0.16s; }
  .edge-g.dimmed { opacity: 0.06; }

  /* Legend & zoom HUD */
  .hud-bottom-left {
    position: absolute; left: 16px; bottom: 14px;
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    padding: 7px 12px; border-radius: 9px;
    background: rgba(14, 20, 34, 0.88); border: 1px solid var(--border);
    backdrop-filter: blur(8px); font-size: 11px; color: var(--muted);
    pointer-events: auto;
  }
  .legend-item { display: inline-flex; align-items: center; gap: 5px; }
  .legend-dot { width: 8px; height: 8px; border-radius: 999px; }
  .hud-bottom-right {
    position: absolute; right: 16px; bottom: 14px;
    display: flex; align-items: center; gap: 5px;
    padding: 4px; border-radius: 9px;
    background: rgba(14, 20, 34, 0.88); border: 1px solid var(--border);
    backdrop-filter: blur(8px);
  }
  .hud-btn {
    width: 28px; height: 28px; border-radius: 6px; border: none;
    background: transparent; color: var(--muted); cursor: pointer;
    font-size: 13px; font-weight: 600;
  }
  .hud-btn:hover { background: var(--bg-hover); color: var(--fg); }
  .hud-btn.wide { width: auto; padding: 0 9px; font-size: 11px; font-weight: 500; }

  /* Floating tooltip */
  .tooltip {
    position: absolute; pointer-events: none; z-index: 40;
    padding: 8px 10px; border-radius: 8px;
    background: rgba(15, 23, 42, 0.96); border: 1px solid var(--border-strong);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    font-size: 11.5px; max-width: 310px; display: none;
  }
  .tooltip .tt-title { font-weight: 600; color: var(--fg); margin-bottom: 3px; word-break: break-all; }
  .tooltip .tt-meta { color: var(--muted); font-family: var(--mono); font-size: 11px; }

  /* Right inspector drawer */
  .inspector {
    width: 360px; flex-shrink: 0; border-left: 1px solid var(--border);
    background: var(--bg-elev); overflow-y: auto; padding: 16px;
    display: flex; flex-direction: column; gap: 14px;
  }
  .insp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .insp-title { font-size: 14px; font-weight: 650; word-break: break-word; margin: 0; }
  .badge {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 550;
    border: 1px solid var(--border); color: var(--muted); white-space: nowrap;
  }
  .kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .kpi-cell {
    padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border);
    background: rgba(8, 12, 20, 0.55);
  }
  .kpi-label { font-size: 11px; color: var(--muted); }
  .kpi-val { font-size: 16px; font-weight: 650; font-variant-numeric: tabular-nums; margin-top: 1px; }
  .sec-title {
    font-size: 11px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase;
    color: var(--faint); margin: 0 0 6px 0;
  }
  .dashed-list { list-style: none; margin: 0; padding: 0; border-top: 1px dashed var(--border); }
  .dashed-list li {
    padding: 7px 0; border-bottom: 1px dashed var(--border);
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .dashed-list .primary {
    min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-family: var(--mono); font-size: 11.5px; color: var(--fg);
  }
  .dashed-list .sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dashed-list .num { font-family: var(--mono); font-size: 11px; color: #7dd3fc; white-space: nowrap; flex-shrink: 0; }
  .clickable-row { cursor: pointer; }
  .clickable-row:hover .primary { color: #38bdf8; }

  /* Scrollable full pages (Overview and Optimizations) */
  .scroll-view {
    flex: 1; overflow-y: auto; padding: 20px 24px 36px;
    background: var(--bg);
  }
  .container { max-width: 1320px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
  .metrics-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; }
  .metric-box {
    padding: 12px 14px; border-radius: 10px;
    background: var(--bg-elev); border: 1px solid var(--border);
  }
  .metric-box .lbl { font-size: 11.5px; color: var(--muted); }
  .metric-box .val { font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .metric-box .note { font-size: 11px; color: var(--faint); margin-top: 2px; }

  .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; }
  .panel {
    background: var(--bg-elev); border: 1px solid var(--border);
    border-radius: 12px; padding: 16px 18px;
  }
  .panel h2 { margin: 0 0 4px 0; font-size: 14px; font-weight: 650; }
  .panel .p-sub { margin: 0 0 12px 0; font-size: 12px; color: var(--muted); }

  /* Bar rows */
  .bar-row { display: flex; flex-direction: column; gap: 4px; padding: 7px 0; border-bottom: 1px dashed var(--border); }
  .bar-row:last-child { border-bottom: none; }
  .bar-top { display: flex; justify-content: space-between; gap: 10px; font-size: 12px; }
  .bar-track { height: 7px; border-radius: 999px; background: rgba(148, 163, 184, 0.14); overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 999px; }

  /* Repo overview cards */
  .repo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }
  .repo-card {
    background: var(--bg-elev); border: 1px solid var(--border);
    border-radius: 11px; padding: 14px 16px; cursor: pointer;
    transition: border-color 0.15s, transform 0.15s, background 0.15s;
    display: flex; flex-direction: column; gap: 10px;
  }
  .repo-card:hover { border-color: rgba(56, 189, 248, 0.5); background: var(--bg-panel); transform: translateY(-1px); }
  .rc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .rc-title { font-size: 14px; font-weight: 650; }
  .rc-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; font-size: 11.5px; }
  .rc-stat span { display: block; color: var(--faint); font-size: 10.5px; }
  .rc-stat strong { font-variant-numeric: tabular-nums; font-weight: 600; }
  .rc-foot {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding-top: 8px; border-top: 1px dashed var(--border); font-size: 11px; color: var(--muted);
  }

  /* Tables and code blocks */
  table.clean { width: 100%; border-collapse: collapse; font-size: 12px; }
  table.clean th {
    text-align: left; font-size: 11px; font-weight: 600; color: var(--faint);
    padding: 6px 8px; border-bottom: 1px solid var(--border);
  }
  table.clean td {
    padding: 7px 8px; border-bottom: 1px dashed var(--border);
    vertical-align: top;
  }
  table.clean tr:last-child td { border-bottom: none; }
  .mono { font-family: var(--mono); font-size: 11.5px; }
  .num-col { text-align: right; font-family: var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .code-box {
    position: relative; background: #070a11; border: 1px solid var(--border);
    border-radius: 8px; padding: 12px; font-family: var(--mono); font-size: 11.5px;
    color: #cbd5e1; overflow-x: auto; margin-top: 10px;
  }
  .copy-btn {
    position: absolute; top: 8px; right: 8px;
    padding: 4px 9px; border-radius: 6px; border: 1px solid var(--border-strong);
    background: var(--bg-panel); color: var(--fg); font-size: 11px; cursor: pointer;
  }
  .copy-btn:hover { background: var(--bg-hover); }
  .cycle-chain {
    display: flex; flex-wrap: wrap; align-items: center; gap: 5px;
    padding: 7px 0; border-bottom: 1px dashed var(--border); font-family: var(--mono); font-size: 11px;
  }
  .cycle-chain:last-child { border-bottom: none; }
  .cycle-node {
    padding: 2px 7px; border-radius: 5px; background: rgba(251, 113, 133, 0.10);
    border: 1px solid rgba(251, 113, 133, 0.25); color: #fecdd3;
  }
  .cycle-arrow { color: var(--faint); }
  .tag-exclude { color: #fda4af; border-color: rgba(251, 113, 133, 0.35); background: rgba(251, 113, 133, 0.10); }
  .tag-deprio { color: #fcd34d; border-color: rgba(245, 158, 11, 0.35); background: rgba(245, 158, 11, 0.10); }
  .empty-note { color: var(--faint); font-size: 12px; padding: 8px 0; }

  @media (max-width: 960px) {
    .inspector { display: none; }
    .two-col { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="app">
  <header>
    <div class="brand">
      <span class="brand-dot"></span>
      <h1>CodeGraph Architecture Explorer</h1>
      <span class="brand-sub">Live module flows, symbol hubs, and optimization audit across indexed repos</span>
    </div>
    <div class="header-kpis" id="headerKpis"></div>
  </header>

  <nav class="repo-bar" id="repoBar"></nav>

  <div class="sub-bar" id="subBar" style="display:none">
    <div class="seg-group" id="viewTabs">
      <button class="seg-btn active" data-view="module">Module flow</button>
      <button class="seg-btn" data-view="symbol">Symbol hubs</button>
      <button class="seg-btn" data-view="opt">Optimizations</button>
    </div>
    <div class="controls" id="graphControls">
      <input type="text" class="search-input" id="searchInput" placeholder="Filter node or file..." />
      <button class="pill-btn active" data-edge="all">All edges</button>
      <button class="pill-btn" data-edge="calls">Calls</button>
      <button class="pill-btn" data-edge="imports">Imports</button>
      <button class="pill-btn" data-edge="references">Refs</button>
      <button class="pill-btn" data-edge="bidir">Bidirectional</button>
      <button class="pill-btn" id="layoutBtn">Layout: Layered</button>
      <button class="pill-btn active" id="motionBtn">Flow motion</button>
    </div>
  </div>

  <main class="workspace" id="workspace"></main>
  <div class="tooltip" id="tooltip"></div>
</div>

<script>
const DATA = __DATA_JSON__;

const LAYER_COLORS = {
  frontend: '#38bdf8',
  mobile: '#2dd4bf',
  shared: '#a78bfa',
  backend: '#f59e0b',
  tooling: '#94a3b8',
  tests: '#f472b6',
};

const LAYER_ORDER = ['frontend', 'mobile', 'shared', 'backend', 'tooling', 'tests'];
const ROLE_ORDER = ['caller', 'hub', 'callee'];

const state = {
  repo: 'overview',
  view: 'module',
  edgeFilter: 'all',
  layout: 'layered',
  motion: true,
  search: '',
  selectedId: null,
  overviewMetric: 'cycles',
};

function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function healthClass(r) {
  const s = r.stats;
  if (s.cycles >= 25 || s.oversizedFiles >= 200 || s.reclaimableNodesPct >= 10) return 'health-high';
  if (s.cycles >= 10 || s.oversizedFiles >= 50) return 'health-warn';
  return 'health-ok';
}

function readHash() {
  const h = location.hash.replace(/^#/, '');
  if (!h) return;
  const p = new URLSearchParams(h);
  const repo = p.get('repo');
  const view = p.get('view');
  if (repo && (repo === 'overview' || DATA.repos.some(r => r.slug === repo))) state.repo = repo;
  if (view && ['module', 'symbol', 'opt'].includes(view)) state.view = view;
}

function writeHash() {
  const p = new URLSearchParams();
  if (state.repo !== 'overview') p.set('repo', state.repo);
  if (state.repo !== 'overview' && state.view !== 'module') p.set('view', state.view);
  const str = p.toString();
  history.replaceState(null, '', str ? '#' + str : location.pathname + location.search);
}

function initHeader() {
  const totals = DATA.repos.reduce((acc, r) => {
    acc.files += r.stats.files;
    acc.nodes += r.stats.nodes;
    acc.edges += r.stats.edges;
    acc.cycles += r.stats.cycles;
    acc.oversized += r.stats.oversizedFiles;
    acc.db += r.stats.dbSizeMB;
    return acc;
  }, { files: 0, nodes: 0, edges: 0, cycles: 0, oversized: 0, db: 0 });

  document.getElementById('headerKpis').innerHTML = `
    <span><strong>${DATA.repos.length}</strong> repos</span>
    <span><strong>${fmt(totals.files)}</strong> files</span>
    <span><strong>${(totals.edges / 1e6).toFixed(2)}M</strong> edges</span>
    <span><strong>${fmt(totals.cycles)}</strong> cycles</span>
    <span><strong>${(totals.db / 1024).toFixed(2)} GB</strong> SQLite</span>
  `;
}

function renderRepoBar() {
  const bar = document.getElementById('repoBar');
  const tabs = [
    `<button class="repo-tab ${state.repo === 'overview' ? 'active' : ''}" data-repo="overview">Overview <span class="cnt">summary</span></button>`
  ];
  for (const r of DATA.repos) {
    tabs.push(`
      <button class="repo-tab ${state.repo === r.slug ? 'active' : ''}" data-repo="${esc(r.slug)}">
        <span class="health-dot ${healthClass(r)}"></span>
        ${esc(r.slug)}
        <span class="cnt">${fmt(r.stats.files)}</span>
      </button>
    `);
  }
  bar.innerHTML = tabs.join('');
  bar.querySelectorAll('.repo-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.repo = btn.dataset.repo;
      state.selectedId = null;
      state.search = '';
      document.getElementById('searchInput').value = '';
      writeHash();
      render();
    });
  });
}

function syncSubBar() {
  const subBar = document.getElementById('subBar');
  const graphControls = document.getElementById('graphControls');
  if (state.repo === 'overview') {
    subBar.style.display = 'none';
    return;
  }
  subBar.style.display = 'flex';
  graphControls.style.display = state.view === 'opt' ? 'none' : 'flex';
  document.querySelectorAll('#viewTabs .seg-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === state.view);
  });
  document.querySelectorAll('#graphControls [data-edge]').forEach(b => {
    const isBidir = b.dataset.edge === 'bidir';
    b.classList.toggle('active', !isBidir && state.edgeFilter === b.dataset.edge);
    b.classList.toggle('warn-active', isBidir && state.edgeFilter === 'bidir');
    b.style.display = (state.view === 'symbol' && (b.dataset.edge === 'imports' || b.dataset.edge === 'bidir')) ? 'none' : '';
  });
  document.getElementById('layoutBtn').textContent = 'Layout: ' + (state.layout === 'layered' ? 'Layered' : 'Force');
  document.getElementById('motionBtn').classList.toggle('active', state.motion);
}

function getActiveRepo() {
  return DATA.repos.find(r => r.slug === state.repo);
}

/* ==================== OVERVIEW ==================== */
function renderOverview() {
  const ws = document.getElementById('workspace');
  const totals = DATA.repos.reduce((a, r) => {
    a.files += r.stats.files; a.nodes += r.stats.nodes; a.edges += r.stats.edges;
    a.routes += r.stats.routes; a.cycles += r.stats.cycles; a.oversized += r.stats.oversizedFiles;
    a.db += r.stats.dbSizeMB;
    return a;
  }, { files: 0, nodes: 0, edges: 0, routes: 0, cycles: 0, oversized: 0, db: 0 });

  const metricDefs = {
    cycles: { label: 'Circular import cycles', color: '#fb7185', get: r => r.stats.cycles, fmt: v => fmt(v) + ' cycles' },
    oversized: { label: 'Files over 600 lines', color: '#f59e0b', get: r => r.stats.oversizedFiles, fmt: v => fmt(v) + ' files' },
    edges: { label: 'Graph edges', color: '#38bdf8', get: r => r.stats.edges, fmt: v => fmt(v) },
    db: { label: 'SQLite DB size (MB)', color: '#a78bfa', get: r => r.stats.dbSizeMB, fmt: v => v.toFixed(1) + ' MB' },
    routes: { label: 'Detected web/app routes', color: '#34d399', get: r => r.stats.routes, fmt: v => fmt(v) + ' routes' },
    noise: { label: 'Generated + script/test noise (%)', color: '#f472b6', get: r => Number(r.optimizations.bloat.reduce((s, b) => s + b.pctNodes, 0).toFixed(1)), fmt: v => v + '%' },
  };
  const m = metricDefs[state.overviewMetric];
  const ranked = [...DATA.repos].sort((a, b) => m.get(b) - m.get(a));
  const maxVal = Math.max(1, ...ranked.map(m.get));

  // Dynamic live remaining opportunities computed from DATA.repos
  const wins = DATA.repos.map(r => {
    const s = r.stats;
    const topBig = r.optimizations.oversizedFiles[0];
    const topCyc = r.optimizations.cyclesSample[0];
    let impact = 'Healthy';
    let title = '0 circular imports and tuned codegraph.json active';
    let detail = topBig
      ? `Next maintainability target: ${topBig.file} (${fmt(topBig.lines)} lines, ${fmt(topBig.symbols)} symbols).`
      : 'No hand-written files over 600 lines and zero circular imports.';
    if (s.cycles > 0) {
      impact = s.cycles >= 10 ? 'High impact' : 'Follow-up';
      title = `${fmt(s.cycles)} remaining import cycle${s.cycles === 1 ? '' : 's'}${topBig ? ' and ' + fmt(s.oversizedFiles) + ' files >600L' : ''}`;
      detail = topCyc
        ? `Remaining cycle starts at ${topCyc[0]}. ${topBig ? 'Largest hand-written file: ' + topBig.file + ' (' + fmt(topBig.lines) + 'L).' : ''}`
        : detail;
    } else if (s.oversizedFiles >= 80 && topBig) {
      impact = 'Next refactor';
      title = `0 cycles; next monolith: ${topBig.file} (${fmt(topBig.lines)}L)`;
      detail = `${fmt(s.oversizedFiles)} files over 600 lines remain across ${r.slug}. codegraph.json exclusions and deprioritize rules are active.`;
    }
    return { repo: r.slug, title, impact, detail };
  });

  ws.innerHTML = `
    <div class="scroll-view">
      <div class="container">
        <div class="metrics-strip">
          <div class="metric-box"><div class="lbl">Indexed code files</div><div class="val">${fmt(totals.files)}</div><div class="note">Across 8 local WAL indexes</div></div>
          <div class="metric-box"><div class="lbl">Total symbols</div><div class="val">${fmt(totals.nodes)}</div><div class="note">Functions, types, routes, files</div></div>
          <div class="metric-box"><div class="lbl">Directed graph edges</div><div class="val">${(totals.edges / 1e6).toFixed(2)}M</div><div class="note">Calls, imports, refs, navigates</div></div>
          <div class="metric-box"><div class="lbl">Detected routes</div><div class="val">${fmt(totals.routes)}</div><div class="note">Next.js, Expo Router, API</div></div>
          <div class="metric-box"><div class="lbl">Import cycles</div><div class="val" style="color:var(--danger)">${fmt(totals.cycles)}</div><div class="note">Measured by codegraph cycles</div></div>
          <div class="metric-box"><div class="lbl">Files over 600 lines</div><div class="val" style="color:var(--backend)">${fmt(totals.oversized)}</div><div class="note">Above CLAUDE.md module limit</div></div>
        </div>

        <div class="two-col">
          <div class="panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px">
              <div>
                <h2>Cross-repo comparison</h2>
                <p class="p-sub" style="margin:0">${esc(m.label)} across indexed codebases</p>
              </div>
              <div class="seg-group" id="ovMetricBtns">
                ${Object.entries(metricDefs).map(([k, d]) => `<button class="seg-btn ${state.overviewMetric === k ? 'active' : ''}" data-m="${k}">${k === 'db' ? 'DB MB' : k === 'oversized' ? '>600L' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}
              </div>
            </div>
            <div>
              ${ranked.map(r => {
                const v = m.get(r);
                const pct = Math.max(2, Math.round((v / maxVal) * 100));
                return `
                  <div class="bar-row clickable-row" data-open-repo="${esc(r.slug)}">
                    <div class="bar-top">
                      <span class="mono">${esc(r.slug)} <span style="color:var(--faint)">(${esc(r.title)})</span></span>
                      <span class="mono" style="color:${m.color}">${esc(m.fmt(v))}</span>
                    </div>
                    <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${m.color}"></div></div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel">
            <h2>Highest-leverage optimizations</h2>
            <p class="p-sub">Click any item to open that repo's Optimization tab directly</p>
            <ul class="dashed-list">
              ${wins.map(w => `
                <li class="clickable-row" data-open-opt="${esc(w.repo)}" style="align-items:flex-start;flex-direction:column;gap:3px">
                  <div style="display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px">
                    <span class="primary" style="font-family:var(--sans);font-weight:600">${esc(w.repo)}: ${esc(w.title)}</span>
                    <span class="badge ${w.impact === 'High impact' ? 'tag-exclude' : 'tag-deprio'}">${esc(w.impact)}</span>
                  </div>
                  <div class="sub" style="white-space:normal">${esc(w.detail)}</div>
                </li>
              `).join('')}
            </ul>
          </div>
        </div>

        <div>
          <h2 style="margin:0 0 10px 0;font-size:14px;font-weight:650">Click any repository to open its interactive flow graph</h2>
          <div class="repo-grid">
            ${DATA.repos.map(r => {
              const s = r.stats;
              const noisePct = r.optimizations.bloat.reduce((sum, b) => sum + b.pctNodes, 0).toFixed(1);
              return `
                <div class="repo-card" data-open-repo="${esc(r.slug)}">
                  <div class="rc-head">
                    <div>
                      <div class="rc-title">${esc(r.slug)}</div>
                      <div style="font-size:11.5px;color:var(--muted)">${esc(r.title)}</div>
                    </div>
                    <span class="badge"><span class="health-dot ${healthClass(r)}"></span> ${s.dbSizeMB.toFixed(0)} MB</span>
                  </div>
                  <div class="rc-stats">
                    <div class="rc-stat"><span>Files</span><strong>${fmt(s.files)}</strong></div>
                    <div class="rc-stat"><span>Nodes</span><strong>${fmt(s.nodes)}</strong></div>
                    <div class="rc-stat"><span>Edges</span><strong>${fmt(s.edges)}</strong></div>
                    <div class="rc-stat"><span>Routes</span><strong>${fmt(s.routes)}</strong></div>
                    <div class="rc-stat"><span>Cycles</span><strong style="color:${s.cycles > 20 ? 'var(--danger)' : s.cycles > 8 ? 'var(--backend)' : 'var(--ok)'}">${fmt(s.cycles)}</strong></div>
                    <div class="rc-stat"><span>&gt;600L</span><strong style="color:${s.oversizedFiles > 100 ? 'var(--backend)' : 'var(--fg)'}">${fmt(s.oversizedFiles)}</strong></div>
                  </div>
                  <div class="rc-foot">
                    <span>${r.moduleGraph.nodes.length} module groups · ${noisePct}% noise nodes</span>
                    <span style="color:#7dd3fc">Open graph &rarr;</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  ws.querySelectorAll('#ovMetricBtns .seg-btn').forEach(b => {
    b.addEventListener('click', () => { state.overviewMetric = b.dataset.m; renderOverview(); });
  });
  ws.querySelectorAll('[data-open-repo]').forEach(el => {
    el.addEventListener('click', () => {
      state.repo = el.dataset.openRepo; state.view = 'module'; state.selectedId = null;
      writeHash(); render();
    });
  });
  ws.querySelectorAll('[data-open-opt]').forEach(el => {
    el.addEventListener('click', () => {
      state.repo = el.dataset.openOpt; state.view = 'opt'; state.selectedId = null;
      writeHash(); render();
    });
  });
}

/* ==================== INTERACTIVE GRAPH (MODULE OR SYMBOL) ==================== */
function computeLayout(nodes, edges, mode, isSymbol) {
  const W = 1080, H = 680;
  const pos = new Map();

  if (mode === 'layered') {
    const groups = new Map();
    const order = isSymbol ? ROLE_ORDER : LAYER_ORDER;
    for (const k of order) groups.set(k, []);
    for (const n of nodes) {
      const key = isSymbol ? n.role : n.layer;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(n);
    }
    const nonEmpty = [...groups.entries()].filter(([, arr]) => arr.length > 0);
    const colCount = Math.max(1, nonEmpty.length);
    const padX = 110, padY = 64;
    const colStep = colCount === 1 ? 0 : (W - padX * 2) / (colCount - 1);

    nonEmpty.forEach(([colKey, arr], ci) => {
      arr.sort((a, b) => (isSymbol ? (b.inDegree - a.inDegree) : (b.nodes - a.nodes)));
      const x = colCount === 1 ? W / 2 : padX + ci * colStep;
      const availH = Math.max(H - padY * 2, arr.length * 58);
      const stepY = arr.length === 1 ? 0 : availH / (arr.length - 1);
      const startY = (H - availH) / 2;
      arr.forEach((n, ri) => {
        const y = arr.length === 1 ? H / 2 : startY + ri * stepY;
        // Slight horizontal stagger on dense columns so labels stay crisp
        const jitterX = arr.length > 7 ? (ri % 2 === 0 ? -18 : 18) : 0;
        pos.set(n.id, { x: x + jitterX, y });
      });
    });
    return pos;
  }

  // Deterministic force layout
  const nLen = nodes.length;
  nodes.forEach((n, i) => {
    const angle = (i / Math.max(1, nLen)) * Math.PI * 2;
    const rad = Math.min(W, H) * 0.34;
    pos.set(n.id, { x: W / 2 + Math.cos(angle) * rad, y: H / 2 + Math.sin(angle) * rad, vx: 0, vy: 0 });
  });
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  for (let iter = 0; iter < 140; iter++) {
    const alpha = 1 - iter / 150;
    for (let i = 0; i < nLen; i++) {
      const a = pos.get(nodes[i].id);
      for (let j = i + 1; j < nLen; j++) {
        const b = pos.get(nodes[j].id);
        let dx = b.x - a.x, dy = b.y - a.y;
        let dist = Math.hypot(dx, dy) || 1;
        const rep = 9500 / (dist * dist);
        const fx = (dx / dist) * rep * alpha;
        const fy = (dy / dist) * rep * alpha;
        a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
      }
    }
    for (const e of edges) {
      const a = pos.get(e.source), b = pos.get(e.target);
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const target = 185;
      const f = (dist - target) * 0.018 * alpha;
      const fx = (dx / dist) * f, fy = (dy / dist) * f;
      a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
    }
    for (const n of nodes) {
      const p = pos.get(n.id);
      p.vx += (W / 2 - p.x) * 0.008 * alpha;
      p.vy += (H / 2 - p.y) * 0.008 * alpha;
      p.vx *= 0.82; p.vy *= 0.82;
      p.x += p.vx; p.y += p.vy;
    }
  }
  return pos;
}

function edgeColor(e, isSymbol) {
  if (!isSymbol && e.bidirectional) return '#fb7185';
  if (isSymbol) {
    if (e.kind === 'calls') return '#38bdf8';
    if (e.kind === 'navigates') return '#34d399';
    return '#a78bfa';
  }
  if (e.navigates > 0 && e.navigates >= e.calls) return '#34d399';
  if (e.calls >= e.imports && e.calls >= e.references) return '#38bdf8';
  if (e.imports >= e.references) return '#818cf8';
  return '#a78bfa';
}

function filterEdges(edges, isSymbol) {
  if (state.edgeFilter === 'all') return edges;
  if (isSymbol) {
    if (state.edgeFilter === 'calls') return edges.filter(e => e.kind === 'calls');
    if (state.edgeFilter === 'references') return edges.filter(e => e.kind === 'references');
    return edges;
  }
  if (state.edgeFilter === 'bidir') return edges.filter(e => e.bidirectional);
  return edges.filter(e => (e[state.edgeFilter] || 0) > 0);
}

function renderGraphView(repo) {
  const isSymbol = state.view === 'symbol';
  const rawNodes = isSymbol ? repo.symbolGraph.nodes : repo.moduleGraph.nodes;
  const rawEdges = isSymbol ? repo.symbolGraph.edges : repo.moduleGraph.edges;
  const edges = filterEdges(rawEdges, isSymbol);
  const ws = document.getElementById('workspace');

  ws.innerHTML = `
    <div class="stage ${state.motion ? '' : 'flow-paused'}" id="graphStage">
      <svg class="graph-svg" id="graphSvg">
        <defs>
          <marker id="arr-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#38bdf8" opacity="0.9"/>
          </marker>
          <marker id="arr-indigo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#818cf8" opacity="0.9"/>
          </marker>
          <marker id="arr-violet" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#a78bfa" opacity="0.9"/>
          </marker>
          <marker id="arr-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#34d399" opacity="0.9"/>
          </marker>
          <marker id="arr-coral" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#fb7185" opacity="0.95"/>
          </marker>
        </defs>
        <g id="viewport">
          <g id="colLabels"></g>
          <g id="edgesLayer"></g>
          <g id="nodesLayer"></g>
        </g>
      </svg>
      <div class="hud-bottom-left">
        ${isSymbol ? `
          <span class="legend-item"><span class="legend-dot" style="background:#38bdf8"></span>Callers (left)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>Hub symbols (center)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#34d399"></span>Callees (right)</span>
        ` : `
          <span class="legend-item"><span class="legend-dot" style="background:var(--frontend)"></span>Frontend</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--mobile)"></span>Mobile</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--shared)"></span>Shared</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--backend)"></span>Backend</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--tooling)"></span>Tooling</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--danger)"></span>Bidirectional flow</span>
        `}
      </div>
      <div class="hud-bottom-right">
        <button class="hud-btn" id="zoomOut" title="Zoom out">-</button>
        <button class="hud-btn" id="zoomIn" title="Zoom in">+</button>
        <button class="hud-btn wide" id="zoomFit" title="Fit graph">Fit</button>
      </div>
    </div>
    <aside class="inspector" id="inspector"></aside>
  `;

  const pos = computeLayout(rawNodes, edges, state.layout, isSymbol);
  const svg = document.getElementById('graphSvg');
  const vp = document.getElementById('viewport');
  const edgesLayer = document.getElementById('edgesLayer');
  const nodesLayer = document.getElementById('nodesLayer');
  const colLabels = document.getElementById('colLabels');
  const tooltip = document.getElementById('tooltip');

  // Column labels in layered mode
  if (state.layout === 'layered') {
    const colXs = new Map();
    for (const n of rawNodes) {
      const k = isSymbol ? n.role : n.layer;
      const p = pos.get(n.id);
      if (!colXs.has(k)) colXs.set(k, { sumX: 0, count: 0, minY: p.y });
      const c = colXs.get(k);
      c.sumX += p.x; c.count += 1; c.minY = Math.min(c.minY, p.y);
    }
    const labelNames = {
      frontend: 'FRONTEND', mobile: 'MOBILE', shared: 'SHARED',
      backend: 'BACKEND', tooling: 'TOOLING', tests: 'TESTS',
      caller: 'CALLERS', hub: 'TOP HUB SYMBOLS', callee: 'CALLEES',
    };
    colLabels.innerHTML = [...colXs.entries()].map(([k, c]) => {
      const x = c.sumX / c.count;
      return `<text x="${x}" y="${c.minY - 38}" text-anchor="middle" fill="#5b6b84" font-size="10.5" font-weight="650" letter-spacing="1.2">${labelNames[k] || k.toUpperCase()}</text>`;
    }).join('');
  }

  // Sizing helpers
  const maxMetric = Math.max(1, ...rawNodes.map(n => isSymbol ? n.inDegree : n.nodes));
  function nodeRadius(n) {
    const v = isSymbol ? n.inDegree : n.nodes;
    const base = isSymbol ? (n.role === 'hub' ? 14 : 9) : 13;
    return Math.round(base + Math.sqrt(v / maxMetric) * (isSymbol ? 14 : 18));
  }
  const maxW = Math.max(1, ...edges.map(e => e.weight || 1));

  function markerFor(col) {
    if (col === '#fb7185') return 'url(#arr-coral)';
    if (col === '#818cf8') return 'url(#arr-indigo)';
    if (col === '#a78bfa') return 'url(#arr-violet)';
    if (col === '#34d399') return 'url(#arr-emerald)';
    return 'url(#arr-cyan)';
  }

  function edgePathD(e) {
    const a = pos.get(e.source), b = pos.get(e.target);
    if (!a || !b) return '';
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const srcNode = rawNodes.find(n => n.id === e.source);
    const dstNode = rawNodes.find(n => n.id === e.target);
    const r1 = srcNode ? nodeRadius(srcNode) + 3 : 16;
    const r2 = dstNode ? nodeRadius(dstNode) + 7 : 20;
    const sx = a.x + (dx / dist) * r1, sy = a.y + (dy / dist) * r1;
    const tx = b.x - (dx / dist) * r2, ty = b.y - (dy / dist) * r2;
    // Curve offset separates opposing bidirectional edges cleanly
    const curve = e.bidirectional ? 34 : Math.min(48, Math.max(16, dist * 0.14));
    const nx = -dy / dist, ny = dx / dist;
    const cx = (sx + tx) / 2 + nx * curve;
    const cy = (sy + ty) / 2 + ny * curve;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
  }

  // Draw edges
  const edgeEls = [];
  edgesLayer.innerHTML = edges.map((e, idx) => {
    const col = edgeColor(e, isSymbol);
    const w = isSymbol ? 1.8 : (1.1 + Math.sqrt((e.weight || 1) / maxW) * 4.2);
    const d = edgePathD(e);
    const dur = Math.max(0.65, 2.1 - Math.sqrt((e.weight || 1) / maxW) * 1.1).toFixed(2);
    return `
      <g class="edge-g" data-idx="${idx}" data-src="${esc(e.source)}" data-dst="${esc(e.target)}">
        <path class="edge-base" d="${d}" fill="none" stroke="${col}" stroke-width="${w.toFixed(2)}" stroke-opacity="0.34" marker-end="${markerFor(col)}" />
        <path class="flow-anim" d="${d}" fill="none" stroke="${col}" stroke-width="${Math.max(1.2, w * 0.55).toFixed(2)}" stroke-opacity="0.88" style="animation-duration:${dur}s" />
      </g>
    `;
  }).join('');

  edgesLayer.querySelectorAll('.edge-g').forEach((g, idx) => {
    const e = edges[idx];
    edgeEls.push({ g, e, base: g.querySelector('.edge-base'), anim: g.querySelector('.flow-anim') });
    g.addEventListener('mouseenter', ev => {
      tooltip.style.display = 'block';
      if (isSymbol) {
        const sn = rawNodes.find(n => n.id === e.source);
        const dn = rawNodes.find(n => n.id === e.target);
        tooltip.innerHTML = `<div class="tt-title">${esc(sn?.label || e.source)} &rarr; ${esc(dn?.label || e.target)}</div><div class="tt-meta">edge kind: ${esc(e.kind)}</div>`;
      } else {
        tooltip.innerHTML = `<div class="tt-title">${esc(e.source)} &rarr; ${esc(e.target)}</div><div class="tt-meta">${fmt(e.weight)} edges (calls ${fmt(e.calls)} · imports ${fmt(e.imports)} · refs ${fmt(e.references)}${e.navigates ? ' · nav ' + fmt(e.navigates) : ''})${e.bidirectional ? ' · bidirectional' : ''}</div>`;
      }
      moveTooltip(ev);
    });
    g.addEventListener('mousemove', moveTooltip);
    g.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
  });

  // Draw nodes
  nodesLayer.innerHTML = rawNodes.map(n => {
    const p = pos.get(n.id);
    const r = nodeRadius(n);
    const col = isSymbol
      ? (n.role === 'hub' ? '#f59e0b' : n.role === 'caller' ? '#38bdf8' : '#34d399')
      : (LAYER_COLORS[n.layer] || '#94a3b8');
    const shortLabel = n.label.length > 26 ? '...' + n.label.slice(-23) : n.label;
    const subTxt = isSymbol ? `${fmt(n.inDegree)} callers` : `${fmt(n.files)}f · ${fmt(n.nodes)}n`;
    return `
      <g class="node-g" data-id="${esc(n.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
        <circle r="${r + 4}" fill="${col}" opacity="0.11"></circle>
        <circle class="node-core" r="${r}" fill="#0f172a" stroke="${col}" stroke-width="${isSymbol && n.role === 'hub' ? 2.5 : 2}"></circle>
        <circle r="${Math.max(3, r * 0.34)}" fill="${col}" opacity="0.9"></circle>
        <text y="${r + 14}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600" font-family="ui-monospace, Menlo, monospace">${esc(shortLabel)}</text>
        <text y="${r + 26}" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="ui-monospace, Menlo, monospace">${esc(subTxt)}</text>
      </g>
    `;
  }).join('');

  function moveTooltip(ev) {
    const pad = 14;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + 300 > window.innerWidth) x = ev.clientX - 310;
    if (y + 110 > window.innerHeight) y = ev.clientY - 100;
    tooltip.style.left = x + 'px';
    tooltip.style.top = y + 'px';
  }

  // Pan, zoom, and node dragging
  let tx = 0, ty = 0, scale = 1;
  function applyTransform() {
    vp.setAttribute('transform', `translate(${tx.toFixed(1)},${ty.toFixed(1)}) scale(${scale.toFixed(3)})`);
  }
  function fitView() {
    if (!rawNodes.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of rawNodes) {
      const p = pos.get(n.id);
      minX = Math.min(minX, p.x - 85); maxX = Math.max(maxX, p.x + 85);
      minY = Math.min(minY, p.y - 60); maxY = Math.max(maxY, p.y + 60);
    }
    const rect = svg.getBoundingClientRect();
    const gw = Math.max(100, maxX - minX), gh = Math.max(100, maxY - minY);
    scale = Math.min(1.25, Math.min((rect.width - 40) / gw, (rect.height - 50) / gh));
    tx = (rect.width - gw * scale) / 2 - minX * scale;
    ty = (rect.height - gh * scale) / 2 - minY * scale;
    applyTransform();
  }
  requestAnimationFrame(fitView);

  let panStart = null;
  let dragNode = null;
  let didDrag = false;

  svg.addEventListener('wheel', ev => {
    ev.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const factor = ev.deltaY < 0 ? 1.12 : 0.89;
    const next = Math.max(0.25, Math.min(3.5, scale * factor));
    tx = mx - (mx - tx) * (next / scale);
    ty = my - (my - ty) * (next / scale);
    scale = next;
    applyTransform();
  }, { passive: false });

  svg.addEventListener('mousedown', ev => {
    if (ev.target.closest('.node-g')) return;
    panStart = { x: ev.clientX - tx, y: ev.clientY - ty };
    svg.classList.add('dragging');
  });

  if (window.__cgAbort) window.__cgAbort.abort();
  window.__cgAbort = new AbortController();
  const sig = window.__cgAbort.signal;

  window.addEventListener('mousemove', ev => {
    if (dragNode) {
      didDrag = true;
      const rect = svg.getBoundingClientRect();
      const nx = (ev.clientX - rect.left - tx) / scale;
      const ny = (ev.clientY - rect.top - ty) / scale;
      pos.set(dragNode.id, { x: nx, y: ny });
      dragNode.el.setAttribute('transform', `translate(${nx.toFixed(1)},${ny.toFixed(1)})`);
      for (const item of edgeEls) {
        if (item.e.source === dragNode.id || item.e.target === dragNode.id) {
          const d = edgePathD(item.e);
          item.base.setAttribute('d', d);
          item.anim.setAttribute('d', d);
        }
      }
      return;
    }
    if (panStart) {
      tx = ev.clientX - panStart.x;
      ty = ev.clientY - panStart.y;
      applyTransform();
    }
  }, { signal: sig });

  window.addEventListener('mouseup', () => {
    panStart = null;
    dragNode = null;
    svg.classList.remove('dragging');
  }, { signal: sig });

  document.getElementById('zoomIn').addEventListener('click', () => { scale = Math.min(3.5, scale * 1.2); applyTransform(); });
  document.getElementById('zoomOut').addEventListener('click', () => { scale = Math.max(0.25, scale * 0.83); applyTransform(); });
  document.getElementById('zoomFit').addEventListener('click', fitView);

  // Node interactions + highlighting
  function applyHighlight() {
    const q = state.search.trim().toLowerCase();
    const activeId = state.selectedId;
    const activeSet = new Set();

    if (activeId) {
      activeSet.add(activeId);
      for (const e of edges) {
        if (e.source === activeId) activeSet.add(e.target);
        if (e.target === activeId) activeSet.add(e.source);
      }
    } else if (q) {
      for (const n of rawNodes) {
        const hay = (n.label + ' ' + (n.file || '') + ' ' + (n.module || '')).toLowerCase();
        if (hay.includes(q)) activeSet.add(n.id);
      }
    }

    const filtering = Boolean(activeId || q);
    nodesLayer.querySelectorAll('.node-g').forEach(g => {
      const id = g.dataset.id;
      const isSel = id === activeId;
      g.classList.toggle('dimmed', filtering && !activeSet.has(id));
      g.querySelector('.node-core').setAttribute('stroke-width', isSel ? '3.6' : '2');
    });
    for (const item of edgeEls) {
      const hit = activeId
        ? (item.e.source === activeId || item.e.target === activeId)
        : (activeSet.has(item.e.source) || activeSet.has(item.e.target));
      item.g.classList.toggle('dimmed', filtering && !hit);
    }
  }

  nodesLayer.querySelectorAll('.node-g').forEach(g => {
    const id = g.dataset.id;
    const node = rawNodes.find(n => n.id === id);
    g.addEventListener('mousedown', ev => {
      ev.stopPropagation();
      didDrag = false;
      dragNode = { id, el: g };
    });
    g.addEventListener('click', ev => {
      ev.stopPropagation();
      if (didDrag) return;
      state.selectedId = (state.selectedId === id) ? null : id;
      applyHighlight();
      renderInspector(repo, isSymbol, rawNodes, edges);
    });
    g.addEventListener('mouseenter', ev => {
      tooltip.style.display = 'block';
      if (isSymbol) {
        tooltip.innerHTML = `<div class="tt-title">${esc(node.label)} (${esc(node.kind)})</div><div class="tt-meta">${esc(node.file)}:${node.line}<br>${fmt(node.inDegree)} callers · ${fmt(node.outDegree)} callees</div>`;
      } else {
        tooltip.innerHTML = `<div class="tt-title">${esc(node.label)}</div><div class="tt-meta">${fmt(node.files)} files · ${fmt(node.nodes)} symbols · ${fmt(node.routes)} routes<br>${fmt(node.inEdges)} in · ${fmt(node.outEdges)} out edges</div>`;
      }
      moveTooltip(ev);
    });
    g.addEventListener('mousemove', moveTooltip);
    g.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
  });

  svg.addEventListener('click', () => {
    if (state.selectedId) {
      state.selectedId = null;
      applyHighlight();
      renderInspector(repo, isSymbol, rawNodes, edges);
    }
  });

  // Search binding
  const searchInput = document.getElementById('searchInput');
  searchInput.oninput = () => {
    state.search = searchInput.value;
    applyHighlight();
  };

  applyHighlight();
  renderInspector(repo, isSymbol, rawNodes, edges);
}

function renderInspector(repo, isSymbol, nodes, edges) {
  const insp = document.getElementById('inspector');
  const node = state.selectedId ? nodes.find(n => n.id === state.selectedId) : null;

  if (!node) {
    const s = repo.stats;
    insp.innerHTML = `
      <div class="insp-head">
        <div>
          <h2 class="insp-title">${esc(repo.title)}</h2>
          <div class="mono" style="color:var(--faint);font-size:11px;margin-top:2px">${esc(repo.slug)}</div>
        </div>
        <span class="badge">${s.dbSizeMB.toFixed(1)} MB WAL</span>
      </div>
      <div class="kpi-grid">
        <div class="kpi-cell"><div class="kpi-label">Indexed files</div><div class="kpi-val">${fmt(s.files)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Symbols</div><div class="kpi-val">${fmt(s.nodes)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Directed edges</div><div class="kpi-val">${fmt(s.edges)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Import cycles</div><div class="kpi-val" style="color:${s.cycles > 20 ? 'var(--danger)' : s.cycles > 8 ? 'var(--backend)' : 'var(--ok)'}">${fmt(s.cycles)}</div></div>
      </div>
      <div>
        <div class="sec-title">How to read this graph</div>
        <div style="font-size:12px;color:var(--muted)">Click any node to isolate its upstream callers and downstream dependencies. Drag nodes to rearrange, scroll to zoom, and filter by edge kind above.</div>
      </div>
      <div>
        <div class="sec-title">Top cross-module flows</div>
        <ul class="dashed-list">
          ${repo.moduleGraph.edges.slice(0, 7).map(e => `
            <li class="clickable-row" data-jump="${esc(e.source)}">
              <span class="primary">${esc(e.source)} &rarr; ${esc(e.target)}</span>
              <span class="num" style="color:${e.bidirectional ? 'var(--danger)' : '#7dd3fc'}">${fmt(e.weight)}</span>
            </li>
          `).join('')}
        </ul>
      </div>
      <div>
        <div class="sec-title">Top production hub symbols</div>
        <ul class="dashed-list">
          ${repo.optimizations.topHubs.slice(0, 6).map(h => `
            <li>
              <div style="min-width:0">
                <div class="primary">${esc(h.name)}</div>
                <div class="sub">${esc(h.file)}:${h.line}</div>
              </div>
              <span class="num">${fmt(h.callers)}</span>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
    insp.querySelectorAll('[data-jump]').forEach(el => {
      el.addEventListener('click', () => {
        if (state.view !== 'module') return;
        state.selectedId = el.dataset.jump;
        renderGraphView(repo);
      });
    });
    return;
  }

  if (isSymbol) {
    const incoming = edges.filter(e => e.target === node.id);
    const outgoing = edges.filter(e => e.source === node.id);
    const byId = new Map(nodes.map(n => [n.id, n]));
    insp.innerHTML = `
      <div class="insp-head">
        <div>
          <h2 class="insp-title mono">${esc(node.label)}</h2>
          <div class="mono" style="color:var(--muted);font-size:11px;margin-top:3px;word-break:break-all">${esc(node.file)}:${node.line}</div>
        </div>
        <span class="badge">${esc(node.kind)}</span>
      </div>
      <div class="kpi-grid">
        <div class="kpi-cell"><div class="kpi-label">Direct callers</div><div class="kpi-val" style="color:#38bdf8">${fmt(node.inDegree)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Direct callees</div><div class="kpi-val" style="color:#34d399">${fmt(node.outDegree)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Span (lines)</div><div class="kpi-val">${fmt(node.lines)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Module</div><div class="kpi-val" style="font-size:12px;font-family:var(--mono)">${esc(node.module)}</div></div>
      </div>
      <div>
        <div class="sec-title">Visible callers (${incoming.length})</div>
        <ul class="dashed-list">
          ${incoming.length ? incoming.map(e => {
            const s = byId.get(e.source);
            return `<li class="clickable-row" data-jump="${esc(e.source)}"><div style="min-width:0"><div class="primary">${esc(s?.label || e.source)}</div><div class="sub">${esc(s?.file || '')}</div></div><span class="num">${esc(e.kind)}</span></li>`;
          }).join('') : '<li class="empty-note">None in current hub slice</li>'}
        </ul>
      </div>
      <div>
        <div class="sec-title">Visible callees (${outgoing.length})</div>
        <ul class="dashed-list">
          ${outgoing.length ? outgoing.map(e => {
            const t = byId.get(e.target);
            return `<li class="clickable-row" data-jump="${esc(e.target)}"><div style="min-width:0"><div class="primary">${esc(t?.label || e.target)}</div><div class="sub">${esc(t?.file || '')}</div></div><span class="num">${esc(e.kind)}</span></li>`;
          }).join('') : '<li class="empty-note">None in current hub slice</li>'}
        </ul>
      </div>
    `;
  } else {
    const incoming = edges.filter(e => e.target === node.id).sort((a, b) => b.weight - a.weight);
    const outgoing = edges.filter(e => e.source === node.id).sort((a, b) => b.weight - a.weight);
    insp.innerHTML = `
      <div class="insp-head">
        <div>
          <h2 class="insp-title mono">${esc(node.label)}</h2>
          <div style="font-size:11.5px;color:var(--muted);margin-top:2px">${fmt(node.sizeKB)} KB source · ${fmt(node.routes)} routes</div>
        </div>
        <span class="badge" style="color:${LAYER_COLORS[node.layer] || '#94a3b8'}">${esc(node.layer)}</span>
      </div>
      <div class="kpi-grid">
        <div class="kpi-cell"><div class="kpi-label">Files</div><div class="kpi-val">${fmt(node.files)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Symbols</div><div class="kpi-val">${fmt(node.nodes)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Incoming edges</div><div class="kpi-val" style="color:#38bdf8">${fmt(node.inEdges)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Outgoing edges</div><div class="kpi-val" style="color:#a78bfa">${fmt(node.outEdges)}</div></div>
      </div>
      <div>
        <div class="sec-title">Incoming flows (${incoming.length})</div>
        <ul class="dashed-list">
          ${incoming.length ? incoming.slice(0, 7).map(e => `
            <li class="clickable-row" data-jump="${esc(e.source)}">
              <span class="primary">${esc(e.source)}</span>
              <span class="num" style="color:${e.bidirectional ? 'var(--danger)' : '#38bdf8'}">${fmt(e.weight)}${e.bidirectional ? ' ↔' : ''}</span>
            </li>
          `).join('') : '<li class="empty-note">No incoming cross-module flows</li>'}
        </ul>
      </div>
      <div>
        <div class="sec-title">Outgoing flows (${outgoing.length})</div>
        <ul class="dashed-list">
          ${outgoing.length ? outgoing.slice(0, 7).map(e => `
            <li class="clickable-row" data-jump="${esc(e.target)}">
              <span class="primary">${esc(e.target)}</span>
              <span class="num" style="color:${e.bidirectional ? 'var(--danger)' : '#a78bfa'}">${fmt(e.weight)}${e.bidirectional ? ' ↔' : ''}</span>
            </li>
          `).join('') : '<li class="empty-note">No outgoing cross-module flows</li>'}
        </ul>
      </div>
      <div>
        <div class="sec-title">Top hub symbols in module</div>
        <ul class="dashed-list">
          ${node.topSymbols.length ? node.topSymbols.map(s => `
            <li>
              <div style="min-width:0">
                <div class="primary">${esc(s.name)} <span style="color:var(--faint)">(${esc(s.kind)})</span></div>
                <div class="sub">${esc(s.file)}:${s.line}</div>
              </div>
              <span class="num">${fmt(s.callers)}</span>
            </li>
          `).join('') : '<li class="empty-note">No domain hubs recorded</li>'}
        </ul>
      </div>
      <div>
        <div class="sec-title">Highest-traffic files</div>
        <ul class="dashed-list">
          ${node.topFiles.map(f => `
            <li>
              <div style="min-width:0">
                <div class="primary">${esc(f.path)}</div>
                <div class="sub">${fmt(f.nodes)} symbols · ${f.kb} KB</div>
              </div>
              <span class="num">${fmt(f.degree)} deg</span>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  }

  insp.querySelectorAll('[data-jump]').forEach(el => {
    el.addEventListener('click', () => {
      state.selectedId = el.dataset.jump;
      renderGraphView(repo);
    });
  });
}

/* ==================== OPTIMIZATIONS VIEW ==================== */
function renderOptimizations(repo) {
  const ws = document.getElementById('workspace');
  const s = repo.stats;
  const o = repo.optimizations;
  const cfg = {};
  if (o.suggestedConfig.exclude.length) cfg.exclude = o.suggestedConfig.exclude;
  if (o.suggestedConfig.deprioritize.length) cfg.deprioritize = o.suggestedConfig.deprioritize;
  const cfgStr = JSON.stringify(cfg, null, 2);
  const totalNoisePct = o.bloat.reduce((sum, b) => sum + b.pctNodes, 0).toFixed(1);

  ws.innerHTML = `
    <div class="scroll-view">
      <div class="container">
        <div class="metrics-strip">
          <div class="metric-box"><div class="lbl">Index DB size</div><div class="val">${s.dbSizeMB.toFixed(1)} MB</div><div class="note">${fmt(s.files)} files · ${fmt(s.nodes)} nodes</div></div>
          <div class="metric-box"><div class="lbl">Index noise share</div><div class="val" style="color:#f472b6">${totalNoisePct}%</div><div class="note">Generated, tests, scripts, seeds</div></div>
          <div class="metric-box"><div class="lbl">Circular import cycles</div><div class="val" style="color:${s.cycles > 20 ? 'var(--danger)' : s.cycles > 8 ? 'var(--backend)' : 'var(--ok)'}">${fmt(s.cycles)}</div><div class="note">Detected by codegraph cycles</div></div>
          <div class="metric-box"><div class="lbl">Files over 600 lines</div><div class="val" style="color:${s.oversizedFiles > 80 ? 'var(--backend)' : 'var(--fg)'}">${fmt(s.oversizedFiles)}</div><div class="note">Above CLAUDE.md module cap</div></div>
          <div class="metric-box"><div class="lbl">Bidirectional module pairs</div><div class="val" style="color:${o.bidirectionalModules.length ? 'var(--danger)' : 'var(--ok)'}">${o.bidirectionalModules.length}</div><div class="note">Mutual traffic >= 10 each way</div></div>
          <div class="metric-box"><div class="lbl">Unresolved refs</div><div class="val">${fmt(s.unresolvedRefs)}</div><div class="note">Dynamic or indirect calls</div></div>
        </div>

        <div class="two-col">
          <div class="panel">
            <h2>CodeGraph index tuning (codegraph.json)</h2>
            <p class="p-sub">Drop generated files from the index and deprioritize scripts/seeds so real app symbols rank first</p>
            ${o.bloat.length ? o.bloat.map(b => `
              <div class="bar-row">
                <div class="bar-top">
                  <span><strong class="mono">${esc(b.bucket)}</strong> <span class="badge ${b.action === 'exclude' ? 'tag-exclude' : 'tag-deprio'}" style="margin-left:6px">${esc(b.action)}</span></span>
                  <span class="mono" style="color:var(--muted)">${fmt(b.files)} files · ${fmt(b.nodes)} nodes (${b.pctNodes}%)</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(3, b.pctNodes * 3))}%;background:${b.action === 'exclude' ? '#fb7185' : '#f59e0b'}"></div></div>
                <div style="font-size:11px;color:var(--faint)">${esc(b.reason)}</div>
              </div>
            `).join('') : '<div class="empty-note">Minimal index bloat detected.</div>'}

            <div class="code-box">
              <button class="copy-btn" id="copyCfg">Copy codegraph.json</button>
              <pre style="margin:0">${esc(cfgStr)}</pre>
            </div>
          </div>

          <div class="panel">
            <h2>Circular import cycles (${fmt(o.cyclesCount)})</h2>
            <p class="p-sub">First ${o.cyclesSample.length} cycles returned by <span class="mono">codegraph cycles --json</span></p>
            ${o.cyclesSample.length ? o.cyclesSample.map(c => `
              <div class="cycle-chain">
                ${c.map((f, i) => `<span class="cycle-node">${esc(f)}</span>${i < c.length - 1 ? '<span class="cycle-arrow">&rarr;</span>' : ''}`).join('')}
                <span class="cycle-arrow">&rarr;</span>
                <span class="cycle-node" style="opacity:0.6">${esc(c[0])}</span>
              </div>
            `).join('') : '<div class="empty-note">Zero circular import cycles detected.</div>'}
          </div>
        </div>

        <div class="two-col">
          <div class="panel">
            <h2>Oversized hand-written files (&gt;600 lines)</h2>
            <p class="p-sub">Excludes tests and generated files; prime candidates for module extraction</p>
            ${o.oversizedFiles.length ? `
              <table class="clean">
                <thead><tr><th>File</th><th>Module</th><th class="num-col">Lines</th><th class="num-col">Symbols</th></tr></thead>
                <tbody>
                  ${o.oversizedFiles.map(f => `
                    <tr>
                      <td class="mono">${esc(f.file)}</td>
                      <td class="mono" style="color:var(--muted)">${esc(f.module)}</td>
                      <td class="num-col" style="color:${f.lines > 2000 ? 'var(--danger)' : 'var(--backend)'}">${fmt(f.lines)}</td>
                      <td class="num-col">${fmt(f.symbols)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : '<div class="empty-note">No hand-written files over 600 lines found.</div>'}
          </div>

          <div class="panel">
            <h2>Bidirectional coupling and unresolved hotspots</h2>
            <p class="p-sub">Module pairs with heavy two-way dependencies plus files with the most unresolved refs</p>
            <div class="sec-title">Bidirectional module pairs</div>
            ${o.bidirectionalModules.length ? `
              <table class="clean" style="margin-bottom:14px">
                <thead><tr><th>Module A</th><th>Module B</th><th class="num-col">A &rarr; B</th><th class="num-col">B &rarr; A</th></tr></thead>
                <tbody>
                  ${o.bidirectionalModules.map(b => `
                    <tr>
                      <td class="mono">${esc(b.a)}</td>
                      <td class="mono">${esc(b.b)}</td>
                      <td class="num-col">${fmt(b.aToB)}</td>
                      <td class="num-col" style="color:var(--danger)">${fmt(b.bToA)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : '<div class="empty-note" style="margin-bottom:14px">No heavily coupled bidirectional module pairs.</div>'}

            <div class="sec-title">Unresolved reference hotspots</div>
            <table class="clean">
              <thead><tr><th>File</th><th class="num-col">Unresolved</th></tr></thead>
              <tbody>
                ${o.unresolvedHotspots.slice(0, 6).map(u => `
                  <tr><td class="mono">${esc(u.file)}</td><td class="num-col">${fmt(u.count)}</td></tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  const copyBtn = document.getElementById('copyCfg');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(cfgStr).then(() => {
        copyBtn.textContent = 'Copied';
        setTimeout(() => { copyBtn.textContent = 'Copy codegraph.json'; }, 1400);
      });
    });
  }
}

function render() {
  renderRepoBar();
  syncSubBar();
  if (state.repo === 'overview') {
    renderOverview();
    return;
  }
  const repo = getActiveRepo();
  if (!repo) { state.repo = 'overview'; renderOverview(); return; }
  if (state.view === 'opt') {
    renderOptimizations(repo);
  } else {
    renderGraphView(repo);
  }
}

// Wire toolbar events
document.querySelectorAll('#viewTabs .seg-btn').forEach(b => {
  b.addEventListener('click', () => {
    state.view = b.dataset.view;
    state.selectedId = null;
    if (state.view === 'symbol' && (state.edgeFilter === 'imports' || state.edgeFilter === 'bidir')) {
      state.edgeFilter = 'all';
    }
    writeHash();
    render();
  });
});

document.querySelectorAll('#graphControls [data-edge]').forEach(b => {
  b.addEventListener('click', () => {
    state.edgeFilter = b.dataset.edge;
    render();
  });
});

document.getElementById('layoutBtn').addEventListener('click', () => {
  state.layout = state.layout === 'layered' ? 'force' : 'layered';
  render();
});

document.getElementById('motionBtn').addEventListener('click', () => {
  state.motion = !state.motion;
  const st = document.getElementById('graphStage');
  if (st) st.classList.toggle('flow-paused', !state.motion);
  document.getElementById('motionBtn').classList.toggle('active', state.motion);
});

if (DATA.repos.length === 1) state.repo = DATA.repos[0].slug;
readHash();
initHeader();
render();
</script>
</body>
</html>
"""

def main():
    ap = argparse.ArgumentParser(description="Build self-contained CodeGraph HTML Explorer.")
    ap.add_argument("--data", default="/tmp/code-tune-graph.json", help="Input JSON from extract-graph.py")
    ap.add_argument("--out", default="/tmp/code-tune-explorer.html", help="Output HTML path")
    args = ap.parse_args()
    data_path = Path(args.data).expanduser()
    out_html = Path(args.out).expanduser()
    out_html.parent.mkdir(parents=True, exist_ok=True)
    raw = json.loads(data_path.read_text(encoding="utf-8"))
    payload = json.dumps(raw, separators=(",", ":")).replace("\u2014", ",").replace("\u2013", "-")
    html = TEMPLATE.replace("__DATA_JSON__", payload)
    out_html.write_text(html, encoding="utf-8")
    print(f"Wrote {out_html} ({round(out_html.stat().st_size / 1024, 1)} KB)")

if __name__ == "__main__":
    main()
