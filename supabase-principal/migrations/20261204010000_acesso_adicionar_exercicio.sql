-- Physiq (04/12/2026) — Nova chave de acesso 'treino_adicionar_exercicio' na aba Acessos do personal (banco principal, staging + public).
-- 100% aditiva e idempotente:
--   · amplia CHECKs de aluno_acessos e aluno_acessos_log para aceitar 'treino_adicionar_exercicio' ('bloqueado' | 'liberado');
--   · atualiza wa_log_aluno_acessos, wa_acessos_json e acessos_salvar (padrão 'bloqueado' para aluno de personal);
--   · cria RPC meu_acesso_adicionar_exercicio() (SECURITY DEFINER, confere auth.uid()) para o app do aluno consultar com segurança.
-- Reversa: supabase-principal/reversas/20261204010000_acesso_adicionar_exercicio_reversa.sql

select set_config('lock_timeout', '5s', true);

-- 1. Ampliar CHECKs em aluno_acessos e aluno_acessos_log
alter table {schema}.aluno_acessos drop constraint if exists aluno_acessos_chave_chk;
alter table {schema}.aluno_acessos drop constraint if exists aluno_acessos_nivel_chk;
alter table {schema}.aluno_acessos
  add constraint aluno_acessos_chave_chk check (chave in ('dieta', 'treino_adicionar_exercicio')),
  add constraint aluno_acessos_nivel_chk check (
    (chave = 'dieta' and nivel in ('ver', 'mexer'))
    or (chave = 'treino_adicionar_exercicio' and nivel in ('bloqueado', 'liberado'))
  );

alter table {schema}.aluno_acessos_log drop constraint if exists aluno_acessos_log_chave_chk;
alter table {schema}.aluno_acessos_log drop constraint if exists aluno_acessos_log_valores_chk;
alter table {schema}.aluno_acessos_log
  add constraint aluno_acessos_log_chave_chk
    check (chave in ('acesso_app', 'diario_alimentar', 'acesso_link', 'dieta', 'treino_series', 'treino_adicionar_exercicio')),
  add constraint aluno_acessos_log_valores_chk check (de <> para and (
       (chave in ('acesso_app', 'diario_alimentar', 'acesso_link', 'treino_adicionar_exercicio') and de in ('bloqueado', 'liberado') and para in ('bloqueado', 'liberado'))
    or (chave in ('dieta', 'treino_series') and de in ('ver', 'mexer') and para in ('ver', 'mexer'))));

-- 2. Gatilho de histórico (padrão inicial: 'ver' para dieta, 'bloqueado' para treino_adicionar_exercicio)
create or replace function {schema}.wa_log_aluno_acessos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_padrao text := case when new.chave = 'dieta' then 'ver' else 'bloqueado' end;
begin
  if tg_op = 'INSERT' then
    if new.nivel <> v_padrao then
      insert into {schema}.aluno_acessos_log (paciente_id, chave, de, para, por)
      values (new.paciente_id, new.chave, v_padrao, new.nivel, coalesce(new.alterado_por, auth.uid()));
    end if;
  elsif old.nivel is distinct from new.nivel then
    insert into {schema}.aluno_acessos_log (paciente_id, chave, de, para, por)
    values (new.paciente_id, new.chave, old.nivel, new.nivel, coalesce(new.alterado_por, auth.uid()));
  end if;
  return null;
end;
$$;
revoke all on function {schema}.wa_log_aluno_acessos() from public, anon, authenticated;
grant execute on function {schema}.wa_log_aluno_acessos() to service_role;

