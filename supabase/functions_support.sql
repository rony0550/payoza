-- ============================================================================
-- Payoza — RPC functions: support tickets.
-- Run AFTER schema.sql, functions_account.sql and functions_wallet.sql.
-- ============================================================================

create or replace function public.create_support_ticket(
  p_category text,
  p_subject text,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ticket text;
  v_subject text := trim(coalesce(p_subject, ''));
  v_body text := trim(coalesce(p_body, ''));
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;
  if p_category not in ('topup', 'payment', 'refund', 'account_security', 'general') then
    raise exception 'Invalid support category.';
  end if;
  if length(v_subject) < 3 or length(v_subject) > 180 then
    raise exception 'Subject must be between 3 and 180 characters.';
  end if;
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters.';
  end if;

  v_ticket := public.gen_id('tkt');

  insert into public.support_tickets (ticket_id, user_id, category, subject, status)
  values (v_ticket, v_uid, p_category, v_subject, 'open');

  insert into public.support_ticket_messages
    (message_id, ticket_id, sender_uid, sender_role, body)
  values (public.gen_id('msg'), v_ticket, v_uid, 'customer', v_body);

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_uid, 'support.ticket_created', 'Support Ticket Opened',
    'Your support ticket (' || v_ticket || ') has been created and queued for review.', false
  );

  return v_ticket;
end;
$$;

create or replace function public.send_support_message(
  p_ticket_id text,
  p_sender_role text,
  p_body text,
  p_next_status_for_admin text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ticket public.support_tickets;
  v_body text := trim(coalesce(p_body, ''));
  v_message text;
  v_next text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;
  if p_sender_role not in ('customer', 'admin') then
    raise exception 'Invalid sender role.';
  end if;
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'Reply must be between 1 and 2000 characters.';
  end if;

  select * into v_ticket from public.support_tickets where ticket_id = p_ticket_id for update;
  if not found then
    raise exception 'Support ticket not found.';
  end if;

  if p_sender_role = 'admin' then
    if not public.is_admin() then
      raise exception 'Forbidden: Administrator access required';
    end if;
  elsif v_ticket.user_id <> v_uid then
    raise exception 'Forbidden: You can only reply to your own tickets.';
  end if;

  v_message := public.gen_id('msg');
  insert into public.support_ticket_messages
    (message_id, ticket_id, sender_uid, sender_role, body)
  values (v_message, p_ticket_id, v_uid, p_sender_role, v_body);

  if p_sender_role = 'admin' then
    v_next := coalesce(p_next_status_for_admin, 'waiting_for_user');
    update public.support_tickets
      set status = v_next, assigned_admin_uid = v_uid, updated_at = now()
      where ticket_id = p_ticket_id;

    insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
    values (
      public.gen_id('audit'), v_uid, 'admin', 'support.reply_sent', 'supportTicket', p_ticket_id,
      'Support admin replied to ticket ' || p_ticket_id || ' (' || v_next || ').'
    );

    insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
    values (
      public.gen_id('notif'), v_ticket.user_id, 'support.replied', 'Support Reply Received',
      'Payoza Support replied to your ticket "' || left(v_ticket.subject, 60) || '".', false
    );
  else
    update public.support_tickets set updated_at = now() where ticket_id = p_ticket_id;
  end if;

  return v_message;
end;
$$;

create or replace function public.close_support_ticket_customer(p_ticket_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  update public.support_tickets
    set status = 'closed', updated_at = now()
    where ticket_id = p_ticket_id and user_id = auth.uid();
end;
$$;

create or replace function public.update_support_ticket_admin(
  p_ticket_id text,
  p_status text,
  p_assign_to_self boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.support_tickets;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if p_status not in ('open', 'in_progress', 'waiting_for_user', 'resolved', 'closed') then
    raise exception 'Invalid support status.';
  end if;

  select * into v_ticket from public.support_tickets where ticket_id = p_ticket_id for update;
  if not found then
    raise exception 'Support ticket not found.';
  end if;

  update public.support_tickets
    set status = p_status,
        assigned_admin_uid = case when p_assign_to_self then auth.uid() else assigned_admin_uid end,
        updated_at = now()
    where ticket_id = p_ticket_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'support.status_updated', 'supportTicket', p_ticket_id,
    'Updated support ticket ' || p_ticket_id || ' status to ' || p_status || '.'
  );

  if p_status in ('resolved', 'closed') then
    insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
    values (
      public.gen_id('notif'), v_ticket.user_id, 'support.' || p_status,
      case when p_status = 'resolved' then 'Support Ticket Resolved' else 'Support Ticket Closed' end,
      'Your support ticket (' || p_ticket_id || ') was marked as ' || p_status || '.', false
    );
  end if;
end;
$$;
