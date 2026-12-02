-- Reversa da migration 20261202170000_physiq_ia_avaliacao.sql (remove gatilho, RPCs e tabelas da Physiq IA).
select set_config('lock_timeout', '5s', true);

drop trigger if exists physiq_ia_auth_{schema} on auth.users;
drop function if exists {schema}.ia_auth_mudou();
drop function if exists {schema}.ia_salvar_avaliacao(numeric, jsonb);
drop function if exists {schema}.ia_consumir_cota(integer);
drop function if exists {schema}.ia_aceitar_opt_in();
drop function if exists {schema}.ia_adiar_peso_hoje();
drop function if exists {schema}.ia_registrar_peso_mensal(numeric);
drop function if exists {schema}.minha_ia_estado();
drop table if exists {schema}.ia_uso_diario;
drop table if exists {schema}.ia_avaliacoes_mensais;
drop table if exists {schema}.ia_ciclo_peso;
