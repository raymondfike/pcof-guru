# Estimate Guru screen checks (harness)

`price-bar-refs.py` — HAR-07: the price bar shows OW and spreadsheet (PCFW bid sheet) prices for the open package.

Run from the repo root:

```
python3 tools/export-to-lovable.py /tmp/lv
(cd /tmp/lv/public && python3 -m http.server 8766 &)
python3 tests/tools/estimate/price-bar-refs.py http://localhost:8766/guru-apps/estimate-guru.html
```
