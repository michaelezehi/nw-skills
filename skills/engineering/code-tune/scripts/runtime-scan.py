#!/usr/bin/env python3
"""Scan one or more repos for real Convex and React/Next.js runtime bottlenecks.

Usage:
  python3 runtime-scan.py --repos /path/to/repo1 [repo2 ...] --out /tmp/code-tune-runtime.json
"""

import argparse
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

HEAVY_LIBS = [
    "recharts", "echarts", "chart.js", "@xyflow/react", "reactflow", "@tiptap/",
    "three", "@react-three/", "lottie-web", "jspdf", "pdfjs-dist", "pdf-lib",
    "xlsx", "exceljs", "rrweb-player", "html2canvas", "@puckeditor/core",
    "monaco-editor", "@monaco-editor/", "leaflet", "mapbox-gl",
]
HEAVY_RE = re.compile(r"""^\s*import\s+(?!type\b).*?from\s+['"]([^'"]+)['"]""", re.M)
INLINE_CTX_RE = re.compile(r"""<([A-Z][\w.]*Context(?:\.Provider)?|[A-Z]\w*\.Provider)\b[^>]*\bvalue=\{\{""")
USE_QUERY_RE = re.compile(r"""\buseQuery\s*\(""")
USE_PAG_RE = re.compile(r"""\busePaginatedQuery\s*\(""")
FETCH_IN_EFFECT_RE = re.compile(r"""useEffect\s*\(\s*\([^)]*\)\s*=>\s*\{[\s\S]{0,1200}?\bfetch\s*\(""")
FULL_SCAN_FILTER_RE = re.compile(r"""ctx\.db\.query\(\s*['"]([^'"]+)['"]\s*\)\s*\.filter\(""")
UNBOUNDED_COLLECT_RE = re.compile(r"""ctx\.db\.query\(\s*['"]([^'"]+)['"]\s*\)[\s\S]{0,220}?\.collect\(\)""")
DATE_NOW_QUERY_RE = re.compile(r"""export\s+const\s+(\w+)\s*=\s*(?:internalQuery|query|authedQuery|companyQuery)\s*\(\{[\s\S]{0,1800}?Date\.now\(\)""")
FOR_AWAIT_DB_RE = re.compile(r"""for\s*\([^)]+\)\s*\{[\s\S]{0,450}?\bawait\s+ctx\.db\.(get|query)\(""")


def is_skip_path(rel: str) -> bool:
    rl = rel.lower()
    return any(x in rl for x in (
        "node_modules/", ".next/", "/dist/", "/build/", "/_generated/",
        "__tests__/", "/tests/", "/test/", ".test.", ".spec.", "/fixtures/",
        "agent-skills/", "/scripts/", "/seed/", "/seeds/", "videos/", ".stories.", "storybook"
    ))