-- 3. wa_acessos_json passa a devolver treino_adicionar_exercicio (padrão 'bloqueado')
create or replace function {schema}.wa_acessos_json(p_paciente uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p {schema}.pacientes%rowtype;
  v_c {schema}.contas%rowtype;
  v_aj jsonb;
  v_dieta text;
  v_add_ex text;
begin
  select * into v_p from {schema}.pacientes where id = p_paciente;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'aluno_inexistente');
  end if;
  select * into v_c from {schema}.contas where id = v_p.conta_id;
  v_aj := {schema}.ajustes_do_aluno(v_p.config, v_p.user_id is not null);
  select a.nivel into v_dieta from {schema}.aluno_acessos a where a.paciente_id = v_p.id and a.chave = 'dieta';
  select a.nivel into v_add_ex from {schema}.aluno_acessos a where a.paciente_id = v_p.id and a.chave = 'treino_adicionar_exercicio';
  return jsonb_build_object(
    'ok', true,
    'paciente_id', v_p.id,
    'user_id', v_p.user_id,
    'conta_id', v_p.conta_id,
    'treino_user_id', v_p.treino_user_id,
    'tem_login', v_p.user_id is not null,
    'conta_modulos', to_jsonb(coalesce({schema}.modulos_do_plano(v_c.plano), array[]::text[])),
    'modulos', to_jsonb(case
        when v_c.origem = 'app' then case when v_p.ativo then coalesce(
            (select array(select md from unnest(pa.modulos) md where md in ('treino', 'nutricao'))
               from {schema}.planos_aluno pa where pa.id = v_p.plano_aluno_id), array['treino']::text[]) else array[]::text[] end
        else coalesce({schema}.w13_modulos_do_aluno(v_p.personal_id, v_p.nutricionista_id, v_c.plano), array[]::text[]) end),
    'tem_nutricionista', {schema}.wa_nutricao_de_verdade(v_p.id),
    'pode_mudar', {schema}.w14_pode_editar(v_p.id),
    'linhas', jsonb_build_object(
      'acesso_app', case when (v_aj ->> 'acesso_app')::boolean then 'liberado' else 'bloqueado' end,
      'diario_alimentar', case when (v_aj ->> 'diario_alimentar')::boolean then 'liberado' else 'bloqueado' end,
      'acesso_link', case when (v_aj ->> 'acesso_link')::boolean then 'liberado' else 'bloqueado' end,
      'dieta', coalesce(v_dieta, 'ver'),
      'treino_adicionar_exercicio', coalesce(v_add_ex, 'bloqueado')),
    'mudancas', coalesce((
      select jsonb_object_agg(x.chave, jsonb_build_object('de', x.de, 'para', x.para, 'em', x.em,
                                                         'por_nome', {schema}.nome_da_pessoa(x.por)))
        from (select distinct on (l.chave) l.chave, l.de, l.para, l.por, l.em
                from {schema}.aluno_acessos_log l where l.paciente_id = v_p.id
               order by l.chave, l.em desc, l.id) x), '{}'::jsonb));
end;
$$;
revoke all on function {schema}.wa_acessos_json(uuid) from public, anon, authenticated;
grant execute on function {schema}.wa_acessos_json(uuid) to service_role;

