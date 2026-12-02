-- Physiq Fase 3 (02/12/2026) — Registro de sono (manual 1 toque + Google Health Connect) no BANCO PRINCIPAL (staging + public).
-- Idempotente e 100% aditiva: 1 tabela nova ({schema}.aluno_sono), 4 RPCs da pessoa (meu_sono, sono_salvar, sono_sincronizar,
-- sono_excluir — chamadas pela Edge Function aluno-dia como a pessoa) e 1 gatilho de limpeza em soft-delete de auth.users
-- (hard delete já apaga pelo on delete cascade). Nenhuma tabela, policy ou função existente muda.
--
-- Aplicar:
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202150000_sono_aluno.sql --so staging --dry-run
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202150000_sono_aluno.sql --so staging
--   (produção SÓ depois da validação no staging e com o OK do Weslley: mesmo comando com --so public)
-- Reversa:
--   supabase-principal/reversas/20261202150000_sono_aluno_reversa.sql

select set_config('lock_timeout', '5s', true);

-- ============================================================================================================
-- 1. Tabela (1 linha por aluno + noite; RLS ligado sem policy pública — acesso só pelas RPCs abaixo)
-- ============================================================================================================
create table if not exists {schema}.aluno_sono (
  user_id uuid not null references auth.users(id) on delete cascade,
  data_noite date not null,
  minutos_dormidos integer not null check (minutos_dormidos between 30 and 1440),
  qualidade smallint null check (qualidade is null or qualidade between 1 and 5),
  origem text not null default 'manual' check (origem in ('manual', 'health_connect', 'healthkit')),
  dispositivo text null check (dispositivo is null or char_length(dispositivo) <= 80),
  passos_dia integer null check (passos_dia is null or passos_dia between 0 and 200000),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, data_noite)
);

create index if not exists idx_aluno_sono_user_data on {schema}.aluno_sono (user_id, data_noite desc);

revoke all on {schema}.aluno_sono from public, anon, authenticated;
grant all on {schema}.aluno_sono to service_role;
alter table {schema}.aluno_sono enable row level security;

-- ============================================================================================================
-- 2. RPCs da pessoa (chamadas pela Edge Function aluno-dia como a pessoa; conferem auth.uid())
-- ============================================================================================================
create or replace function {schema}.meu_sono(p_de date, p_ate date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_registros jsonb;
  v_noites integer;
  v_media_min integer;
  v_media_passos integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_de is null or p_ate is null or p_ate < p_de or (p_ate - p_de) > 90 then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'data_noite', to_char(s.data_noite, 'YYYY-MM-DD'),
          'minutos_dormidos', s.minutos_dormidos,
          'qualidade', s.qualidade,
          'origem', s.origem,
          'dispositivo', s.dispositivo,
          'passos_dia', s.passos_dia,
          'atualizado_em', s.atualizado_em
        )
        order by s.data_noite desc
      ),
      '[]'::jsonb
    ),
    count(*)::integer,
    round(avg(s.minutos_dormidos))::integer,
    round(avg(s.passos_dia))::integer
  into v_registros, v_noites, v_media_min, v_media_passos
  from {schema}.aluno_sono s
  where s.user_id = v_uid
    and s.data_noite between p_de and p_ate;

  return jsonb_build_object(
    'ok', true,
    'registros', v_registros,
    'resumo', jsonb_build_object(
      'noites', coalesce(v_noites, 0),
      'media_minutos', v_media_min,
      'media_passos', v_media_passos,
      'meta_minutos', 450
    )
  );
end;
$func$;

revoke all on function {schema}.meu_sono(date, date) from public, anon;
grant execute on function {schema}.meu_sono(date, date) to authenticated, service_role;

create or replace function {schema}.sono_salvar(
  p_data_noite date,
  p_minutos_dormidos integer,
  p_qualidade smallint,
  p_origem text,
  p_dispositivo text,
  p_passos_dia integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_origem text := coalesce(nullif(trim(p_origem), ''), 'manual');
  v_disp text := nullif(left(trim(coalesce(p_dispositivo, '')), 80), '');
  v_row {schema}.aluno_sono%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_data_noite is null
     or p_minutos_dormidos is null
     or p_minutos_dormidos < 30
     or p_minutos_dormidos > 1440
     or (p_qualidade is not null and (p_qualidade < 1 or p_qualidade > 5))
     or v_origem not in ('manual', 'health_connect', 'healthkit')
     or (p_passos_dia is not null and (p_passos_dia < 0 or p_passos_dia > 200000)) then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  insert into {schema}.aluno_sono (
    user_id, data_noite, minutos_dormidos, qualidade, origem, dispositivo, passos_dia, atualizado_em
  )
  values (
    v_uid, p_data_noite, p_minutos_dormidos, p_qualidade, v_origem, v_disp, p_passos_dia, now()
  )
  on conflict (user_id, data_noite) do update
    set
      -- Registro manual do aluno nunca é sobrescrito pelo sync automático do relógio;
      -- apenas passos_dia é enriquecido quando vier do Health Connect.
      minutos_dormidos = case
        when {schema}.aluno_sono.origem = 'manual' and excluded.origem <> 'manual'
          then {schema}.aluno_sono.minutos_dormidos
        else excluded.minutos_dormidos
      end,
      qualidade = case
        when excluded.origem = 'manual' then excluded.qualidade
        else coalesce({schema}.aluno_sono.qualidade, excluded.qualidade)
      end,
      origem = case
        when {schema}.aluno_sono.origem = 'manual' and excluded.origem <> 'manual'
          then {schema}.aluno_sono.origem
        else excluded.origem
      end,
      dispositivo = case
        when {schema}.aluno_sono.origem = 'manual' and excluded.origem <> 'manual'
          then coalesce({schema}.aluno_sono.dispositivo, excluded.dispositivo)
        else excluded.dispositivo
      end,
      passos_dia = coalesce(excluded.passos_dia, {schema}.aluno_sono.passos_dia),
      atualizado_em = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'registro', jsonb_build_object(
      'data_noite', to_char(v_row.data_noite, 'YYYY-MM-DD'),
      'minutos_dormidos', v_row.minutos_dormidos,
      'qualidade', v_row.qualidade,
      'origem', v_row.origem,
      'dispositivo', v_row.dispositivo,
      'passos_dia', v_row.passos_dia,
      'atualizado_em', v_row.atualizado_em
    )
  );
