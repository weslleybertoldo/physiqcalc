-- Reversa da migration 20261202130000_dieta_interativa_nuvem.sql (remove gatilho, RPCs e tabela da Dieta Interativa).
select set_config('lock_timeout', '5s', true);

drop trigger if exists physiq_dieta_interativa_auth_{schema} on auth.users;
drop function if exists {schema}.dieta_interativa_auth_mudou();
drop function if exists {schema}.dieta_interativa_salvar(jsonb);
drop function if exists {schema}.minha_dieta_interativa();
drop table if exists {schema}.dieta_interativa_estado;
