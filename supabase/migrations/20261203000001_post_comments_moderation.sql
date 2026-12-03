-- Likes and comments go on screen: comments get a removal path, and readers get
-- names, never author ids. Fans stay pseudonymous to each other; only the post's
-- creator and the house see a fan's alias (same rule as messaging).

-- Rows are readable by their author, the post's creator and the house. Everyone
-- else reads through app.list_post_comments(), which returns no author ids.
drop policy post_comments_select on app.post_comments;
create policy post_comments_select on app.post_comments for select to mk_app
  using (author_id = app.uid() or app.owns_post(post_id) or app.is_owner());

-- A house pause on messaging also pauses comments.
drop policy post_comments_insert on app.post_comments;
create policy post_comments_insert on app.post_comments for insert to mk_app
  with check (author_id = app.uid() and hidden_at is null and app.can_view_post(post_id)
              and not app.messaging_restricted(author_id));

-- Removal hides the comment (kept as evidence until retention is decided).
drop policy post_comments_delete on app.post_comments;
revoke delete on app.post_comments from mk_app;

create function app.list_post_comments(p_post uuid)
returns table (id uuid, body text, created_at timestamptz, author text, by_creator boolean, mine boolean, can_remove boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.id, c.body, c.created_at,
         case
           when c.author_id = p.creator_id then cr.display_name
           when c.author_id = app.uid() or p.creator_id = app.uid() or app.is_owner()
             then coalesce(nullif(btrim(u.fan_alias::text), ''), u.alias::text)
           else 'Member'
         end,
         c.author_id = p.creator_id,
         c.author_id = app.uid(),
         c.author_id = app.uid() or p.creator_id = app.uid() or app.is_owner()
    from app.post_comments c
    join app.posts p on p.id = c.post_id
    join app.creators cr on cr.user_id = p.creator_id
    join app.users u on u.id = c.author_id and u.status = 'active'
   where c.post_id = p_post and c.hidden_at is null
     and app.can_view_post(p_post)
     and not app.is_blocked_between(app.uid(), c.author_id)
   order by c.created_at desc, c.id
   limit 200
$$;

create function app.remove_post_comment(p_comment uuid) returns boolean
language sql volatile security definer set search_path = app, pg_temp as $$
  with gone as (
    update app.post_comments c set hidden_at = now()
     where c.id = p_comment and c.hidden_at is null and app.is_active()
       and (c.author_id = app.uid() or app.owns_post(c.post_id) or app.is_owner())
    returning 1
  )
  select exists (select 1 from gone)
$$;
revoke all on function app.list_post_comments(uuid), app.remove_post_comment(uuid) from public;
grant execute on function app.list_post_comments(uuid), app.remove_post_comment(uuid) to mk_app;
