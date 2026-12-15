-- A34: the main site and the CRM address get separate logins (the session cookie is per address again).
-- Sessions issued under the shared cookie of A28 are ended once, so none stays valid behind a cookie
-- the app no longer reads. Everyone signs in again after this deploy.
update app.sessions set revoked_at = now() where revoked_at is null;
