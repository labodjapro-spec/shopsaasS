-- Table pour tracker les visites sur les boutiques publiques
create table if not exists public.page_views (
  id          bigserial primary key,
  store_id    uuid not null references public.stores(id) on delete cascade,
  page        text not null default '/',   -- slug ou chemin de la page visitée
  referrer    text,                        -- domaine référent brut
  source      text,                        -- source détectée : facebook, tiktok, google, whatsapp, direct, other
  utm_source  text,                        -- utm_source brut depuis l'URL
  utm_medium  text,                        -- utm_medium brut depuis l'URL
  utm_campaign text,                       -- nom de la campagne pub
  created_at  timestamptz not null default now()
);

-- Index pour les requêtes dashboard (par boutique + date)
create index if not exists page_views_store_created on public.page_views (store_id, created_at desc);
-- Index pour filtrer par source
create index if not exists page_views_store_source on public.page_views (store_id, source);

-- RLS : seul le propriétaire/membres peuvent lire, tout le monde peut insérer (tracking anonyme)
alter table public.page_views enable row level security;

create policy "public insert page_views"
  on public.page_views for insert
  with check (true);

create policy "store members read page_views"
  on public.page_views for select
  using (
    store_id in (
      select store_id from public.store_members where user_id = auth.uid()
    )
  );
