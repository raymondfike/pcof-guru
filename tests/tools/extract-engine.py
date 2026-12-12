#!/usr/bin/env python3
"""Copy the Estimate Guru pricing engine (pure JS, no DOM) out of apps/estimate-guru/index.html.
Used by build-fixtures.js (Node) and inlined into Paint Guru's Test Guru so tests run the same engine."""
import re, sys, pathlib, hashlib
root = pathlib.Path(__file__).resolve().parents[2]
html = (root / "apps/estimate-guru/index.html").read_text()
a = html.index("/* Paint Corps Frisco estimator")
b = html.index("if (typeof module !== 'undefined') module.exports = globalThis.PCEstimator;", a)
eng = html[a:b] + "if (typeof module !== 'undefined') module.exports = globalThis.PCEstimator;\n"
ver = re.search(r'title="Estimate Guru version (\d+)', html)
out = root / "tests/tools/engine.js"
out.write_text(eng)
print("engine", len(eng), "bytes; Estimate Guru v" + (ver.group(1) if ver else "?"), hashlib.sha256(eng.encode()).hexdigest()[:12])
