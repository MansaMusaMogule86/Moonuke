-- =====================================================================
-- DivaFans · The owner may approve creator addresses (decision A26)
--
-- The creator allowlist was read-only to the app. The owner now adds an
-- address by issuing a creator invitation from the owner console, in the
-- same transaction as the invitation. Only the owner (app.is_owner(): active
-- owner at AAL2) may insert, only 'production' rows, and nobody may update
-- or delete through the app role. Guard triggers are unchanged.
-- =====================================================================

grant insert on app.creator_allowlist to mk_app;
create policy creator_allowlist_owner_insert on app.creator_allowlist for insert to mk_app
  with check (app.is_owner() and source = 'production');
