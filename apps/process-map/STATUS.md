# Process Map — build status

- Lovable project: "PCOF Process Compass" (rename to PCOF Process Map), id c8a5543a-35d3-4394-a6b2-4fffd23af113
  - Editor: https://lovable.dev/projects/c8a5543a-35d3-4394-a6b2-4fffd23af113
  - Preview: https://id-preview--c8a5543a-35d3-4394-a6b2-4fffd23af113.lovable.app
- Dec 3, 2026: first build ran out of Lovable credits (free plan) partway through.
  - Done: Lovable Cloud database with the full schema and seed (drizzle/migrations/0000_create_pcof_process_map_schema_and_seed.sql), email sign-in pages, data layer (src/lib/process-api.ts), metric calculations (src/lib/calculations.ts).
  - Not done: the swimlane map screen, side panel, owner view, to-do filter and Metrics view (src/routes/index.tsx is still Lovable's placeholder).
- Next message to Lovable when credits allow: "Continue: build the main screen from the original spec (swimlane map, step cards with owner badges, artifact chips, metric tiles, dashed red placeholders, drag and drop, side panel, View by owner, To-do counter, Metrics view) on top of the existing schema, seed and process-api. Rename the project to PCOF Process Map."
- Then: switch the PCOF Guru menu entry (catalog id "map") from planned to external.