def scan_repo(root: Path):
    slug = root.name
    files = subprocess.run(["git", "-C", str(root), "ls-files"], capture_output=True, text=True).stdout.splitlines()

    next_configs = []
    for f in files:
        if re.search(r"(^|/)next\.config\.(ts|mjs|js|cjs)$", f) and not is_skip_path(f):
            txt = (root / f).read_text(errors="ignore")
            next_configs.append({
                "file": f,
                "reactCompiler": "reactCompiler" in txt,
                "optimizePackageImports": "optimizePackageImports" in txt,
            })

    convex_full_scans, convex_n_plus_1, convex_date_now = [], [], []
    convex_unbounded_tables, convex_unbounded_total = Counter(), 0
    react_inline_ctx, react_heavy_imports, react_fetch_effects = [], [], []
    use_query_count, use_pag_count = 0, 0

    for f in files:
        if is_skip_path(f) or not f.endswith((".ts", ".tsx", ".js", ".jsx", ".mjs")):
            continue
        p = root / f
        if not p.is_file():
            continue
        try:
            txt = p.read_text(errors="ignore")
        except Exception:
            continue

        is_convex = "/convex/" in f or f.startswith("convex/")
        if is_convex:
            for m in FULL_SCAN_FILTER_RE.finditer(txt):
                convex_full_scans.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1, "table": m.group(1)})
            for m in UNBOUNDED_COLLECT_RE.finditer(txt):
                if ".withIndex(" not in m.group(0):
                    convex_unbounded_tables[m.group(1)] += 1
                    convex_unbounded_total += 1
            for m in FOR_AWAIT_DB_RE.finditer(txt):
                convex_n_plus_1.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1, "op": m.group(1)})
            for m in DATE_NOW_QUERY_RE.finditer(txt):
                convex_date_now.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1, "handler": m.group(1)})
        else:
            use_query_count += len(USE_QUERY_RE.findall(txt))
            use_pag_count += len(USE_PAG_RE.findall(txt))
            if f.endswith(".tsx"):
                for m in INLINE_CTX_RE.finditer(txt):
                    react_inline_ctx.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1, "provider": m.group(1)})
                is_client_or_ui = "'use client'" in txt[:120] or '"use client"' in txt[:120] or "/components/" in f or "/app/" in f
                if is_client_or_ui:
                    for m in HEAVY_RE.finditer(txt):
                        mod = m.group(1)
                        if any(mod == h or mod.startswith(h) for h in HEAVY_LIBS):
                            react_heavy_imports.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1, "lib": mod})
            for m in FETCH_IN_EFFECT_RE.finditer(txt):
                react_fetch_effects.append({"file": f, "line": txt.count("\n", 0, m.start()) + 1})

    return {
        "slug": slug,
        "path": str(root),
        "hasNodeModules": (root / "node_modules").exists(),
        "nextConfigs": next_configs,
        "convex": {
            "fullTableFilterScans": len(convex_full_scans),
            "fullTableFilterSample": convex_full_scans[:20],
            "unindexedCollects": convex_unbounded_total,
            "unindexedCollectTables": convex_unbounded_tables.most_common(12),
            "nPlusOneLoops": len(convex_n_plus_1),
            "nPlusOneSample": convex_n_plus_1[:20],
            "dateNowInQueries": len(convex_date_now),
            "dateNowSample": convex_date_now[:20],
        },
        "react": {
            "useQueryCount": use_query_count,
            "usePaginatedQueryCount": use_pag_count,
            "inlineContextProviders": len(react_inline_ctx),
            "inlineContextSample": react_inline_ctx[:20],
            "heavyStaticImports": len(react_heavy_imports),
            "heavyStaticSample": react_heavy_imports[:25],
            "fetchInUseEffect": len(react_fetch_effects),
            "fetchInUseEffectSample": react_fetch_effects[:15],
        },
    }


def main():
    ap = argparse.ArgumentParser(description="Scan Convex and React/Next.js runtime bottlenecks.")
    ap.add_argument("--repos", nargs="+", default=["."], help="One or more repository directories")
    ap.add_argument("--out", default="/tmp/code-tune-runtime.json", help="Output JSON path")
    args = ap.parse_args()

    out_list = [scan_repo(Path(r).expanduser().resolve()) for r in args.repos]
    out_path = Path(args.out).expanduser()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps({"repos": out_list}, indent=2), encoding="utf-8")
    print(f"Wrote {out_path}")
    for r in out_list:
        c, rc, nc = r["convex"], r["react"], r["nextConfigs"]
        nc_miss = sum(1 for x in nc if not x["optimizePackageImports"])
        print(
            f"{r['slug']:20s} | CVX: fullScan={c['fullTableFilterScans']:3d} unidxCollect={c['unindexedCollects']:3d} "
            f"N+1={c['nPlusOneLoops']:3d} dateNowQ={c['dateNowInQueries']:3d} | "
            f"REACT: useQ={rc['useQueryCount']:4d}/pag={rc['usePaginatedQueryCount']:2d} "
            f"inlineCtx={rc['inlineContextProviders']:2d} heavyImp={rc['heavyStaticImports']:3d} "
            f"fetchEff={rc['fetchInUseEffect']:2d} nextOptMiss={nc_miss}/{len(nc)}"
        )


if __name__ == "__main__":
    main()
