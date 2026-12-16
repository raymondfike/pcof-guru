-- ACC-H2: database rules for a ZZTEST member (Ops only).
-- Run as ONE query with the Lovable query_database tool (project c8a5543a-35d3-4394-a6b2-4fffd23af113).
-- Everything happens inside a transaction that is rolled back, so nothing is left behind.
-- Expected: readable_collections = "hcp_sync_log,ops_jobs,ops_partners,shared_metrics", budget_rows 0,
-- map_lanes 0, team_rows 1, is_admin false, write_ops true, write_budget false, write_shared false,
-- write_events true, write_pricing false, read_estimates false.
begin;
insert into public.team_members (email, user_id, role, gurus, status) values ('zztest-acc@example.com', '00000000-0000-4000-8000-0000000acc01', 'member', '{ops}', 'active');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000acc01","role":"authenticated"}', true);
select
  (select coalesce(string_agg(distinct collection, ',' order by collection), '') from public.guru_docs) as readable_collections,
  (select count(*) from public.guru_docs where collection = 'budget_actuals') as budget_rows,
  (select count(*) from public.lanes) as map_lanes,
  (select count(*) from public.team_members) as team_rows,
  public.is_team_admin() as is_admin,
  public.can_write_collection('ops_jobs') as write_ops,
  public.can_write_collection('budget_actuals') as write_budget,
  public.can_write_collection('shared_metrics') as write_shared,
  public.can_write_collection('events') as write_events,
  public.can_write_collection('data/pricing/settings') as write_pricing,
  public.can_read_collection('estimates') as read_estimates;
rollback;
