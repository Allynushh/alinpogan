-- Only ALPODEC PRO staging (mfitubxywdmxveznoyow).
-- Refuse to run on any populated application database.
do $$ begin
 if exists(select 1 from public.companies) or exists(select 1 from public.company_members)
 or exists(select 1 from auth.users) then raise exception 'Expected empty ALPODEC PRO staging'; end if;
end $$;
create schema if not exists alpodec_private;
revoke all on schema alpodec_private from public, anon, authenticated;
grant usage on schema alpodec_private to authenticated;

create function alpodec_private.can_access(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true'
 and (exists(select 1 from public.companies c where c.id=cid and c.created_by=(select auth.uid()))
 or exists(select 1 from public.company_members m where m.company_id=cid and m.user_id=(select auth.uid())))
$$;
create function alpodec_private.can_manage(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true'
 and (exists(select 1 from public.companies c where c.id=cid and c.created_by=(select auth.uid()))
 or exists(select 1 from public.company_members m where m.company_id=cid and m.user_id=(select auth.uid()) and m.role in ('owner','admin','manager')))
$$;
create function alpodec_private.is_owner(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true'
 and exists(select 1 from public.companies c where c.id=cid and c.created_by=(select auth.uid()))
$$;
revoke all on all functions in schema alpodec_private from public, anon, authenticated;
grant execute on function alpodec_private.can_access(uuid), alpodec_private.can_manage(uuid), alpodec_private.is_owner(uuid) to authenticated;

alter policy companies_create on public.companies with check (created_by=(select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
alter policy companies_read on public.companies using (alpodec_private.can_access(id));
alter policy members_read on public.company_members using (user_id=(select auth.uid()) or alpodec_private.is_owner(company_id));
alter policy members_owner_insert on public.company_members with check (alpodec_private.is_owner(company_id) and ((role='owner' and user_id=(select auth.uid())) or role in ('admin','manager','employee')));
alter policy sites_read on public.sites using (alpodec_private.can_access(company_id));
alter policy sites_insert on public.sites with check (alpodec_private.can_manage(company_id));
alter policy sites_update on public.sites using (alpodec_private.can_manage(company_id)) with check (alpodec_private.can_manage(company_id));

-- Manager-only access to sensitive costs, payroll and commercial data.
do $$ declare t text; begin
 foreach t in array array['pro_cost_centers','pro_employees','pro_estimate_items','pro_financial_entries','pro_measurements','pro_timesheets'] loop
 execute format('alter policy %I on public.%I using (alpodec_private.can_manage(company_id))',t||'_read',t);
 execute format('alter policy %I on public.%I with check (alpodec_private.can_manage(company_id))',t||'_insert',t);
 execute format('alter policy %I on public.%I using (alpodec_private.can_manage(company_id)) with check (alpodec_private.can_manage(company_id))',t||'_update',t);
 end loop;
end $$;

-- Tenant equality is enforced as relational integrity, not just RLS.
alter table public.sites add constraint apd_sites_company_id_unique unique(company_id,id);
alter table public.pro_employees add constraint apd_employee_company_id_unique unique(company_id,id);
alter table public.pro_cost_centers add constraint apd_center_scope_unique unique(company_id,site_id,id);
alter table public.pro_estimate_items add constraint apd_item_scope_unique unique(company_id,site_id,id);
alter table public.pro_financial_entries add constraint apd_financial_scope_unique unique(company_id,site_id,id);
do $$ declare t text; begin
 foreach t in array array['pro_cost_centers','pro_estimate_items','pro_financial_entries','pro_measurements','pro_timesheets'] loop
 execute format('alter table public.%I add constraint %I foreign key(company_id,site_id) references public.sites(company_id,id)',t,t||'_tenant_site_fkey');
 end loop;
end $$;
alter table public.pro_estimate_items add constraint apd_item_center_scope_fk foreign key(company_id,site_id,center_id) references public.pro_cost_centers(company_id,site_id,id);
alter table public.pro_measurements add constraint apd_measurement_item_scope_fk foreign key(company_id,site_id,item_id) references public.pro_estimate_items(company_id,site_id,id);
alter table public.pro_timesheets add constraint apd_timesheet_employee_scope_fk foreign key(company_id,employee_id) references public.pro_employees(company_id,id);

create function alpodec_private.immutable_company() returns trigger language plpgsql set search_path='' as $$
begin if new.company_id is distinct from old.company_id then raise exception 'company_id is immutable'; end if; return new; end;
$$;
revoke all on function alpodec_private.immutable_company() from public, anon, authenticated;
do $$ declare t text; begin
 foreach t in array array['sites','pro_employees','pro_cost_centers','pro_estimate_items','pro_financial_entries','pro_measurements','pro_timesheets'] loop
 execute format('create trigger apd_immutable_company before update on public.%I for each row execute function alpodec_private.immutable_company()',t);
 end loop;
end $$;

-- Prepare execution engine integration; drafts are safe by default.
alter table public.pro_measurements add column mode text not null default 'incremental' check(mode in ('incremental','cumulative')),
 add column status text not null default 'draft' check(status in ('draft','approved','invoiced')),
 add column sequence_no integer not null default 0 check(sequence_no>=0),
 add constraint apd_measurement_position_unique unique(company_id,site_id,item_id,measured_on,sequence_no),
 add constraint apd_measurement_quantity_positive check(quantity>0);
alter table public.pro_estimate_items add constraint apd_item_quantity_price_nonnegative check(quantity>=0 and unit_price>=0);
alter table public.pro_financial_entries add column invoice_id uuid,
 add constraint apd_payment_invoice_scope_fk foreign key(company_id,site_id,invoice_id) references public.pro_financial_entries(company_id,site_id,id),
 add constraint apd_amount_positive check(amount>0),
 add constraint apd_invoice_link_kind check(invoice_id is null or kind='payment'),
 add constraint apd_no_self_invoice check(invoice_id is null or invoice_id<>id);
alter table public.pro_timesheets add constraint apd_timesheet_minutes_valid check(minutes>0 and minutes<=1440 and cost_at_entry>=0);
-- Public helpers no longer used by policies; revoke direct API access.
revoke execute on function public.pro_can_access(uuid),public.pro_can_manage(uuid) from public,anon,authenticated;
