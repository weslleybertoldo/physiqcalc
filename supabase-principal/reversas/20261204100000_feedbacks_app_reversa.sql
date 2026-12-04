-- Reversa da migração 20261204100000_feedbacks_app.sql
select set_config('lock_timeout', '5s', true);
drop table if exists {schema}.feedbacks;
