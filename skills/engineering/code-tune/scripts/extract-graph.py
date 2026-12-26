#!/usr/bin/env python3
"""Extract module flow graphs, symbol hubs, cycles, monoliths, and index bloat
from one or more CodeGraph-indexed repositories into a single JSON file.

Usage:
  python3 extract-graph.py --repos /path/to/repo1 /path/to/repo2 --out /tmp/code-tune-graph.json
"""

import argparse
import json
import sqlite3
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

NOISE_SYMBOL_NAMES = {
    "default", "index", "handler", "GET", "POST", "PUT", "DELETE", "PATCH",
    "cn", "clsx", "render", "useEffect", "useState", "useMemo", "useCallback",
    "constructor", "toString", "valueOf", "get", "set", "run", "main", "init",
    "Page", "Layout", "Loading", "Error", "Metadata", "metadata", "props",
}


def classify_module(rel_path: str, is_monorepo: bool) -> str:
    parts = rel_path.split("/")
    if len(parts) == 1:
        return "(root)"
    top = parts[0]
    if is_monorepo and top in ("apps", "packages", "extensions", "services", "libs", "plugins"):
        if len(parts) == 2:
            return f"{top}/{parts[1]}"
        sub = parts[2]
        if sub in ("convex", "convex-out", "server", "api", "backend"):
            return f"{top}/{parts[1]}/{sub}"
        if sub == "src" and len(parts) >= 4 and parts[3] in (
            "app", "components", "lib", "hooks", "routes", "pages", "features", "modules", "store", "services"
        ):
            return f"{top}/{parts[1]}/src/{parts[3]}"
        return f"{top}/{parts[1]}"
    if top in ("src", "app", "convex", "convex-out", "packages", "lib", "server", "client", "web", "mobile", "api"):
        if len(parts) >= 3 and parts[1] not in ("index.ts", "index.tsx"):
            return f"{top}/{parts[1]}"
        return top
    return top


def infer_layer(mod: str) -> str:
    m = mod.lower()
    if any(k in m for k in ("test", "__tests__", "e2e", "spec", "qa")):
        return "tests"
    if any(k in m for k in ("mobile", "expo", "ios", "android")):
        return "mobile"
    if any(k in m for k in ("convex", "api", "server", "backend", "worker", "supabase", "prisma", "db", "auth", "functions")):
        return "backend"
    if any(k in m for k in ("packages/", "design", "ui", "shared", "common", "lib", "utils", "types", "hooks", "core", "sdk")):
        return "shared"
    if any(k in m for k in ("script", "agent-skills", "docker", "infra", "tools", "docs", "extension", "plugin", "cli", "(root)")):
        return "tooling"
    return "frontend"


def is_test_or_noise_path(p: str) -> bool:
    pl = p.lower()
    return any(x in pl for x in (
        "__tests__", "/tests/", "/test/", ".test.", ".spec.", "/fixtures/", "__fixtures__",
        "/_generated/", "/generated/", ".generated.", ".gen.", ".d.ts", "agent-skills/",
        "/scripts/", "/demos/", "/examples/", "/seed/", "/mock", "stories.", "/fonts/"
    ))


def get_cycles(repo_dir: Path):
    try:
        res = subprocess.run(
            ["codegraph", "cycles", "--json"],
            cwd=str(repo_dir),
            capture_output=True,
            text=True,
            timeout=45,
        )
        txt = res.stdout.strip()
        if not txt:
            return []
        data = json.loads(txt)
        if isinstance(data, dict):
            return data.get("cycles") or data.get("items") or []
        return data if isinstance(data, list) else []
    except Exception as e:
        return [{"error": str(e)}]


