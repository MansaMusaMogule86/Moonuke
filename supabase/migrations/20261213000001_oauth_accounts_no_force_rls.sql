-- Google sign-in links are written by the privileged system() path, which runs as the
-- table owner. FORCE RLS applied the mk_app-only policies to the owner too, so on a
-- non-superuser production login every insert failed ("new row violates row-level
-- security policy"). Like every other table, RLS now binds mk_app (viewer queries) only.
alter table app.oauth_accounts no force row level security;
