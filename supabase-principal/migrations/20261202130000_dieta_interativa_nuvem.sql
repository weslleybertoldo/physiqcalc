-- Physiq Fase 1B (02/12/2026) — Persistência em nuvem da Dieta Interativa (Jeito 2 + LGPD) no BANCO PRINCIPAL (staging + public).
-- Idempotente e 100% aditiva: 1 tabela nova ({schema}.dieta_interativa_estado), 2 RPCs da pessoa (minha_dieta_interativa e
-- dieta_interativa_salvar, chamadas pela Edge Function aluno-dia como a pessoa) e 1 gatilho de limpeza em soft-delete de auth.users
-- (hard delete já apaga pelo on delete cascade). Nenhuma tabela, policy ou função existente muda.
--
-- Aplicar:
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202130000_dieta_interativa_nuvem.sql --so staging --dry-run
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202130000_dieta_interativa_nuvem.sql --so staging
--   (produção SÓ depois da validação no staging e com o OK do Weslley: mesmo comando com --so public)
-- Reversa:
--   supabase-principal/reversas/20261202130000_dieta_interativa_nuvem_reversa.sql

select set_config('lock_timeout', '5s', true);

-- ============================================================================================================
-- 1. Tabela (1 linha por aluno; RLS ligado sem policy pública — acesso só pelas RPCs abaixo)
-- ============================================================================================================
create table if not exists {schema}.dieta_interativa_estado (
  user_id uuid primary key references auth.users(id) on delete cascade,
  estado jsonb not null,
  atualizado_em timestamptz not null default now(),
  constraint dieta_interativa_estado_obj_check check (
    jsonb_typeof(estado) = 'object'
    and (estado ->> 'versao') = '1'
    and octet_length(estado::text) <= 262144
  )
);

revoke all on {schema}.dieta_interativa_estado from public, anon, authenticated;
grant all on {schema}.dieta_interativa_estado to service_role;
alter table {schema}.dieta_interativa_estado enable row level security;

-- ============================================================================================================
-- 2. RPCs da pessoa (chamadas pela Edge Function aluno-dia como a pessoa; conferem auth.uid())
-- ============================================================================================================
create or replace function {schema}.minha_dieta_interativa()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_estado jsonb;
  v_atualizado_em timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  select d.estado, d.atualizado_em
    into v_estado, v_atualizado_em
    from {schema}.dieta_interativa_estado d
   where d.user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'estado', v_estado,
    'atualizado_em', v_atualizado_em
  );
end;
$func$;

revoke all on function {schema}.minha_dieta_interativa() from public, anon;
grant execute on function {schema}.minha_dieta_interativa() to authenticated, service_role;

create or replace function {schema}.dieta_interativa_salvar(p_estado jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_atualizado_em timestamptz;
  v_tam integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_estado is null or jsonb_typeof(p_estado) <> 'object' or (p_estado ->> 'versao') <> '1' then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  v_tam := octet_length(p_estado::text);
  if v_tam > 262144 then
    return jsonb_build_object('ok', false, 'erro', 'corpo_grande');
  end if;

  insert into {schema}.dieta_interativa_estado (user_id, estado, atualizado_em)
  values (v_uid, p_estado, now())
  on conflict (user_id) do update
    set estado = excluded.estado,
        atualizado_em = now()
  returning atualizado_em into v_atualizado_em;

  return jsonb_build_object(
    'ok', true,
    'atualizado_em', v_atualizado_em
  );
end;
$func$;

revoke all on function {schema}.dieta_interativa_salvar(jsonb) from public, anon;
grant execute on function {schema}.dieta_interativa_salvar(jsonb) to authenticated, service_role;

-- ============================================================================================================
-- 3. Limpeza automática em soft-delete de conta (LGPD; hard delete já limpa via on delete cascade)
-- ============================================================================================================
create or replace function {schema}.dieta_interativa_auth_mudou()
returns trigger
language plpgsql
security definer
set search_path = ''
as $trig$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from {schema}.dieta_interativa_estado where user_id = new.id;
  end if;
  return new;
end;
$trig$;

revoke all on function {schema}.dieta_interativa_auth_mudou() from public, anon, authenticated;

drop trigger if exists physiq_dieta_interativa_auth_{schema} on auth.users;
create trigger physiq_dieta_interativa_auth_{schema}
  after update of deleted_at on auth.users
  for each row
  execute function {schema}.dieta_interativa_auth_mudou();

-- ============================================================================================================
-- 4. Conferência final (falha a transação se algo ficar aberto)
-- ============================================================================================================
do $chk$
begin
  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = '{schema}' and c.relname = 'dieta_interativa_estado' and c.relrowsecurity
  ) then
    raise exception 'dieta_interativa_estado sem RLS ligado em {schema}';
  end if;

  if has_table_privilege('anon', '{schema}.dieta_interativa_estado', 'SELECT')
     or has_table_privilege('authenticated', '{schema}.dieta_interativa_estado', 'SELECT') then
    raise exception 'dieta_interativa_estado com acesso direto indevido em {schema}';
  end if;

  if has_function_privilege('anon', '{schema}.minha_dieta_interativa()', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.dieta_interativa_salvar(jsonb)', 'EXECUTE') then
    raise exception 'RPCs da dieta interativa acessíveis para anon em {schema}';
  end if;
end $chk$;
