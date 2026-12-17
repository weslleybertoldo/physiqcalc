-- Physiq (16/12/2026) — Expor data de nascimento já cadastrada em `meu_perfil_aluno()` (banco principal, staging + public).
-- 100% aditiva e idempotente:
--   · inclui o campo 'nascimento' ('YYYY-MM-DD' ou null) lido de `{schema}.pacientes` no retorno JSON de `meu_perfil_aluno()`,
--     mantendo todas as chaves existentes, search_path vazio e permissões SECURITY DEFINER.
-- Reversa: supabase-principal/reversas/20261216213000_perfil_aluno_nascimento_reversa.sql

select set_config('lock_timeout', '5s', true);

create or replace function {schema}.meu_perfil_aluno() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_nome text;
  v_dados jsonb;
  v_meta jsonb;
begin
  if v_uid is null then
    return null;
  end if;
  select p.nome, coalesce(p.dados_profissionais, '{}'::jsonb) into v_nome, v_dados from {schema}.profiles p where p.id = v_uid;
  select coalesce(u.raw_user_meta_data, '{}'::jsonb) into v_meta from auth.users u where u.id = v_uid;
  return jsonb_build_object(
    'nome', coalesce(nullif(btrim(v_nome), ''), v_meta ->> 'full_name', v_meta ->> 'name'),
    'foto_propria', nullif(btrim(coalesce(v_dados ->> 'foto_url', '')), ''),
    'foto_url', coalesce(nullif(btrim(coalesce(v_dados ->> 'foto_url', '')), ''), v_meta ->> 'avatar_url', v_meta ->> 'picture'),
    'aluno_desde', (select min(p.created_at) from {schema}.pacientes p where p.user_id = v_uid and p.deleted_at is null),
    'objetivo', (select btrim(p.objetivo) from {schema}.pacientes p
                  where p.user_id = v_uid and p.deleted_at is null and nullif(btrim(coalesce(p.objetivo, '')), '') is not null
                  order by p.ativo desc, p.created_at limit 1),
    'nascimento', (select to_char(p.nascimento, 'YYYY-MM-DD') from {schema}.pacientes p
                    where p.user_id = v_uid and p.deleted_at is null and p.nascimento is not null
                    order by p.ativo desc, p.created_at limit 1),
    'profissionais', coalesce((
      select jsonb_agg(x.j order by x.ordem, x.nome)
        from (
          select distinct on (r.prof_id, r.papel) r.ordem, coalesce(nullif(btrim(pr.nome), ''), split_part(coalesce(pr.email, ''), '@', 1)) as nome,
            jsonb_build_object(
              'id', r.prof_id,
              'papel', r.papel,
              'nome', coalesce(nullif(btrim(pr.nome), ''), split_part(coalesce(pr.email, ''), '@', 1)),
              'foto_url', coalesce(nullif(btrim(coalesce(pr.dados_profissionais ->> 'foto_url', '')), ''),
                                   u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture'),
              'whatsapp', nullif(btrim(coalesce(pr.dados_profissionais ->> 'whatsapp_e164', '')), ''),
              'conta_nome', r.conta_nome) as j
            from (
              select p.personal_id as prof_id, 'personal'::text as papel, 1 as ordem, c.nome as conta_nome, p.created_at
                from {schema}.pacientes p join {schema}.contas c on c.id = p.conta_id
               where p.user_id = v_uid and p.deleted_at is null and p.personal_id is not null
                 and 'treino' = any({schema}.modulos_do_plano(c.plano))
              union all
              select p.nutricionista_id, 'nutricionista'::text, 2, c.nome, p.created_at
                from {schema}.pacientes p left join {schema}.contas c on c.id = p.conta_id
               where p.user_id = v_uid and p.deleted_at is null and p.nutricionista_id is not null
                 and (p.conta_id is null or 'nutricao' = any({schema}.modulos_do_plano(c.plano)))
            ) r
            join {schema}.profiles pr on pr.id = r.prof_id
            left join auth.users u on u.id = r.prof_id
           order by r.prof_id, r.papel, r.created_at
        ) x), '[]'::jsonb));
end;
$$;
revoke execute on function {schema}.meu_perfil_aluno() from public, anon;
grant execute on function {schema}.meu_perfil_aluno() to authenticated, service_role;
