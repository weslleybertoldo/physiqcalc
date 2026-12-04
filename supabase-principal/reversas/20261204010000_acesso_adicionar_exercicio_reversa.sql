-- Reversa da migration 20261204010000_acesso_adicionar_exercicio.sql
drop function if exists {schema}.meu_acesso_adicionar_exercicio();
delete from {schema}.aluno_acessos where chave = 'treino_adicionar_exercicio';
delete from {schema}.aluno_acessos_log where chave = 'treino_adicionar_exercicio';
