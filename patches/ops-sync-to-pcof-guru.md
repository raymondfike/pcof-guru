# Pending: point the sold-job sync at PCOF Guru `ops_jobs`

Ops Guru moved into the PCOF Guru app on Dec 3, 2026 (collection `ops_jobs` in https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae).
The hourly scheduled task `trig_01WknAt7iUQidHUs9KofR3CG` still writes to the old standalone Ops Guru artifact (`jobs`) until this change is applied.
Also update PCOF Morning Run step 3e: read Ops Guru jobs from PCOF Guru `ops_jobs`, and link Ops Guru as https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae.

Change in the sync instructions, step 3:
- Read/write PCOF Guru collection "ops_jobs" at url https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae instead of Ops Guru "jobs" at https://claude.ai/artifact/UWBZ3XeWBPFwjjbqhEPv69.
- Never touch any other PCOF Guru collection; never change checks or asana links; do not write to the retired Ops Guru artifact.