def analyze_repo(repo_path: Path):
    slug = repo_path.name
    real_dir = repo_path.resolve()
    title = slug.replace("-", " ").replace("_", " ").title()
    db_path = real_dir / ".codegraph" / "codegraph.db"
    if not db_path.exists():
        raise FileNotFoundError(f"Missing {db_path}; run `codegraph init --yes` in {real_dir} first")

    db_size_mb = round(sum(f.stat().st_size for f in (real_dir / ".codegraph").glob("codegraph.db*")) / (1024 * 1024), 2)

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = conn.cursor()

    total_files = cur.execute("SELECT COUNT(*) FROM files").fetchone()[0]
    total_nodes = cur.execute("SELECT COUNT(*) FROM nodes").fetchone()[0]
    total_edges = cur.execute("SELECT COUNT(*) FROM edges").fetchone()[0]
    unresolved_count = cur.execute("SELECT COUNT(*) FROM unresolved_refs").fetchone()[0]

    langs = dict(cur.execute("SELECT language, COUNT(*) FROM files GROUP BY language ORDER BY COUNT(*) DESC").fetchall())
    edge_kinds = dict(cur.execute("SELECT kind, COUNT(*) FROM edges GROUP BY kind ORDER BY COUNT(*) DESC").fetchall())
    node_kinds = dict(cur.execute("SELECT kind, COUNT(*) FROM nodes GROUP BY kind ORDER BY COUNT(*) DESC").fetchall())

    top_dirs = Counter()
    all_files = cur.execute("SELECT path, language, size, node_count, generated, errors FROM files").fetchall()
    for p, _lang, _sz, _nc, _gen, _errs in all_files:
        top_dirs[p.split("/")[0]] += 1
    is_monorepo = (top_dirs.get("apps", 0) + top_dirs.get("packages", 0)) > total_files * 0.35

    file_to_mod = {}
    mod_stats = defaultdict(lambda: {"files": 0, "nodes": 0, "size": 0, "routes": 0})
    bloat_buckets = defaultdict(lambda: {"files": 0, "nodes": 0, "sizeKB": 0.0, "reason": "", "action": ""})
    zero_symbol_files = []
    error_files = []

    for p, lang, sz, nc, gen, errs in all_files:
        mod = classify_module(p, is_monorepo)
        file_to_mod[p] = mod
        ms = mod_stats[mod]
        ms["files"] += 1
        ms["nodes"] += nc
        ms["size"] += sz
        if nc == 0:
            zero_symbol_files.append((p, lang, sz))
        if errs and errs not in ("[]", "null", ""):
            error_files.append(p)

        pl = p.lower()
        if "/_generated/" in pl or "/generated/" in pl or ".generated." in pl or ".gen." in pl or gen:
            b = bloat_buckets["generated_code"]
            b["files"] += 1; b["nodes"] += nc; b["sizeKB"] += sz / 1024
            b["reason"] = "Auto-generated bindings or lookup tables inflate the index and duplicate real definitions"
            b["action"] = "exclude"
        elif "__tests__" in pl or "/tests/" in pl or "/test/" in pl or ".test." in pl or ".spec." in pl or "/fixtures/" in pl or "__fixtures__" in pl:
            b = bloat_buckets["tests_and_fixtures"]
            b["files"] += 1; b["nodes"] += nc; b["sizeKB"] += sz / 1024
            b["reason"] = "Test files and fixtures add heavy symbol noise; deprioritize so app code ranks first"
            b["action"] = "deprioritize"
        elif pl.startswith("agent-skills/") or "/agent-skills/" in pl:
            b = bloat_buckets["agent_skills"]
            b["files"] += 1; b["nodes"] += nc; b["sizeKB"] += sz / 1024
            b["reason"] = "Skill templates and helpers reuse generic names that can outrank product code"
            b["action"] = "deprioritize"
        elif pl.startswith("scripts/") or "/scripts/" in pl:
            b = bloat_buckets["scripts_and_tools"]
            b["files"] += 1; b["nodes"] += nc; b["sizeKB"] += sz / 1024
            b["reason"] = "One-off scripts reuse generic helper names (run, main, sync, check)"
            b["action"] = "deprioritize"
        elif "/seed/" in pl or "demo" in pl or "mock" in pl:
            b = bloat_buckets["seeds_and_demos"]
            b["files"] += 1; b["nodes"] += nc; b["sizeKB"] += sz / 1024
            b["reason"] = "Seed, demo, and mock datasets inflate property and constant nodes"
            b["action"] = "deprioritize"

    sorted_mods = sorted(mod_stats.items(), key=lambda kv: kv[1]["nodes"], reverse=True)
    keep_mods = set(m for m, _ in sorted_mods[:22])
    if len(sorted_mods) > 22:
        merged = {}
        final_stats = defaultdict(lambda: {"files": 0, "nodes": 0, "size": 0, "routes": 0})
        for p, m in file_to_mod.items():
            merged[p] = m if m in keep_mods else "(other)"
        for p, _lang, sz, nc, _gen, _errs in all_files:
            nm = merged[p]
            final_stats[nm]["files"] += 1
            final_stats[nm]["nodes"] += nc
            final_stats[nm]["size"] += sz
        file_to_mod = merged
        mod_stats = final_stats

    oversized_files = []
    for fpath, max_line, ncnt in cur.execute("""
        SELECT file_path, MAX(end_line) AS lines, COUNT(*) AS cnt
        FROM nodes WHERE kind != 'import'
        GROUP BY file_path HAVING MAX(end_line) > 600
        ORDER BY MAX(end_line) DESC LIMIT 30
    """):
        if not is_test_or_noise_path(fpath):
            oversized_files.append({"file": fpath, "lines": max_line, "symbols": ncnt, "module": file_to_mod.get(fpath, "")})
    oversized_total = cur.execute("""
        SELECT COUNT(*) FROM (
            SELECT file_path FROM nodes WHERE kind != 'import'
            GROUP BY file_path HAVING MAX(end_line) > 600
        )
    """).fetchone()[0]

    routes_sample = []
    for name, fpath, sline in cur.execute("SELECT name, file_path, start_line FROM nodes WHERE kind='route' ORDER BY file_path LIMIT 400"):
        m = file_to_mod.get(fpath)
        if m:
            mod_stats[m]["routes"] += 1
        if len(routes_sample) < 30:
            routes_sample.append({"route": name, "file": fpath, "line": sline, "module": m or ""})

    node_map = {
        nid: (fp, kd, nm, sl, el)
        for nid, fp, kd, nm, sl, el in cur.execute("SELECT id, file_path, kind, name, start_line, end_line FROM nodes")
    }

    mod_edges = defaultdict(Counter)
    mod_in, mod_out = Counter(), Counter()
    sym_in, sym_out = Counter(), Counter()
    sym_callers, sym_callees = defaultdict(set), defaultdict(set)
    file_in, file_out = Counter(), Counter()
    nav_flows = []

    for src, dst, kind in cur.execute("SELECT source, target, kind FROM edges WHERE kind != 'contains'"):
        s_info = node_map.get(src)
        d_info = node_map.get(dst)
        if not s_info or not d_info:
            continue
        sf, _sk, sn, _ssl, _ = s_info
        df, dk, dn, _dsl, _ = d_info
        if sf == df:
            continue
        sm, dm = file_to_mod.get(sf), file_to_mod.get(df)
        file_out[sf] += 1
        file_in[df] += 1
        if sm and dm and sm != dm:
            mod_edges[(sm, dm)][kind] += 1
            mod_out[sm] += 1
            mod_in[dm] += 1
        if kind in ("calls", "references", "navigates", "instantiates") and dk in ("function", "component", "class", "method", "route"):
            sym_in[dst] += 1
            sym_out[src] += 1
            if len(sym_callers[dst]) < 8:
                sym_callers[dst].add((src, kind))
            if len(sym_callees[src]) < 8:
                sym_callees[src].add((dst, kind))
        if kind == "navigates" and len(nav_flows) < 25:
            nav_flows.append({"from": f"{sn} ({sf})", "to": f"{dn} ({df})", "fromMod": sm, "toMod": dm})

    mod_files_rank = defaultdict(list)
    for p, _lang, sz, nc, _gen, _errs in all_files:
        m = file_to_mod.get(p)
        if m:
            mod_files_rank[m].append((file_in[p] + file_out[p], nc, p, round(sz / 1024, 1)))

    mod_syms_rank = defaultdict(list)
    for nid, deg in sym_in.most_common(400):
        fp, kd, nm, sl, _el = node_map[nid]
        if nm in NOISE_SYMBOL_NAMES or len(nm) <= 2 or is_test_or_noise_path(fp):
            continue
        m = file_to_mod.get(fp)
        if m and len(mod_syms_rank[m]) < 6:
            mod_syms_rank[m].append({"name": nm, "kind": kd, "file": fp, "line": sl, "callers": deg, "callees": sym_out[nid]})

    module_nodes = []
    for m, st in sorted(mod_stats.items(), key=lambda kv: kv[1]["nodes"], reverse=True):
        top_f = sorted(mod_files_rank[m], reverse=True)[:5]
        module_nodes.append({
            "id": m, "label": m, "layer": infer_layer(m),
            "files": st["files"], "nodes": st["nodes"], "routes": st["routes"],
            "sizeKB": round(st["size"] / 1024, 1),
            "inEdges": mod_in[m], "outEdges": mod_out[m],
            "topFiles": [{"path": x[2], "degree": x[0], "nodes": x[1], "kb": x[3]} for x in top_f],
            "topSymbols": mod_syms_rank[m],
        })

    edge_list, bidirectional_pairs, seen_pairs = [], [], set()
    for (sm, dm), cnts in sorted(mod_edges.items(), key=lambda kv: sum(kv[1].values()), reverse=True)[:70]:
        total_w = sum(cnts.values())
        rev_w = sum(mod_edges.get((dm, sm), Counter()).values())
        edge_list.append({
            "source": sm, "target": dm, "weight": total_w,
            "calls": cnts.get("calls", 0), "imports": cnts.get("imports", 0),
            "references": cnts.get("references", 0), "navigates": cnts.get("navigates", 0),
            "bidirectional": rev_w > 0,
        })
        pair = tuple(sorted((sm, dm)))
        if rev_w >= 10 and total_w >= 10 and pair not in seen_pairs:
            seen_pairs.add(pair)
            bidirectional_pairs.append({"a": sm, "b": dm, "aToB": total_w, "bToA": rev_w, "total": total_w + rev_w})
    bidirectional_pairs.sort(key=lambda x: x["total"], reverse=True)

    hub_ids = []
    for nid, _deg in sym_in.most_common(250):
        fp, _kd, nm, _sl, _el = node_map[nid]
        if nm in NOISE_SYMBOL_NAMES or len(nm) <= 2 or is_test_or_noise_path(fp):
            continue
        hub_ids.append(nid)
        if len(hub_ids) >= 14:
            break

    sym_graph_nodes, sym_graph_edges, seen_se = {}, [], set()

    def add_sym_node(nid, role):
        if nid in sym_graph_nodes:
            if role == "hub":
                sym_graph_nodes[nid]["role"] = "hub"
            return
        fp, kd, nm, sl, el = node_map[nid]
        sym_graph_nodes[nid] = {
            "id": nid, "label": nm, "kind": kd, "role": role,
            "file": fp, "line": sl, "lines": max(1, el - sl + 1),
            "module": file_to_mod.get(fp, ""), "layer": infer_layer(file_to_mod.get(fp, "")),
            "inDegree": sym_in[nid], "outDegree": sym_out[nid],
        }

    for hid in hub_ids:
        add_sym_node(hid, "hub")
        added_c = 0
        for cid, ekind in sorted(sym_callers[hid], key=lambda x: sym_in[x[0]] + sym_out[x[0]], reverse=True):
            cf, ck, cn, _, _ = node_map[cid]
            if cn in NOISE_SYMBOL_NAMES or is_test_or_noise_path(cf) or ck == "import":
                continue
            add_sym_node(cid, "caller")
            if (cid, hid, ekind) not in seen_se:
                seen_se.add((cid, hid, ekind))
                sym_graph_edges.append({"source": cid, "target": hid, "kind": ekind})
            added_c += 1
            if added_c >= 2:
                break
        for tid, ekind in sorted(sym_callees[hid], key=lambda x: sym_in[x[0]], reverse=True):
            tf, tk, tn, _, _ = node_map[tid]
            if tn in NOISE_SYMBOL_NAMES or is_test_or_noise_path(tf) or tk == "import":
                continue
            add_sym_node(tid, "callee")
            if (hid, tid, ekind) not in seen_se:
                seen_se.add((hid, tid, ekind))
                sym_graph_edges.append({"source": hid, "target": tid, "kind": ekind})
            break

    sel_set = set(sym_graph_nodes.keys())
    for nid in list(sel_set):
        for tid, ekind in sym_callees[nid]:
            if tid in sel_set and tid != nid and (nid, tid, ekind) not in seen_se:
                seen_se.add((nid, tid, ekind))
                sym_graph_edges.append({"source": nid, "target": tid, "kind": ekind})

    unresolved_hotspots = [
        {"module": file_to_mod.get(fp, fp.split("/")[0]), "file": fp, "count": cnt}
        for fp, cnt in cur.execute("SELECT file_path, COUNT(*) FROM unresolved_refs GROUP BY file_path ORDER BY COUNT(*) DESC LIMIT 8").fetchall()
    ]

    top_hubs_table = []
    for nid, deg in sym_in.most_common(120):
        fp, kd, nm, sl, _el = node_map[nid]
        if nm in NOISE_SYMBOL_NAMES or len(nm) <= 2 or is_test_or_noise_path(fp):
            continue
        top_hubs_table.append({"name": nm, "kind": kd, "file": fp, "line": sl, "callers": deg, "callees": sym_out[nid], "module": file_to_mod.get(fp, "")})
        if len(top_hubs_table) >= 12:
            break

    conn.close()

    cycles_raw = get_cycles(real_dir)
    cycles_clean = []
    if isinstance(cycles_raw, list):
        for c in cycles_raw[:15]:
            if isinstance(c, list):
                cycles_clean.append(c)
            elif isinstance(c, dict):
                cycles_clean.append(c.get("files") or c.get("cycle") or c.get("path") or [str(c)])
    cycles_count = len(cycles_raw) if isinstance(cycles_raw, list) and not (len(cycles_raw) == 1 and isinstance(cycles_raw[0], dict) and "error" in cycles_raw[0]) else 0

    bloat_list, reclaimable_nodes, reclaimable_files = [], 0, 0
    for k, b in sorted(bloat_buckets.items(), key=lambda kv: kv[1]["nodes"], reverse=True):
        pct_nodes = round((b["nodes"] / max(1, total_nodes)) * 100, 1)
        pct_files = round((b["files"] / max(1, total_files)) * 100, 1)
        if b["action"] == "exclude":
            reclaimable_nodes += b["nodes"]
            reclaimable_files += b["files"]
        bloat_list.append({
            "bucket": k, "files": b["files"], "nodes": b["nodes"], "sizeKB": round(b["sizeKB"], 1),
            "pctNodes": pct_nodes, "pctFiles": pct_files, "action": b["action"], "reason": b["reason"],
        })

    excludes, deprioritize = [], []
    if bloat_buckets["generated_code"]["files"] > 0:
        excludes.extend(["**/_generated/api.d.ts", "**/*.generated.*"])
    if zero_symbol_files:
        for ex in sorted(set(Path(x[0]).suffix for x in zero_symbol_files if Path(x[0]).suffix in (".inc", ".properties", ".xml"))):
            excludes.append(f"**/*{ex}")
    if bloat_buckets["agent_skills"]["files"] > 0:
        deprioritize.append("agent-skills/")
    if bloat_buckets["scripts_and_tools"]["files"] > 0:
        deprioritize.extend(["scripts/", "**/scripts/**"])
    if bloat_buckets["tests_and_fixtures"]["files"] > 0:
        deprioritize.extend(["**/__tests__/**", "**/tests/**", "**/fixtures/**", "**/__fixtures__/**"])
    if bloat_buckets["seeds_and_demos"]["files"] > 0:
        deprioritize.extend(["**/seed/**", "**/seeds/**"])

    return {
        "slug": slug, "title": title, "realPath": str(real_dir), "isMonorepo": is_monorepo,
        "stats": {
            "files": total_files, "nodes": total_nodes, "edges": total_edges, "dbSizeMB": db_size_mb,
            "routes": node_kinds.get("route", 0), "navigates": edge_kinds.get("navigates", 0),
            "unresolvedRefs": unresolved_count, "cycles": cycles_count, "oversizedFiles": oversized_total,
            "zeroSymbolFiles": len(zero_symbol_files), "errorFiles": len(error_files),
            "reclaimableNodesPct": round((reclaimable_nodes / max(1, total_nodes)) * 100, 1),
            "reclaimableFiles": reclaimable_files,
        },
        "languages": langs, "edgeKinds": edge_kinds, "nodeKinds": node_kinds,
        "moduleGraph": {"nodes": module_nodes, "edges": edge_list},
        "symbolGraph": {"nodes": list(sym_graph_nodes.values()), "edges": sym_graph_edges},
        "routesSample": routes_sample, "navFlows": nav_flows,
        "optimizations": {
            "cyclesCount": cycles_count, "cyclesSample": cycles_clean,
            "oversizedFiles": oversized_files[:12], "bidirectionalModules": bidirectional_pairs[:8],
            "topHubs": top_hubs_table, "bloat": bloat_list,
            "zeroSymbolSample": [x[0] for x in zero_symbol_files[:8]],
            "unresolvedHotspots": unresolved_hotspots,
            "suggestedConfig": {"exclude": excludes, "deprioritize": deprioritize},
        },
    }


def main():
    ap = argparse.ArgumentParser(description="Extract CodeGraph architecture and optimization data.")
    ap.add_argument("--repos", nargs="+", default=["."], help="One or more repository directories")
    ap.add_argument("--out", default="/tmp/code-tune-graph.json", help="Output JSON path")
    args = ap.parse_args()

    results = []
    for r in args.repos:
        p = Path(r).expanduser().resolve()
        print(f"Analyzing {p.name}...", flush=True)
        results.append(analyze_repo(p))

    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"repos": results}, indent=2), encoding="utf-8")
    print(f"Wrote {out} ({round(out.stat().st_size / 1024, 1)} KB)")
    for r in results:
        s = r["stats"]
        print(
            f"  {r['slug']:20s} files={s['files']:6d} nodes={s['nodes']:7d} edges={s['edges']:7d} "
            f"db={s['dbSizeMB']:7.1f}MB routes={s['routes']:4d} cycles={s['cycles']:3d} >600L={s['oversizedFiles']:4d}"
        )


if __name__ == "__main__":
    main()
