-- Physiq Fase 4 (02/12/2026) — Physiq IA: ciclo mensal de peso, trava dupla da Avaliação Mensal, opt-in LGPD e cota diária no BANCO PRINCIPAL (staging + public).
-- Idempotente e 100% aditiva: 3 tabelas novas (RLS ligado sem policy pública), 6 RPCs SECURITY DEFINER da pessoa (chamadas pela
-- Edge Function aluno-dia e pela Serverless Route /api/ia como a própria pessoa) e 1 gatilho de limpeza em soft-delete de auth.users.
--
-- Aplicar:
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202170000_physiq_ia_avaliacao.sql --so staging --dry-run
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261202170000_physiq_ia_avaliacao.sql --so staging
-- Reversa:
--   supabase-principal/reversas/20261202170000_physiq_ia_avaliacao_reversa.sql

select set_config('lock_timeout', '5s', true);

-- ============================================================================================================
-- 1. Tabelas (todas com RLS fechado — acesso exclusivo pelas RPCs abaixo)
-- ============================================================================================================
create table if not exists {schema}.ia_ciclo_peso (
  user_id uuid primary key references auth.users(id) on delete cascade,
  inicio_ciclo date not null default current_date,
  ultimo_peso_kg numeric(5,2) null check (ultimo_peso_kg is null or ultimo_peso_kg between 25 and 350),
  peso_anterior_kg numeric(5,2) null check (peso_anterior_kg is null or peso_anterior_kg between 25 and 350),
  peso_atualizado_em timestamptz null,
  peso_mes_preenchido_em date null,
  adiado_em date null,
  opt_in_ia_em timestamptz null,
  historico_pesos jsonb not null default '[]'::jsonb check (jsonb_typeof(historico_pesos) = 'array' and octet_length(historico_pesos::text) <= 65536),
  atualizado_em timestamptz not null default now()
);

create table if not exists {schema}.ia_avaliacoes_mensais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ciclo_ref date not null,
  nota numeric(3,1) not null check (nota between 0 and 10),
  resumo jsonb not null check (jsonb_typeof(resumo) = 'object' and octet_length(resumo::text) <= 131072),
  criado_em timestamptz not null default now(),
  unique (user_id, ciclo_ref)
);

create index if not exists idx_ia_avaliacoes_user_criado on {schema}.ia_avaliacoes_mensais (user_id, criado_em desc);

create table if not exists {schema}.ia_uso_diario (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  mensagens integer not null default 0 check (mensagens between 0 and 500),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);

revoke all on {schema}.ia_ciclo_peso from public, anon, authenticated;
revoke all on {schema}.ia_avaliacoes_mensais from public, anon, authenticated;
revoke all on {schema}.ia_uso_diario from public, anon, authenticated;
grant all on {schema}.ia_ciclo_peso to service_role;
grant all on {schema}.ia_avaliacoes_mensais to service_role;
grant all on {schema}.ia_uso_diario to service_role;

alter table {schema}.ia_ciclo_peso enable row level security;
alter table {schema}.ia_avaliacoes_mensais enable row level security;
alter table {schema}.ia_uso_diario enable row level security;

