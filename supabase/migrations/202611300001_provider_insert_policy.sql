-- Permite que membros ativos da empresa cadastrem prestadores.
-- A política de leitura explícita também é necessária para INSERT ... RETURNING
-- (PostgREST .insert().select().single()).
grant select, insert on table public.providers to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'providers'
      and policyname = 'providers_select_active_company_member'
  ) then
    create policy providers_select_active_company_member
      on public.providers
      for select
      to authenticated
      using (
        exists (
          select 1 from public.company_members cm
          where cm.company_id = providers.company_id
            and cm.user_id = auth.uid()
            and cm.active = true
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'providers'
      and policyname = 'providers_insert_active_company_member'
  ) then
    create policy providers_insert_active_company_member
      on public.providers
      for insert
      to authenticated
      with check (
        created_by = auth.uid()
        and exists (
          select 1 from public.company_members cm
          where cm.company_id = providers.company_id
            and cm.user_id = auth.uid()
            and cm.active = true
        )
      );
  end if;
end $$;