-- 4. acessos_salvar aceita treino_adicionar_exercicio ('bloqueado' | 'liberado')
create or replace function {schema}.acessos_salvar(p_aluno uuid, p_chave text, p_valor text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb;
  v_id uuid;
  v_p {schema}.pacientes%rowtype;
  v_antes text;
begin
  if p_chave is null or p_valor is null
     or p_chave not in ('acesso_app', 'diario_alimentar', 'acesso_link', 'dieta', 'treino_adicionar_exercicio')
     or (p_chave = 'dieta' and p_valor not in ('ver', 'mexer'))
     or (p_chave <> 'dieta' and p_valor not in ('bloqueado', 'liberado')) then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;
  v_r := {schema}.wa_rota(p_aluno);
  if not (v_r ->> 'ok')::boolean then
    return v_r;
  end if;
  v_id := (v_r ->> 'id')::uuid;
  if not {schema}.w14_pode_editar(v_id) then
    return jsonb_build_object('ok', false, 'erro', 'sem_acesso');
  end if;
  select * into v_p from {schema}.pacientes where id = v_id for update;
  if p_chave = 'acesso_app' and v_p.user_id is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login_do_aluno');
  end if;
  if p_chave in ('dieta', 'diario_alimentar', 'acesso_link') and not {schema}.wa_nutricao_de_verdade(v_id) then
    return jsonb_build_object('ok', false, 'erro', 'sem_nutricao');
  end if;
  if p_chave = 'dieta' then
    select a.nivel into v_antes from {schema}.aluno_acessos a where a.paciente_id = v_id and a.chave = 'dieta' for update;
    if coalesce(v_antes, 'ver') is distinct from p_valor then
      insert into {schema}.aluno_acessos (paciente_id, chave, nivel, alterado_por, alterado_em)
      values (v_id, 'dieta', p_valor, auth.uid(), now())
      on conflict (paciente_id, chave) do update
        set nivel = excluded.nivel, alterado_por = excluded.alterado_por, alterado_em = excluded.alterado_em;
      if p_valor = 'mexer' then
        perform {schema}.wa_aviso_aluno(v_p.user_id,
          'Sua dieta foi liberada: agora você pode pôr e tirar alimentos no seu dia', '/dieta');
      end if;
    end if;
  elsif p_chave = 'treino_adicionar_exercicio' then
    select a.nivel into v_antes from {schema}.aluno_acessos a where a.paciente_id = v_id and a.chave = 'treino_adicionar_exercicio' for update;
    if coalesce(v_antes, 'bloqueado') is distinct from p_valor then
      insert into {schema}.aluno_acessos (paciente_id, chave, nivel, alterado_por, alterado_em)
      values (v_id, 'treino_adicionar_exercicio', p_valor, auth.uid(), now())
      on conflict (paciente_id, chave) do update
        set nivel = excluded.nivel, alterado_por = excluded.alterado_por, alterado_em = excluded.alterado_em;
      if p_valor = 'liberado' then
        perform {schema}.wa_aviso_aluno(v_p.user_id,
          'Agora você pode adicionar novos exercícios no seu treino do dia', '/treino');
      end if;
    end if;
  else
    v_r := {schema}.aluno_salvar_ajustes(p_aluno, jsonb_build_object(p_chave, p_valor = 'liberado'));
    if not coalesce((v_r ->> 'ok')::boolean, false) then
      return jsonb_build_object('ok', false, 'erro', coalesce(v_r ->> 'erro', 'erro_interno'));
    end if;
  end if;
  return {schema}.wa_acessos_json(v_id);
end;
$$;
revoke all on function {schema}.acessos_salvar(uuid, text, text) from public, anon;
grant execute on function {schema}.acessos_salvar(uuid, text, text) to authenticated, service_role;

-- 5. RPC para o próprio aluno consultar se pode adicionar exercício no treino de hoje
create or replace function {schema}.meu_acesso_adicionar_exercicio() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_pode boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_login');
  end if;
  if {schema}.eh_master() then
    return jsonb_build_object('ok', true, 'adicionar_exercicio', true);
  end if;
  -- Liberado se treina sem personal (conta origem = 'app') OU se o personal marcou 'liberado' em aluno_acessos
  select exists(
    select 1
      from {schema}.pacientes p
      left join {schema}.contas c on c.id = p.conta_id
      left join {schema}.aluno_acessos a on a.paciente_id = p.id and a.chave = 'treino_adicionar_exercicio'
     where p.user_id = v_uid
       and p.deleted_at is null
       and p.ativo
       and (c.origem = 'app' or a.nivel = 'liberado')
  ) into v_pode;
  return jsonb_build_object('ok', true, 'adicionar_exercicio', coalesce(v_pode, false));
end;
$$;
revoke all on function {schema}.meu_acesso_adicionar_exercicio() from public, anon;
grant execute on function {schema}.meu_acesso_adicionar_exercicio() to authenticated, service_role;
