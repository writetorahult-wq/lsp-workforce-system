-- Supabase schema for LSP workforce management

create extension if not exists "uuid-ossp";

create table if not exists employees (
  id serial primary key,
  name text not null,
  email text not null unique,
  role text not null check (role in ('hr_admin', 'team_leader', 'employee')),
  department text not null default 'Operations',
  location text,
  leader_group text,
  position text not null default 'Employee',
  team text,
  phone_number text,
  hire_date date,
  status text not null default 'active' check (status in ('active', 'inactive')),
  pto_balance integer default 0,
  sick_leave_balance integer default 0,
  address text,
  emergency_contact jsonb,
  adp_employee_id text,
  adp_payroll_status text,
  adp_shift_info text,
  adp_location text,
  work_hours integer,
  overtime_hours integer,
  attendance_summary text,
  created_at timestamptz not null default now(),
  location_history jsonb,
  previous_locations text[]
);

create table if not exists adp_integrations (
  id serial primary key,
  client_id text,
  client_secret text,
  api_base_url text,
  webhook_url text,
  sync_frequency_minutes integer default 15,
  is_connected boolean default false,
  last_sync_at timestamptz,
  last_sync_status text,
  payroll_sync_status text,
  employee_count_difference integer,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists adp_sync_logs (
  id serial primary key,
  run_at timestamptz not null default now(),
  status text not null,
  completed_at timestamptz,
  synced_employee_count integer default 0,
  created_employee_count integer default 0,
  updated_employee_count integer default 0,
  failed_count integer default 0,
  error_message text,
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists adp_employee_mapping (
  id serial primary key,
  adp_employee_id text not null unique,
  employee_id integer not null references employees(id) on delete cascade,
  source_data jsonb,
  payroll_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists schedules (
  id serial primary key,
  employee_email text not null,
  work_date date not null,
  shift text not null,
  team text,
  created_at timestamptz not null default now(),
  constraint fk_employee_email foreign key(employee_email) references employees(email) on delete cascade
);

create table if not exists pto_requests (
  id serial primary key,
  employee_email text not null,
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'denied')),
  created_at timestamptz not null default now(),
  constraint fk_pto_employee_email foreign key(employee_email) references employees(email) on delete cascade
);

create table if not exists recurring_preferences (
  id serial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  employee_email text not null,
  employee_name text not null,
  employee_department text not null,
  recurring_days_off text[] not null default '{}',
  unavailable_days text[] not null default '{}',
  preferred_shift text not null default 'any' check (preferred_shift in ('any', 'day', 'night')),
  notes text,
  start_date date not null,
  end_date date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_date date not null default now(),
  approved_by text,
  approved_date date,
  rejection_reason text,
  created_at timestamptz not null default now()
);

create table if not exists preference_overrides (
  id serial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  preference_id integer not null references recurring_preferences(id) on delete cascade,
  schedule_date date not null,
  override_reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists software_issue_reports (
  id bigserial primary key,
  issue_type text not null,
  subject text not null,
  description text not null,
  reporter_employee_id integer references employees(id) on delete set null,
  reporter_name text,
  reporter_email text,
  reporter_role text,
  page_url text,
  user_agent text,
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'resolved', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists timesheets (
  id bigserial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  location_id text,
  clock_in timestamptz not null,
  clock_out timestamptz,
  duration_minutes integer,
  note text,
  status text not null default 'pending',
  reviewed_by text,
  reviewed_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

alter table software_issue_reports enable row level security;

create policy "authenticated users can submit issue reports" on software_issue_reports
  for insert to authenticated with check (true);

create policy "support staff can read issue reports" on software_issue_reports
  for select to authenticated using (
    exists (
      select 1 from employees
      where employees.email = lower(coalesce(auth.jwt() ->> 'email', ''))
        and employees.role in ('hr_admin', 'super_admin')
    )
  );

alter table timesheets enable row level security;

create policy "authenticated users can insert own timesheets" on timesheets
  for insert to authenticated with check (true);

create policy "authenticated users can update timesheets" on timesheets
  for update to authenticated using (true) with check (true);

create policy "authenticated users can read timesheets" on timesheets
  for select to authenticated using (true);
