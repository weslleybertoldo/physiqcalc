-- Reversa da migration 20261202150000_sono_aluno.sql (remove gatilho, RPCs e tabela de sono do aluno).
select set_config('lock_timeout', '5s', true);

drop trigger if exists physiq_sono_aluno_auth_{schema} on auth.users;
drop function if exists {schema}.sono_aluno_auth_mudou();
drop function if exists {schema}.sono_excluir(date);
drop function if exists {schema}.sono_sincronizar(jsonb);
drop function if exists {schema}.sono_salvar(date, integer, smallint, text, text, integer);
drop function if exists {schema}.meu_sono(date, date);
drop table if exists {schema}.aluno_sono;
