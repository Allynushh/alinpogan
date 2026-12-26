-- Only ALPODEC PRO staging. Additional operational modules.
create table public.pro_daily_reports (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 site_id uuid not null, created_by uuid not null default auth.uid() references auth.users(id),
 report_date date not null default current_date, description text not null check(length(trim(description)) between 1 and 10000),
 status text not null default 'draft' check(status in ('draft','submitted','approved')),
 created_at timestamptz not null default now(),
 foreign key(company_id,site_id) references public.sites(company_id,id)
);
create table public.pro_material_requests (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 site_id uuid not null, description text not null check(length(trim(description)) between 1 and 500),
 quantity numeric(16,3) not null check(quantity>0), unit text not null default 'buc',
 status text not null default 'requested' check(status in ('requested','approved','ordered','received','cancelled')),
 requested_on date not null default current_date, created_at timestamptz not null default now(),
 foreign key(company_id,site_id) references public.sites(company_id,id)
);
create table public.pro_contracts (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 site_id uuid not null, reference text not null, client_name text not null,
 net_amount numeric(16,2) not null check(net_amount>=0), currency text not null default 'RON' check(currency in ('RON','EUR','USD','GBP')),
 signed_on date, status text not null default 'draft' check(status in ('draft','active','completed','cancelled')),
 created_at timestamptz not null default now(),
 foreign key(company_id,site_id) references public.sites(company_id,id), unique(company_id,reference)
);
create table public.pro_assets (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 site_id uuid, name text not null, asset_code text not null,
 status text not null default 'available' check(status in ('available','assigned','maintenance','retired')),
 created_at timestamptz not null default now(),
 foreign key(company_id,site_id) references public.sites(company_id,id), unique(company_id,id), unique(company_id,asset_code)
);
create table public.pro_maintenance_jobs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 asset_id uuid not null, description text not null, due_on date not null,
 status text not null default 'scheduled' check(status in ('scheduled','in_progress','completed','cancelled')),
 cost numeric(16,2) not null default 0 check(cost>=0), created_at timestamptz not null default now(),
 foreign key(company_id,asset_id) references public.pro_assets(company_id,id)
);
create table public.pro_expenses (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 site_id uuid, center_id uuid, category text not null check(category in ('fuel','materials','labour','equipment','transport','other')),
 description text not null, net_amount numeric(16,2) not null check(net_amount>0),
 expense_date date not null default current_date, created_at timestamptz not null default now(),
 foreign key(company_id,site_id) references public.sites(company_id,id),
 foreign key(company_id,site_id,center_id) references public.pro_cost_centers(company_id,site_id,id),
 check(center_id is null or site_id is not null), check(category<>'fuel' or (site_id is null and center_id is null))
);
do $$ declare t text; begin
 foreach t in array array['pro_daily_reports','pro_material_requests','pro_contracts','pro_assets','pro_maintenance_jobs','pro_expenses'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 execute format('create policy manager_read on public.%I for select to authenticated using (alpodec_private.can_manage(company_id))',t);
 execute format('create policy manager_insert on public.%I for insert to authenticated with check (alpodec_private.can_manage(company_id))',t);
 execute format('create policy manager_update on public.%I for update to authenticated using (alpodec_private.can_manage(company_id)) with check (alpodec_private.can_manage(company_id))',t);
 execute format('create trigger apd_immutable_company before update on public.%I for each row execute function alpodec_private.immutable_company()',t);
 execute format('create index %I on public.%I(company_id)',t||'_company_idx',t);
 end loop;
end $$;
-- Employees can report only under their own identity, with access to their own reports.
create policy employee_report_read on public.pro_daily_reports for select to authenticated using (alpodec_private.can_access(company_id) and created_by=(select auth.uid()));
create policy employee_report_insert on public.pro_daily_reports for insert to authenticated with check (alpodec_private.can_access(company_id) and created_by=(select auth.uid()) and status in ('draft','submitted'));
-- Even managers cannot forge the author of new reports via this API.
alter policy manager_insert on public.pro_daily_reports with check (alpodec_private.can_manage(company_id) and created_by=(select auth.uid()));
create function alpodec_private.immutable_report_author() returns trigger language plpgsql set search_path='' as $$
begin if new.created_by is distinct from old.created_by then raise exception 'report author is immutable'; end if; return new; end;
$$;
revoke all on function alpodec_private.immutable_report_author() from public,anon,authenticated;
create trigger apd_immutable_author before update on public.pro_daily_reports for each row execute function alpodec_private.immutable_report_author();
