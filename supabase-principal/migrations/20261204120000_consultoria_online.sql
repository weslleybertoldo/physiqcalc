-- Physiq Bloco 3 (04/12/2026) — Consultoria ao vivo (30 min, R$ 50) com créditos Mercado Pago, agenda do personal e Google Agenda/Meet.
-- Idempotente e 100% aditiva no BANCO PRINCIPAL (staging + public):
--   1. {schema}.consultoria_compras      — pacotes/créditos comprados pelo aluno (1 crédito = R$ 50,00; pode comprar N e usar 1 por vez ou vários)
--   2. {schema}.consultoria_agendamentos — vínculo 1:1 com {schema}.agendamentos do personal + google_event_id + meet_link
-- RLS fechado em ambas (acesso exclusivo via Edge Functions `consultoria-online` e `mp-webhook-aluno` com service_role).
--
-- Reversa:
--   supabase-principal/reversas/20261204120000_consultoria_online_reversa.sql

select set_config('lock_timeout', '5s', true);

create table if not exists {schema}.consultoria_compras (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_aluno text not null,
  nome_aluno text null,
  quantidade_total smallint not null check (quantidade_total between 1 and 20),
  quantidade_usada smallint not null default 0 check (quantidade_usada >= 0 and quantidade_usada <= quantidade_total),
  valor_unitario_centavos integer not null default 5000 check (valor_unitario_centavos between 100 and 1000000),
  valor_total_centavos integer not null check (valor_total_centavos = quantidade_total * valor_unitario_centavos),
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'cancelado', 'expirado')),
  mp_payment_id text null,
  mp_collector_id bigint null,
  pix_qr_base64 text null,
  pix_copia_cola text null,
  pix_expira_em timestamptz null,
  pago_em timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_consultoria_compras_mp_payment
  on {schema}.consultoria_compras (mp_payment_id)
  where mp_payment_id is not null;
create index if not exists idx_consultoria_compras_user
  on {schema}.consultoria_compras (user_id, created_at desc);

create table if not exists {schema}.consultoria_agendamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  compra_id uuid not null references {schema}.consultoria_compras(id) on delete restrict,
  agendamento_id uuid not null references {schema}.agendamentos(id) on delete cascade,
  profissional_id uuid not null,
  email_aluno text not null,
  nome_aluno text null,
  google_event_id text null,
  meet_link text null,
  google_erro text null,
  aceitou_sem_reembolso_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agendamento_id)
);

create index if not exists idx_consultoria_agendamentos_user
  on {schema}.consultoria_agendamentos (user_id, created_at desc);

revoke all on {schema}.consultoria_compras from public, anon, authenticated;
revoke all on {schema}.consultoria_agendamentos from public, anon, authenticated;
grant all on {schema}.consultoria_compras to service_role;
grant all on {schema}.consultoria_agendamentos to service_role;
alter table {schema}.consultoria_compras enable row level security;
alter table {schema}.consultoria_agendamentos enable row level security;
