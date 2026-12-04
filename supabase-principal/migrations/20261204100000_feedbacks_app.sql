-- Physiq Bloco 2 (04/12/2026) — Feedback de erro/melhoria/outro com foto opcional no BANCO PRINCIPAL (staging + public).
-- Idempotente e 100% aditiva: tabela {schema}.feedbacks com RLS fechado (acesso exclusivo pela Edge Function `feedback` via service_role)
-- e bucket privado `feedbacks` no Storage (upload via signed upload URL de uso único, leitura via signed URL).
--
-- Aplicar:
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261204100000_feedbacks_app.sql --so staging --dry-run
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261204100000_feedbacks_app.sql --so staging
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261204100000_feedbacks_app.sql --so public --dry-run
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261204100000_feedbacks_app.sql --so public
--   python3 scripts/apply_migration_principal.py supabase-principal/migrations/20261204100000_feedbacks_app.sql --compartilhado
-- Reversa:
--   supabase-principal/reversas/20261204100000_feedbacks_app_reversa.sql

select set_config('lock_timeout', '5s', true);

create table if not exists {schema}.feedbacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_usuario text not null,
  nome_usuario text null,
  tipo text not null check (tipo in ('erro', 'melhoria', 'outro')),
  mensagem text not null check (char_length(mensagem) between 3 and 4000),
  tela text null check (tela is null or char_length(tela) <= 200),
  versao_app text null check (versao_app is null or char_length(versao_app) <= 40),
  plataforma text null check (plataforma is null or char_length(plataforma) <= 40),
  foto_path text null check (foto_path is null or char_length(foto_path) <= 400),
  status text not null default 'aberto' check (status in ('aberto', 'em_analise', 'resolvido')),
  nota_master text null check (nota_master is null or char_length(nota_master) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_feedbacks_status_criado on {schema}.feedbacks (status, created_at desc);
create index if not exists idx_feedbacks_user on {schema}.feedbacks (user_id, created_at desc);

revoke all on {schema}.feedbacks from public, anon, authenticated;
grant all on {schema}.feedbacks to service_role;
alter table {schema}.feedbacks enable row level security;

-- @@ compartilhado
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedbacks',
  'feedbacks',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = excluded.allowed_mime_types;