-- ============================================================================================================
-- 2. RPCs da pessoa (conferem auth.uid(); trava dupla no servidor para Avaliação Mensal)
-- ============================================================================================================
create or replace function {schema}.minha_ia_estado()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ciclo {schema}.ia_ciclo_peso%rowtype;
  v_dias_no_ciclo integer;
  v_ciclo_completo boolean;
  v_peso_preenchido boolean;
  v_ja_avaliado boolean;
  v_elegivel boolean;
  v_precisa_peso boolean;
  v_mostrar_popup boolean;
  v_uso_hoje integer := 0;
  v_avaliacoes jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  insert into {schema}.ia_ciclo_peso (user_id, inicio_ciclo)
  values (v_uid, v_hoje)
  on conflict (user_id) do nothing;

  select * into v_ciclo from {schema}.ia_ciclo_peso where user_id = v_uid;

  v_dias_no_ciclo := greatest(0, (v_hoje - v_ciclo.inicio_ciclo));
  v_ciclo_completo := v_dias_no_ciclo >= 30;
  v_peso_preenchido := v_ciclo.peso_mes_preenchido_em is not null
    and v_ciclo.peso_mes_preenchido_em >= (v_ciclo.inicio_ciclo + 30);

  select exists(
    select 1 from {schema}.ia_avaliacoes_mensais a
    where a.user_id = v_uid and a.ciclo_ref = v_ciclo.inicio_ciclo
  ) into v_ja_avaliado;

  v_elegivel := v_ciclo_completo and v_peso_preenchido and not v_ja_avaliado;
  v_precisa_peso := v_ciclo_completo and not v_peso_preenchido and not v_ja_avaliado;
  v_mostrar_popup := v_precisa_peso and (v_ciclo.adiado_em is distinct from v_hoje);

  select coalesce(u.mensagens, 0)
    into v_uso_hoje
    from {schema}.ia_uso_diario u
   where u.user_id = v_uid and u.dia = v_hoje;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'ciclo_ref', to_char(a.ciclo_ref, 'YYYY-MM-DD'),
        'nota', a.nota,
        'resumo', a.resumo,
        'criado_em', a.criado_em
      )
      order by a.criado_em desc
    ),
    '[]'::jsonb
  )
  into v_avaliacoes
  from (
    select id, ciclo_ref, nota, resumo, criado_em
    from {schema}.ia_avaliacoes_mensais
    where user_id = v_uid
    order by criado_em desc
    limit 12
  ) a;

  return jsonb_build_object(
    'ok', true,
    'hoje', to_char(v_hoje, 'YYYY-MM-DD'),
    'ciclo', jsonb_build_object(
      'inicio_ciclo', to_char(v_ciclo.inicio_ciclo, 'YYYY-MM-DD'),
      'dias_no_ciclo', v_dias_no_ciclo,
      'dias_restantes', greatest(0, 30 - v_dias_no_ciclo),
      'ultimo_peso_kg', v_ciclo.ultimo_peso_kg,
      'peso_anterior_kg', v_ciclo.peso_anterior_kg,
      'peso_atualizado_em', v_ciclo.peso_atualizado_em,
      'peso_mes_preenchido_em', case when v_ciclo.peso_mes_preenchido_em is not null then to_char(v_ciclo.peso_mes_preenchido_em, 'YYYY-MM-DD') else null end,
      'adiado_em', case when v_ciclo.adiado_em is not null then to_char(v_ciclo.adiado_em, 'YYYY-MM-DD') else null end,
      'opt_in_ia_em', v_ciclo.opt_in_ia_em,
      'historico_pesos', v_ciclo.historico_pesos
    ),
    'ciclo_completo', v_ciclo_completo,
    'peso_preenchido', v_peso_preenchido,
    'precisa_peso_mensal', v_precisa_peso,
    'mostrar_popup_peso', v_mostrar_popup,
    'elegivel_avaliacao', v_elegivel,
    'avaliacao_aguardando', v_elegivel,
    'uso_hoje', coalesce(v_uso_hoje, 0),
    'limite_diario', 20,
    'avaliacoes', v_avaliacoes
  );
end;
$func$;

revoke all on function {schema}.minha_ia_estado() from public, anon;
grant execute on function {schema}.minha_ia_estado() to authenticated, service_role;

