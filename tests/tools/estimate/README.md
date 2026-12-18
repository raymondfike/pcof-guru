# Estimate Guru screen checks (harness)

`price-bar-refs.py` — HAR-07: the price bar shows OW and spreadsheet (PCFW bid sheet) prices for the open package.

`ask-her-f7.py` — HAR-08: Ask Her gets the F7 sales playbook tools and instructions (stubbed model; no F7 text needed).

Run from the repo root:

```
python3 tools/export-to-lovable.py /tmp/lv
(cd /tmp/lv/public && python3 -m http.server 8766 &)
python3 tests/tools/estimate/price-bar-refs.py http://localhost:8766/guru-apps/estimate-guru.html
python3 tests/tools/estimate/ask-her-f7.py http://localhost:8766/guru-apps/estimate-guru.html
```
