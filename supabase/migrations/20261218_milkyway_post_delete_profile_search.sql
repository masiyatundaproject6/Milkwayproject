begin;

grant select, delete on table public.mw_posts to authenticated;

drop policy if exists mw_posts_delete on public.mw_posts;
create policy mw_posts_delete
on public.mw_posts
for delete
to authenticated
using (author_id::text = (select auth.uid())::text);

create or replace function public.mw_cleanup_post_children()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.to_regclass('public.mw_signals') is not null then
    execute 'delete from public.mw_signals where post_id = $1' using old.id;
  end if;
  if pg_catalog.to_regclass('public.mw_saves') is not null then
    execute 'delete from public.mw_saves where post_id = $1' using old.id;
  end if;
  if pg_catalog.to_regclass('public.mw_echoes') is not null then
    execute 'delete from public.mw_echoes where post_id = $1' using old.id;
  end if;
  if pg_catalog.to_regclass('public.mw_post_files') is not null then
    execute 'delete from public.mw_post_files where post_id = $1' using old.id;
  end if;
  return old;
end;
$$;

revoke all on function public.mw_cleanup_post_children() from public, anon, authenticated;
drop trigger if exists mw_posts_cleanup_children on public.mw_posts;
create trigger mw_posts_cleanup_children
before delete on public.mw_posts
for each row execute function public.mw_cleanup_post_children();

alter table public.mw_profiles enable row level security;
grant select (id, username, display_name, avatar_url) on table public.mw_profiles to anon, authenticated;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'mw_profiles' and column_name = 'full_name'
  ) then
    execute 'grant select (full_name) on table public.mw_profiles to anon, authenticated';
  end if;
end;
$$;

drop policy if exists mw_profiles_public_search on public.mw_profiles;
create policy mw_profiles_public_search
on public.mw_profiles
for select
to anon, authenticated
using (
  coalesce(is_private, false) = false
  or id::text = (select auth.uid())::text
);

notify pgrst, 'reload schema';
commit;
