-- Operations CRM: message COUNTS for the house. Never message text, senders' aliases or fan ids:
-- reading a conversation stays behind audited exceptional access.
-- Only the two registered platform owners (app.platform_owners, active) with two-step sign-in
-- in this session may use the CRM; anyone else, including other owner-role accounts, gets no rows.

create function app.is_crm_operator() returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select app.is_owner()
     and exists (select 1 from app.platform_owners po where po.auth_user_id = app.uid() and po.status = 'active')
$$;

-- Per creator. "unread" = conversations with a message the creator hasn't opened.
create function app.crm_creator_message_counts()
returns table (
  creator_id uuid, conversations int, active_conversations_30d int, messages_30d int,
  fan_messages_30d int, creator_messages_30d int, blast_messages_30d int, held int, unread int, paid_messages_30d int
)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.creator_id,
         count(distinct c.id)::int,
         count(distinct c.id) filter (where c.last_message_at >= now() - interval '30 days')::int,
         count(m.id) filter (where m.created_at >= now() - interval '30 days' and m.status = 'sent')::int,
         count(m.id) filter (where m.created_at >= now() - interval '30 days' and m.status = 'sent' and m.sender_id = c.fan_id)::int,
         count(m.id) filter (where m.created_at >= now() - interval '30 days' and m.status = 'sent' and m.sender_id = c.creator_id)::int,
         count(m.id) filter (where m.created_at >= now() - interval '30 days' and m.status = 'sent' and m.blast_id is not null)::int,
         count(m.id) filter (where m.status = 'held')::int,
         count(distinct c.id) filter (where c.last_message_at is not null
                                        and (c.creator_last_read_at is null or c.creator_last_read_at < c.last_message_at))::int,
         count(m.id) filter (where m.created_at >= now() - interval '30 days' and m.status = 'sent' and m.price_cents is not null)::int
    from app.conversations c
    left join app.messages m on m.conversation_id = c.id
   where app.is_crm_operator()
   group by c.creator_id
$$;

-- Platform-wide per day, oldest first, for the last p_days (1–90) days including today.
create function app.crm_message_daily(p_days int)
returns table (day date, messages int, fan_messages int, creator_messages int, held int)
language sql stable security definer set search_path = app, pg_temp as $$
  select d::date,
         count(m.id) filter (where m.status = 'sent')::int,
         count(m.id) filter (where m.status = 'sent' and m.sender_id = c.fan_id)::int,
         count(m.id) filter (where m.status = 'sent' and m.sender_id = c.creator_id)::int,
         count(m.id) filter (where m.status = 'held')::int
    from generate_series(current_date - (least(greatest(p_days, 1), 90) - 1), current_date, interval '1 day') d
    left join app.messages m on m.created_at >= d and m.created_at < d + interval '1 day'
    left join app.conversations c on c.id = m.conversation_id
   where app.is_crm_operator()
   group by d
   order by d
$$;

revoke all on function app.is_crm_operator(), app.crm_creator_message_counts(), app.crm_message_daily(int) from public;
grant execute on function app.is_crm_operator(), app.crm_creator_message_counts(), app.crm_message_daily(int) to mk_app;
