-- =====================================================================
-- DivaFans · Real media on posts (decision A29)
--
-- 1. Post media items may reference an upload: {"upload": <uuid>, "kind":
--    "image"|"video", "sha256": <file hash>}. Only the post's creator's own
--    CLEAN post uploads may be referenced (every role, including the server).
-- 2. Any post carrying an upload waits for house review before anyone but
--    its creator and the owner can see it (the review gate stands in for an
--    automated hash-matching scanner until one is approved).
-- 3. Takedown fingerprints of an upload item are the FILE's sha256, so a
--    removed file can't come back under a new upload id.
-- 4. posts.expires_at: a creator may let a post disappear; the cron job
--    deletes it and its files. Not allowed on pay-per-view posts.
-- =====================================================================

-- 3. File hash for upload items; unchanged for every other item.
create or replace function app.media_hashes(p_media jsonb) returns text[]
language sql immutable set search_path = app, pg_temp as $$
  select coalesce(array_agg(h order by h), '{}')
    from (
      select case when e ? 'sha256' and (e ->> 'sha256') ~ '^[0-9a-f]{64}$' then e ->> 'sha256'
                  else encode(sha256(convert_to(e::text, 'UTF8')), 'hex') end as h
        from jsonb_array_elements(coalesce(p_media, '[]'::jsonb)) e
    ) x
$$;
reindex index app.post_content_media_hashes;

-- 1. Upload references must be the creator's own clean post uploads with the recorded hash and kind.
create function app.post_uploads_valid(p_post uuid, p_media jsonb) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (
    select 1
      from jsonb_array_elements(coalesce(p_media, '[]'::jsonb)) e
      left join app.posts p on p.id = p_post
      left join app.media_uploads u on u.id = case when (e ->> 'upload') ~ '^[0-9a-f-]{36}$' then (e ->> 'upload')::uuid end
     where e ? 'upload'
       and (u.id is null or u.owner_id is distinct from p.creator_id or u.status <> 'clean' or u.purpose <> 'post'
            or u.sha256 is distinct from (e ->> 'sha256')
            or (e ->> 'kind') is distinct from split_part(u.sniffed_mime, '/', 1))
  )
$$;
revoke all on function app.post_uploads_valid(uuid, jsonb) from public;
grant execute on function app.post_uploads_valid(uuid, jsonb) to mk_app;

create function app.post_has_uploads(p_media jsonb) returns boolean
language sql immutable set search_path = app, pg_temp as $$
  select exists (select 1 from jsonb_array_elements(coalesce(p_media, '[]'::jsonb)) e where e ? 'upload')
$$;
revoke all on function app.post_has_uploads(jsonb) from public;
grant execute on function app.post_has_uploads(jsonb) to mk_app;

-- SECURITY INVOKER guard (current_user is the caller); lookups go through the definer helper.
create function app.post_content_uploads_guard() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if (tg_op = 'INSERT' or new.media is distinct from old.media) and not app.post_uploads_valid(new.post_id, new.media) then
    raise exception 'invalid upload reference' using errcode = '42501', hint = 'invalid_upload';
  end if;
  return new;
end $$;
create trigger post_content_uploads_guard before insert or update of media on app.post_content
  for each row execute function app.post_content_uploads_guard();

-- 2. New or changed uploaded media sends the post to house review, whatever the review mode.
create function app.require_upload_review(p_post uuid) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.posts set review_state = 'pending',
         review_reasons = (select array_agg(distinct r) from unnest(review_reasons || array['uploaded_media']) r),
         review_note = null, reviewed_by = null, reviewed_at = null
   where id = p_post and creator_id = app.uid()
$$;
revoke all on function app.require_upload_review(uuid) from public;
grant execute on function app.require_upload_review(uuid) to mk_app;

create function app.post_content_upload_review() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if current_user = 'mk_app' and app.post_has_uploads(new.media)
     and (tg_op = 'INSERT' or new.media is distinct from old.media) then
    perform app.require_upload_review(new.post_id);
  end if;
  return new;
end $$;
create trigger post_content_upload_review after insert or update of media on app.post_content
  for each row execute function app.post_content_upload_review();

-- 4. Disappearing posts.
alter table app.posts add column expires_at timestamptz;
alter table app.posts add constraint posts_expiry_not_ppv check (expires_at is null or access <> 'ppv');
create index posts_expiring on app.posts (expires_at) where expires_at is not null;

-- Upload rows may now be marked deleted with the time their file was removed.
alter table app.media_uploads add column deleted_at timestamptz;
grant update (expires_at) on app.posts to mk_app;