create or replace function {schema}.ia_registrar_peso_mensal(p_peso_kg numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_peso numeric(5,2);
  v_ciclo {schema}.ia_ciclo_peso%rowtype;
  v_novo_hist jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_peso_kg is null or p_peso_kg < 25 or p_peso_kg > 350 then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  v_peso := round(p_peso_kg::numeric, 2);

  insert into {schema}.ia_ciclo_peso (user_id, inicio_ciclo)
  values (v_uid, v_hoje)
  on conflict (user_id) do nothing;

  select * into v_ciclo from {schema}.ia_ciclo_peso where user_id = v_uid for update;

  v_novo_hist := (
    select coalesce(jsonb_agg(elem), '[]'::jsonb)
    from (
      select elem
      from jsonb_array_elements(
        coalesce(v_ciclo.historico_pesos, '[]'::jsonb) ||
        jsonb_build_array(jsonb_build_object('data', to_char(v_hoje, 'YYYY-MM-DD'), 'peso_kg', v_peso))
      ) with ordinality as t(elem, ord)
      order by ord desc
      limit 36
    ) sub
  );

  update {schema}.ia_ciclo_peso
     set peso_anterior_kg = coalesce(v_ciclo.ultimo_peso_kg, v_peso),
         ultimo_peso_kg = v_peso,
         peso_atualizado_em = now(),
         peso_mes_preenchido_em = v_hoje,
         adiado_em = null,
         historico_pesos = v_novo_hist,
         atualizado_em = now()
   where user_id = v_uid;

  return {schema}.minha_ia_estado();
end;
$func$;

revoke all on function {schema}.ia_registrar_peso_mensal(numeric) from public, anon;
grant execute on function {schema}.ia_registrar_peso_mensal(numeric) to authenticated, service_role;

create or replace function {schema}.ia_adiar_peso_hoje()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  insert into {schema}.ia_ciclo_peso (user_id, inicio_ciclo, adiado_em, atualizado_em)
  values (v_uid, v_hoje, v_hoje, now())
  on conflict (user_id) do update
    set adiado_em = v_hoje,
        atualizado_em = now();

  return jsonb_build_object('ok', true, 'adiado_em', to_char(v_hoje, 'YYYY-MM-DD'));
end;
$func$;

revoke all on function {schema}.ia_adiar_peso_hoje() from public, anon;
grant execute on function {schema}.ia_adiar_peso_hoje() to authenticated, service_role;

create or replace function {schema}.ia_aceitar_opt_in()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_agora timestamptz := now();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  insert into {schema}.ia_ciclo_peso (user_id, inicio_ciclo, opt_in_ia_em, atualizado_em)
  values (v_uid, v_hoje, v_agora, v_agora)
  on conflict (user_id) do update
    set opt_in_ia_em = coalesce({schema}.ia_ciclo_peso.opt_in_ia_em, v_agora),
        atualizado_em = v_agora;

  return jsonb_build_object('ok', true, 'opt_in_ia_em', v_agora);
end;
$func$;

revoke all on function {schema}.ia_aceitar_opt_in() from public, anon;
grant execute on function {schema}.ia_aceitar_opt_in() to authenticated, service_role;

create or replace function {schema}.ia_consumir_cota(p_limite integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_lim integer := greatest(1, least(coalesce(p_limite, 20), 100));
  v_atual integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  insert into {schema}.ia_uso_diario (user_id, dia, mensagens, atualizado_em)
  values (v_uid, v_hoje, 0, now())
  on conflict (user_id, dia) do nothing;

  select mensagens into v_atual
    from {schema}.ia_uso_diario
   where user_id = v_uid and dia = v_hoje
   for update;

  if v_atual >= v_lim then
    return jsonb_build_object('ok', false, 'erro', 'muitas_acoes', 'uso_hoje', v_atual, 'limite_diario', v_lim);
  end if;

  update {schema}.ia_uso_diario
     set mensagens = mensagens + 1,
         atualizado_em = now()
   where user_id = v_uid and dia = v_hoje
   returning mensagens into v_atual;

  return jsonb_build_object('ok', true, 'uso_hoje', v_atual, 'limite_diario', v_lim);
end;
$func$;

revoke all on function {schema}.ia_consumir_cota(integer) from public, anon;
grant execute on function {schema}.ia_consumir_cota(integer) to authenticated, service_role;

create or replace function {schema}.ia_salvar_avaliacao(p_nota numeric, p_resumo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ciclo {schema}.ia_ciclo_peso%rowtype;
  v_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;

  if p_nota is null or p_nota < 0 or p_nota > 10 or p_resumo is null or jsonb_typeof(p_resumo) <> 'object' then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  if octet_length(p_resumo::text) > 131072 then
    return jsonb_build_object('ok', false, 'erro', 'corpo_grande');
  end if;

  select * into v_ciclo from {schema}.ia_ciclo_peso where user_id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'sem_acesso');
  end if;

  -- Trava dupla obrigatória no servidor: 1 mês completo (>= 30 dias) E peso mensal atualizado
  if (v_hoje - v_ciclo.inicio_ciclo) < 30 then
    return jsonb_build_object('ok', false, 'erro', 'ciclo_incompleto');
  end if;

  if v_ciclo.peso_mes_preenchido_em is null or v_ciclo.peso_mes_preenchido_em < (v_ciclo.inicio_ciclo + 30) then
    return jsonb_build_object('ok', false, 'erro', 'peso_pendente');
  end if;

  insert into {schema}.ia_avaliacoes_mensais (user_id, ciclo_ref, nota, resumo)
  values (v_uid, v_ciclo.inicio_ciclo, round(p_nota::numeric, 1), p_resumo)
  on conflict (user_id, ciclo_ref) do update
    set nota = excluded.nota,
        resumo = excluded.resumo,
        criado_em = now()
  returning id into v_id;

  -- Inicia novo ciclo de 30 dias a partir de hoje
  update {schema}.ia_ciclo_peso
     set inicio_ciclo = v_hoje,
         peso_mes_preenchido_em = null,
         adiado_em = null,
         atualizado_em = now()
   where user_id = v_uid;

  return jsonb_build_object('ok', true, 'id', v_id, 'estado', {schema}.minha_ia_estado());
end;
$func$;

revoke all on function {schema}.ia_salvar_avaliacao(numeric, jsonb) from public, anon;
grant execute on function {schema}.ia_salvar_avaliacao(numeric, jsonb) to authenticated, service_role;

-- ============================================================================================================
-- 3. Limpeza automática em soft-delete de conta (LGPD; hard delete já limpa via on delete cascade)
-- ============================================================================================================
create or replace function {schema}.ia_auth_mudou()
returns trigger
language plpgsql
security definer
set search_path = ''
as $trig$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from {schema}.ia_avaliacoes_mensais where user_id = new.id;
    delete from {schema}.ia_uso_diario where user_id = new.id;
    delete from {schema}.ia_ciclo_peso where user_id = new.id;
  end if;
  return new;
end;
$trig$;

revoke all on function {schema}.ia_auth_mudou() from public, anon, authenticated;

drop trigger if exists physiq_ia_auth_{schema} on auth.users;
create trigger physiq_ia_auth_{schema}
  after update of deleted_at on auth.users
  for each row
  execute function {schema}.ia_auth_mudou();

-- ============================================================================================================
-- 4. Conferência final (falha a transação se algo ficar aberto)
-- ============================================================================================================
do $chk$
begin
  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = '{schema}' and c.relname in ('ia_ciclo_peso', 'ia_avaliacoes_mensais', 'ia_uso_diario') and c.relrowsecurity
    having count(*) = 3
  ) then
    raise exception 'tabelas da Physiq IA sem RLS ligado em {schema}';
  end if;

  if has_table_privilege('anon', '{schema}.ia_ciclo_peso', 'SELECT')
     or has_table_privilege('authenticated', '{schema}.ia_ciclo_peso', 'SELECT')
     or has_table_privilege('authenticated', '{schema}.ia_avaliacoes_mensais', 'SELECT')
     or has_table_privilege('authenticated', '{schema}.ia_uso_diario', 'SELECT') then
    raise exception 'tabelas da Physiq IA com acesso direto indevido em {schema}';
  end if;

  if has_function_privilege('anon', '{schema}.minha_ia_estado()', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.ia_registrar_peso_mensal(numeric)', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.ia_consumir_cota(integer)', 'EXECUTE')
     or has_function_privilege('anon', '{schema}.ia_salvar_avaliacao(numeric, jsonb)', 'EXECUTE') then
    raise exception 'RPCs da Physiq IA acessíveis para anon em {schema}';
  end if;
end $chk$;
