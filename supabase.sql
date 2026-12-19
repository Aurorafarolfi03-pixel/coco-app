-- Copia tutto e premi Run nell'SQL Editor di Supabase.
create table if not exists items (
  col text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (col, id)
);
create table if not exists secrets (
  key text primary key,
  value jsonb not null
);
-- Nessuno può leggere le tabelle da fuori: solo l'app, con la chiave di servizio.
alter table items enable row level security;
alter table secrets enable row level security;
-- Cartella pubblica per le foto delle ricette.
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