end;
$func$;

revoke all on function {schema}.sono_salvar(date, integer, smallint, text, text, integer) from public, anon;
grant execute on function {schema}.sono_salvar(date, integer, smallint, text, text, integer) to authenticated, service_role;

create or replace function {schema}.sono_sincronizar(p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_data date;
  v_min integer;
  v_origem text;
  v_disp text;
  v_passos integer;
  v_total integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 31 then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_data := (v_item ->> 'data_noite')::date;
    v_min := (v_item ->> 'minutos_dormidos')::integer;
    v_origem := coalesce(nullif(trim(v_item ->> 'origem'), ''), 'health_connect');
    v_disp := nullif(left(trim(coalesce(v_item ->> 'dispositivo', '')), 80), '');
    v_passos := case when v_item ? 'passos_dia' and (v_item ->> 'passos_dia') is not null then (v_item ->> 'passos_dia')::integer else null end;

    if v_data is null or v_min is null or v_min < 30 or v_min > 1440
       or v_origem not in ('health_connect', 'healthkit')
       or (v_passos is not null and (v_passos < 0 or v_passos > 200000)) then
      return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
    end if;

    insert into {schema}.aluno_sono (
      user_id, data_noite, minutos_dormidos, qualidade, origem, dispositivo, passos_dia, atualizado_em
    )
    values (
      v_uid, v_data, v_min, null, v_origem, v_disp, v_passos, now()
    )
    on conflict (user_id, data_noite) do update
      set
        minutos_dormidos = case
          when {schema}.aluno_sono.origem = 'manual' then {schema}.aluno_sono.minutos_dormidos
          else excluded.minutos_dormidos
        end,
        origem = case
          when {schema}.aluno_sono.origem = 'manual' then {schema}.aluno_sono.origem
          else excluded.origem
        end,
        dispositivo = coalesce(excluded.dispositivo, {schema}.aluno_sono.dispositivo),
        passos_dia = coalesce(excluded.passos_dia, {schema}.aluno_sono.passos_dia),
        atualizado_em = now();

    v_total := v_total + 1;
  end loop;

  return jsonb_build_object('ok', true, 'sincronizados', v_total);
end;
$func$;

revoke all on function {schema}.sono_sincronizar(jsonb) from public, anon;
grant execute on function {schema}.sono_sincronizar(jsonb) to authenticated, service_role;

create or replace function {schema}.sono_excluir(p_data_noite date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_data_noite is null then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  delete from {schema}.aluno_sono
   where user_id = v_uid
     and data_noite = p_data_noite;

  return jsonb_build_object('ok', true);
end;
$func$;

revoke all on function {schema}.sono_excluir(date) from public, anon;
grant execute on function {schema}.sono_excluir(date) to authenticated, service_role;

-- ============================================================================================================
-- 3. Limpeza automática em soft-delete de conta (LGPD; hard delete já limpa via on delete cascade)
-- ============================================================================================================
create or replace function {schema}.sono_aluno_auth_mudou()
returns trigger
language plpgsql
security definer
set search_path = ''
as $trig$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from {schema}.aluno_sono where user_id = new.id;
  end if;
  return new;
end;
$trig$;

revoke all on function {schema}.sono_aluno_auth_mudou() from public, anon, authenticated;

drop trigger if exists physiq_sono_aluno_auth_{schema} on auth.users;
create trigger physiq_sono_aluno_auth_{schema}
  after update of deleted_at on auth.users
  for each row
  execute function {schema}.sono_aluno_auth_mudou();

-- ============================================================================================================
-- 4. Conferência final (falha a transação se algo ficar aberto)
-- ============================================================================================================
do $chk$
begin
  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = '{schema}' and c.relname = 'aluno_sono' and c.relrowsecurity
  ) then
    raise exception 'aluno_sono sem RLS ligado em {schema}';
  end if;

  if has_table_privilege('anon', '{schema}.aluno_sono', 'SELECT')
     or has_table_privilege('authenticated', '{schema}.aluno_sono', 'SELECT') then
    raise exception 'aluno_sono com acesso direto indevido em {schema}';
  end if;

  if has_function_privilege('anon', '{schema}.meu_sono(date, date)', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.sono_salvar(date, integer, smallint, text, text, integer)', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.sono_sincronizar(jsonb)', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.sono_excluir(date)', 'EXECUTE') then
    raise exception 'RPCs de sono acessíveis para anon em {schema}';
  end if;
end $chk$;
