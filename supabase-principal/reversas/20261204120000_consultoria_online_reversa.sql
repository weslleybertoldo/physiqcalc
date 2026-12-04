-- Reversa da migração 20261204120000_consultoria_online.sql
select set_config('lock_timeout', '5s', true);
drop table if exists {schema}.consultoria_agendamentos;
drop table if exists {schema}.consultoria_compras;
