-- Members can report a comment; the house can hide it, and put back what it hid.

-- Set only when the house (or a critical report) hid the comment, so a comment
-- its author or the creator removed can never be restored.
alter table app.post_comments add column house_hidden boolean not null default false;

-- Server-side use only (files the report): the author of a comment the caller can see.
create function app.comment_author(p_comment uuid) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select c.author_id from app.post_comments c
   where c.id = p_comment and c.hidden_at is null and app.is_active()
     and app.can_view_post(c.post_id) and not app.is_blocked_between(app.uid(), c.author_id)
$$;

-- Staff see only reported comments, never from their own reports or reports about them.
create function app.reported_comment(p_report uuid) returns table (body text, hidden boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.body, c.hidden_at is not null
    from app.reports r join app.post_comments c on c.id = r.target_id
   where r.id = p_report and r.target_type = 'comment'
     and (app.is_owner() or (app.has_capability('reports.view')
          and r.reporter_id <> app.uid() and r.target_user_id is distinct from app.uid()))
$$;

create function app.moderate_comment(p_report uuid, p_hide boolean) returns boolean
language sql volatile security definer set search_path = app, pg_temp as $$
  with done as (
    update app.post_comments c
       set hidden_at = case when p_hide then now() end, house_hidden = p_hide
      from app.reports r
     where r.id = p_report and r.target_type = 'comment' and c.id = r.target_id
       and (app.is_owner() or (app.has_capability('content.hide')
            and r.reporter_id <> app.uid() and r.target_user_id is distinct from app.uid()))
       and case when p_hide then c.hidden_at is null else c.house_hidden end
    returning 1
  )
  select exists (select 1 from done)
$$;
revoke all on function app.comment_author(uuid), app.reported_comment(uuid), app.moderate_comment(uuid, boolean) from public;
grant execute on function app.comment_author(uuid), app.reported_comment(uuid), app.moderate_comment(uuid, boolean) to mk_app;

alter table app.moderation_actions drop constraint moderation_actions_action_check;
alter table app.moderation_actions add constraint moderation_actions_action_check check (action in (
  'in_review', 'dismiss', 'hide_post', 'restore_post', 'suspend_user', 'escalate', 'resolve', 'auto_hide_post',
  'takedown_remove', 'takedown_hide', 'hide_comment', 'restore_comment', 'auto_hide_comment'));
