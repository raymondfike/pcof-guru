#!/usr/bin/env python3
"""Copy the Guru apps into the Lovable app (repo raymondfike/pcof-process-map) as public/guru-apps/*.html.

Each copy gets one script right after <head> that hands the page the Lovable Guru bridge
(window.parent.__guruBridge.claude, see src/lib/guru-bridge.ts in the Lovable repo), so the unchanged app code
reads and writes Lovable Cloud instead of the Claude artifact database. Links between the apps are pointed at
the Lovable routes (/gurus/estimate, /gurus/paint) instead of the claude.ai artifact links.

Usage: python3 tools/export-to-lovable.py [/path/to/pcof-process-map]   (default: ../pcof-process-map next to this repo)
Run after any change to apps/estimate-guru/index.html or apps/paint-guru/index.html, then commit and push the Lovable repo.
"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parents[1]
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "pcof-process-map"
out = dest / "public" / "guru-apps"
out.mkdir(parents=True, exist_ok=True)
SHIM = ('<script>/* Lovable Guru bridge (tools/export-to-lovable.py) */(function(){try{var b=window.parent&&window.parent!==window&&window.parent.__guruBridge;'
        'if(b&&b.claude){window.claude=b.claude;window.__guruLovable=true;}}catch(e){}})();</script>')
LINKS = {"https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E": "/gurus/estimate",
         "https://claude.ai/code/artifact/f7c4f25d-3f24-4d4c-b7e9-3d8314c04801": "/gurus/estimate",
         "https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae": "/gurus/paint",
         "https://id-preview--c8a5543a-35d3-4394-a6b2-4fffd23af113.lovable.app": "/",
         "https://paint-guru-pcof.lovable.app": "/"}
# Squadron theme (Dec 13, 2026): Lovable copies only. The theme file is copied next to the apps, each page links it
# and tags <html> with data-pcof-app; the shell sets data-pcof-theme ("night" | "day").
import shutil
shutil.copy(root / "tools" / "lovable-theme" / "squadron.css", out / "squadron.css")
THEME = '<link rel="stylesheet" href="/guru-apps/squadron.css">'
for src, name in [("apps/estimate-guru/index.html", "estimate-guru.html"), ("apps/paint-guru/index.html", "paint-guru.html")]:
    html = (root / src).read_text()
    assert html.count("<head>") >= 1, src
    app = name.replace(".html", "")
    tag = '<script>document.documentElement.setAttribute("data-pcof-app","%s");try{var t=localStorage.getItem("pcof-theme");document.documentElement.setAttribute("data-pcof-theme",t==="light"?"day":"night")}catch(e){}</script>' % app
    html = html.replace("<head>", "<head>" + SHIM + tag + THEME, 1)
    for a, b in LINKS.items():
        html = html.replace(a, b)
    (out / name).write_text(html)
    print("wrote", out / name, len(html), "bytes")
