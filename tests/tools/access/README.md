# Access harness (Team & access tests ACC-H1…H4)

Ask Claude: **"run the access harness tests"**. Claude runs these and records each result in Test Guru
(`test_results/<id>` with `harness: true`), so Test Guru shows them instead of "skipped".

| Test | What it checks | How it runs |
|---|---|---|
| ACC-H1 | The Guru Hub shows only a member's Gurus (Ops-only, Estimate+Sales+Budget, admin) | `python3 tests/tools/access/hub-access.py` (Playwright, mock `claude.use`) |
| ACC-H2 | Database rules for a ZZTEST Ops-only member: own Gurus only, shared_metrics read-only, no Process Map, own Team row only, no pricing writes | `rls-check.sql` as one Lovable `query_database` call; it rolls back, so nothing is left behind. Compare with the expected line at the top of the file. |
| ACC-H3 | Top bar and landing page follow access (`canOpen`, `homeFor`) | `bunx vitest run src/lib/access.test.ts` in raymondfike/pcof-process-map |
| ACC-H4 | Team page guards: can't remove yourself or the last admin | `bunx vitest run src/lib/team-rules.test.ts` in raymondfike/pcof-process-map |

ACC-01…04 run inside Test Guru itself, as whoever is signed in (ACC-02…04 only in the Lovable app).
