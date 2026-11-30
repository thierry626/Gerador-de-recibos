-- CRUD de prestadores e recibos para qualquer membro ativo da empresa.
-- O escopo permanece isolado por company_id; não concede acesso entre empresas.
grant select, insert, update, delete on table public.providers to authenticated;
grant select, insert, update, delete on table public.receipts to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='providers' and policyname='providers_select_member') then
    create policy providers_select_member on public.providers for select to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=providers.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='providers' and policyname='providers_insert_member') then
    create policy providers_insert_member on public.providers for insert to authenticated
    with check (created_by=auth.uid() and exists(select 1 from public.company_members cm where cm.company_id=providers.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='providers' and policyname='providers_update_member') then
    create policy providers_update_member on public.providers for update to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=providers.company_id and cm.user_id=auth.uid() and cm.active=true))
    with check (exists(select 1 from public.company_members cm where cm.company_id=providers.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='providers' and policyname='providers_delete_member') then
    create policy providers_delete_member on public.providers for delete to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=providers.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;

  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='receipts_select_member') then
    create policy receipts_select_member on public.receipts for select to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=receipts.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='receipts_insert_member') then
    create policy receipts_insert_member on public.receipts for insert to authenticated
    with check (exists(select 1 from public.company_members cm where cm.company_id=receipts.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='receipts_update_member') then
    create policy receipts_update_member on public.receipts for update to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=receipts.company_id and cm.user_id=auth.uid() and cm.active=true))
    with check (exists(select 1 from public.company_members cm where cm.company_id=receipts.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receipts' and policyname='receipts_delete_member') then
    create policy receipts_delete_member on public.receipts for delete to authenticated
    using (exists(select 1 from public.company_members cm where cm.company_id=receipts.company_id and cm.user_id=auth.uid() and cm.active=true));
  end if;
end $$;
