begin;
insert into auth.users(id,email,aud,role) values ('b8000000-0000-4000-8000-000000000001','apd-tenant-a@example.invalid','authenticated','authenticated'),('b8000000-0000-4000-8000-000000000002','apd-tenant-b@example.invalid','authenticated','authenticated'),('b8000000-0000-4000-8000-000000000003','apd-employee@example.invalid','authenticated','authenticated');
insert into public.companies(id,name,created_by) values('b8100000-0000-4000-8000-000000000001','QA A','b8000000-0000-4000-8000-000000000001'),('b8100000-0000-4000-8000-000000000002','QA B','b8000000-0000-4000-8000-000000000002');
insert into public.company_members(company_id,user_id,role) values('b8100000-0000-4000-8000-000000000001','b8000000-0000-4000-8000-000000000003','employee');
insert into public.sites(id,company_id,name) values('b8200000-0000-4000-8000-000000000001','b8100000-0000-4000-8000-000000000001','QA A site'),('b8200000-0000-4000-8000-000000000002','b8100000-0000-4000-8000-000000000002','QA B site');
insert into public.pro_employees(company_id,name,daily_cost) values('b8100000-0000-4000-8000-000000000001','QA employee',10);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"b8000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
 if (select count(*) from public.companies)<>1 then raise exception 'FAIL tenant read'; end if;
 if (select count(*) from public.sites)<>1 then raise exception 'FAIL site read'; end if;
 if (select count(*) from public.pro_employees)<>1 then raise exception 'FAIL owner employee read'; end if;
 begin
 insert into public.pro_cost_centers(company_id,site_id,name) values('b8100000-0000-4000-8000-000000000001','b8200000-0000-4000-8000-000000000002','QA invalid');
 raise exception 'FAIL cross tenant FK';
 exception when foreign_key_violation then null; end;
 begin
 insert into public.sites(company_id,name) values('b8100000-0000-4000-8000-000000000002','QA invalid');
 raise exception 'FAIL cross tenant write';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"b8000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 if (select count(*) from public.companies)<>1 then raise exception 'FAIL employee tenant read'; end if;
 if (select count(*) from public.sites)<>1 then raise exception 'FAIL employee site read'; end if;
 if (select count(*) from public.pro_employees)<>0 then raise exception 'FAIL payroll disclosure'; end if;
end $$;
insert into public.pro_daily_reports(company_id,site_id,description) values('b8100000-0000-4000-8000-000000000001','b8200000-0000-4000-8000-000000000001','Synthetic report');
do $$ begin
 if (select count(*) from public.pro_daily_reports)<>1 then raise exception 'FAIL employee own reports'; end if;
 begin
 insert into public.pro_daily_reports(company_id,site_id,description,status) values('b8100000-0000-4000-8000-000000000001','b8200000-0000-4000-8000-000000000001','Invalid approval','approved');
 raise exception 'FAIL employee approval';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"b8000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.pro_expenses(company_id,category,description,net_amount) values('b8100000-0000-4000-8000-000000000001','fuel','QA fuel',25);
do $$ begin
 begin
 insert into public.pro_expenses(company_id,site_id,category,description,net_amount) values('b8100000-0000-4000-8000-000000000001','b8200000-0000-4000-8000-000000000001','fuel','Invalid fuel',25);
 raise exception 'FAIL fuel assigned to site';
 exception when check_violation then null; end;
end $$;
reset role;
select 'PASS: tenant isolation, report ownership, employee approval denial, fuel overhead only' as result;
rollback;