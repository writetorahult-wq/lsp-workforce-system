-- Supabase schema for LSP workforce management

create extension if not exists "uuid-ossp";

create table if not exists employees (
  id serial primary key,
  name text not null,
  email text not null unique,
  role text not null check (role in ('hr_admin', 'team_leader', 'employee')),
  department text not null default 'Operations',
  position text not null default 'Employee',
  team text,
  phone_number text,
  hire_date date,
  status text not null default 'active' check (status in ('active', 'inactive')),
  pto_balance integer default 0,
  sick_leave_balance integer default 0,
  address text,
  emergency_contact jsonb,
  created_at timestamptz not null default now()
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
