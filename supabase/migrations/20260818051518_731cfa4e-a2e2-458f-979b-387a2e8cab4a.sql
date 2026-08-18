create table if not exists public.agent_parity_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  baseline_agent_id text not null,
  baseline_label text,
  baseline_tool_count integer not null default 0,
  baseline_kb_count integer not null default 0,
  drifted boolean not null default false,
  agents jsonb not null default '[]'::jsonb,
  alerted_at timestamptz,
  alert_error text
);
grant select on public.agent_parity_reports to authenticated;
grant all on public.agent_parity_reports to service_role;
alter table public.agent_parity_reports enable row level security;
create policy "admins read parity reports"
  on public.agent_parity_reports for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create index if not exists agent_parity_reports_created_idx
  on public.agent_parity_reports (created_at desc);