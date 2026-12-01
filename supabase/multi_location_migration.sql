-- Multi-location migration for LSP USA
-- Run in Supabase SQL Editor after backing up data.

create table if not exists locations (
  id text primary key,
  name text not null unique,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into locations (id, name, slug) values
  ('CHICAGO', 'Chicago Plant', 'chicago'),
  ('PWSAZ', 'PWSAZ', 'pwsaz'),
  ('ESLS', 'ESLS', 'esls'),
  ('ESMI', 'ESMI', 'esmi'),
  ('ESHD', 'ESHD', 'eshd'),
  ('UC1', 'UC1', 'uc1'),
  ('UC2', 'UC2', 'uc2'),
  ('RD', 'R&D', 'rd')
on conflict (id) do update set name = excluded.name, slug = excluded.slug;

alter table employees add column if not exists location_id text references locations(id);
alter table employees add column if not exists location text;
alter table employees add column if not exists auth_user_id uuid unique;
alter table employees add column if not exists leader_group text;
alter table employees add column if not exists employee_no text;
alter table employees add column if not exists korean_name text;
alter table employees add column if not exists employment_type text;
alter table employees add column if not exists hourly_rate numeric(10,2);
alter table employees add column if not exists salary numeric(12,2);
alter table employees add column if not exists work_location_start_date date;
alter table employees add column if not exists previous_locations text[];
alter table employees add column if not exists location_history jsonb;

update employees
set location_id = 'CHICAGO'
where location_id is null
  and (location is null or location in ('', 'Chicago Plant', 'Chicago', 'PWSIL'));

alter table schedules add column if not exists location_id text references locations(id);
alter table pto_requests add column if not exists location_id text references locations(id);
alter table recurring_preferences add column if not exists location_id text references locations(id);

create table if not exists timesheets (
  id bigserial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  location_id text references locations(id),
  clock_in timestamptz not null,
  clock_out timestamptz,
  duration_minutes integer,
  note text,
  created_at timestamptz not null default now(),
  status text not null default 'pending',
  reviewed_by text,
  reviewed_at timestamptz,
  submitted_at timestamptz
);

create table if not exists attendance (
  id bigserial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  location_id text references locations(id),
  attendance_date date not null,
  status text not null default 'present',
  clock_in timestamptz,
  clock_out timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id bigserial primary key,
  location_id text references locations(id),
  title text not null,
  message text not null,
  type text not null default 'info',
  timestamp timestamptz not null default now(),
  read boolean not null default false,
  action_url text,
  employee_name text,
  employee_department text,
  pto_request_id bigint,
  target_roles text[],
  target_employee_id integer,
  created_at timestamptz not null default now()
);

create table if not exists employee_location_history (
  id bigserial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  location text not null,
  department text,
  position text,
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now()
);

update timesheets t set location_id = e.location_id from employees e where t.location_id is null and t.employee_id = e.id;
update attendance a set location_id = e.location_id from employees e where a.location_id is null and a.employee_id = e.id;
update schedules s set location_id = e.location_id from employees e where s.location_id is null and lower(s.employee_email) = lower(e.email);
update pto_requests p set location_id = e.location_id from employees e where p.location_id is null and lower(p.employee_email) = lower(e.email);
update recurring_preferences r set location_id = e.location_id from employees e where r.location_id is null and r.employee_id = e.id;
update notifications n set location_id = e.location_id from employees e where n.location_id is null and n.target_employee_id = e.id;

create or replace function current_app_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;

create or replace function current_location_id()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(location_id::text, '') from employees where auth_user_id = auth.uid()
$$;

create or replace function is_super_location_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select current_app_role() in ('super_admin', 'hr_admin')
$$;

alter table employees enable row level security;
alter table locations enable row level security;
alter table schedules enable row level security;
alter table pto_requests enable row level security;
alter table recurring_preferences enable row level security;
alter table timesheets enable row level security;
alter table attendance enable row level security;
alter table notifications enable row level security;
alter table employee_location_history enable row level security;

-- Location visibility. Tighten after auth_user_id mapping is complete.
create policy "locations readable by authenticated users" on locations for select to authenticated using (true);

create policy "employees location isolation" on employees for select to authenticated using (
  is_super_location_admin() or auth_user_id = auth.uid() or location_id::text = current_location_id()
);

create policy "schedules location isolation" on schedules for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "pto location isolation" on pto_requests for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "preferences location isolation" on recurring_preferences for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "timesheets location isolation" on timesheets for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "attendance location isolation" on attendance for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "notifications location isolation" on notifications for select to authenticated using (
  is_super_location_admin() or location_id::text = current_location_id()
);

create policy "timesheets insert" on timesheets for insert to authenticated with check (true);
create policy "timesheets update" on timesheets for update to authenticated using (true) with check (true);

create index if not exists idx_timesheets_employee_clock_in on timesheets(employee_id, clock_in desc);
create index if not exists idx_timesheets_status on timesheets(status);
create index if not exists idx_employee_location_history_employee on employee_location_history(employee_id, start_date desc);
