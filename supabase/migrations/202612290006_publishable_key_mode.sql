-- ============================================================================
-- Migration 0006: Chế độ chỉ dùng Publishable Key (loại bỏ SUPABASE_SERVICE_ROLE_KEY)
-- Toàn bộ tác vụ nghiệp vụ chạy qua RPC SECURITY DEFINER kết hợp RLS và auth.uid().
-- ============================================================================

-- 1. Kiểm tra username còn trống khi đăng ký
create or replace function public.check_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1
    from public.profiles
    where username = pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')))
  );
$$;

revoke all on function public.check_username_available(text) from public, anon, authenticated;
grant execute on function public.check_username_available(text) to anon, authenticated;

-- 2. Đăng ký thiết bị 1 lần duy nhất cho tài khoản đang đăng nhập (không cho reset suất)
create or replace function public.register_my_device(
  p_cookie_hash text,
  p_visitor_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_already_registered boolean := false;
  v_free_granted boolean := false;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select exists (
    select 1 from public.device_accounts where user_id = v_uid
  ) into v_already_registered;

  if v_already_registered then
    select free_granted into v_free_granted
    from public.usage_counters
    where user_id = v_uid;
    return coalesce(v_free_granted, false);
  end if;

  return public.register_device(v_uid, p_cookie_hash, p_visitor_id);
end;
$$;

revoke all on function public.register_my_device(text, text) from public, anon, authenticated;
grant execute on function public.register_my_device(text, text) to authenticated;

-- 3. Quản lý email khôi phục & mã xác minh 6 số cho chính tài khoản đang đăng nhập
create or replace function public.get_my_recovery_email()
returns table (
  email text,
  verified_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.email, r.verified_at
  from public.recovery_emails r
  where r.user_id = auth.uid();
$$;

revoke all on function public.get_my_recovery_email() from public, anon, authenticated;
grant execute on function public.get_my_recovery_email() to authenticated;

create or replace function public.upsert_my_recovery_email(
  p_email text,
  p_code_sha256 text,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if v_clean_email = '' then
    delete from public.recovery_emails where user_id = v_uid;
    delete from public.auth_codes where user_id = v_uid and purpose = 'verify_email';
    return;
  end if;

  insert into public.recovery_emails (user_id, email, verified_at)
  values (v_uid, v_clean_email, null)
  on conflict (user_id) do update
    set email = excluded.email,
        verified_at = null,
        updated_at = now();

  if nullif(pg_catalog.btrim(coalesce(p_code_sha256, '')), '') is not null then
    insert into public.auth_codes (user_id, purpose, code_hash, expires_at, attempts)
    values (v_uid, 'verify_email', p_code_sha256, p_expires_at, 0)
    on conflict (user_id, purpose) do update
      set code_hash = excluded.code_hash,
          expires_at = excluded.expires_at,
          attempts = 0;
  end if;
end;
$$;

revoke all on function public.upsert_my_recovery_email(text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.upsert_my_recovery_email(text, text, timestamptz) to authenticated;

create or replace function public.issue_my_verify_email_code(
  p_code_sha256 text,
  p_expires_at timestamptz
)
returns table (
  email text,
  username text,
  already_verified boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_verified_at timestamptz;
  v_username text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select r.email, r.verified_at into v_email, v_verified_at
  from public.recovery_emails r
  where r.user_id = v_uid;

  if v_email is null then
    return;
  end if;

  select p.username into v_username
  from public.profiles p
  where p.id = v_uid;

  if v_verified_at is null then
    insert into public.auth_codes (user_id, purpose, code_hash, expires_at, attempts)
    values (v_uid, 'verify_email', p_code_sha256, p_expires_at, 0)
    on conflict (user_id, purpose) do update
      set code_hash = excluded.code_hash,
          expires_at = excluded.expires_at,
          attempts = 0;
  end if;

  return query select v_email, coalesce(v_username, ''), (v_verified_at is not null);
end;
$$;

revoke all on function public.issue_my_verify_email_code(text, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_my_verify_email_code(text, timestamptz) to authenticated;

create or replace function public.verify_my_recovery_email_code(
  p_code text
)
returns table (
  status text,
  attempts_left int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.auth_codes%rowtype;
  v_expected text;
  v_next_attempts int;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select * into v_row
  from public.auth_codes
  where user_id = v_uid and purpose = 'verify_email'
  for update;

  if not found then
    return query select 'missing'::text, 0;
    return;
  end if;

  if v_row.expires_at < now() then
    delete from public.auth_codes where user_id = v_uid and purpose = 'verify_email';
    return query select 'expired'::text, 0;
    return;
  end if;

  if v_row.attempts >= 5 then
    delete from public.auth_codes where user_id = v_uid and purpose = 'verify_email';
    return query select 'too_many'::text, 0;
    return;
  end if;

  v_expected := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_uid::text || ':verify_email:' || pg_catalog.btrim(coalesce(p_code, '')), 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  if v_expected <> v_row.code_hash then
    v_next_attempts := v_row.attempts + 1;
    if v_next_attempts >= 5 then
      delete from public.auth_codes where user_id = v_uid and purpose = 'verify_email';
      return query select 'too_many'::text, 0;
      return;
    end if;

    update public.auth_codes
    set attempts = v_next_attempts
    where user_id = v_uid and purpose = 'verify_email';

    return query select 'invalid'::text, greatest(0, 5 - v_next_attempts);
    return;
  end if;

  update public.recovery_emails
  set verified_at = now(), updated_at = now()
  where user_id = v_uid;

  delete from public.auth_codes where user_id = v_uid and purpose = 'verify_email';

  return query select 'ok'::text, 5;
end;
$$;

revoke all on function public.verify_my_recovery_email_code(text) from public, anon, authenticated;
grant execute on function public.verify_my_recovery_email_code(text) to authenticated;

-- 4. Xoá toàn bộ dữ liệu nghiệp vụ & thông tin cá nhân của tài khoản (giữ nguyên device_accounts & invoice_claims)
create or replace function public.delete_my_account_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  delete from public.reconciliation_items where user_id = v_uid;
  delete from public.reconciliations where user_id = v_uid;
  delete from public.invoices where user_id = v_uid;
  delete from public.recovery_emails where user_id = v_uid;
  delete from public.auth_codes where user_id = v_uid;
  update public.profiles
  set
    owner_names = '{}',
    last_backup_at = null,
    updated_at = now()
  where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account_data() from public, anon, authenticated;
grant execute on function public.delete_my_account_data() to authenticated;

-- 5. Thanh toán payOS cho tài khoản đang đăng nhập (giá khoá cứng trong DB)
create or replace function public.create_or_reuse_my_payment_order(
  p_cycle text,
  p_expires_at timestamptz
)
returns table (
  order_code bigint,
  amount bigint,
  reused boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_amount bigint;
  v_existing_code bigint;
  v_new_code bigint;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_cycle = 'month' then
    v_amount := 79000;
  elsif p_cycle = 'year' then
    v_amount := 790000;
  else
    raise exception 'INVALID_CYCLE';
  end if;

  select po.order_code into v_existing_code
  from public.payment_orders po
  where po.user_id = v_uid
    and po.cycle = p_cycle
    and po.amount = v_amount
    and po.status = 'pending'
    and po.expires_at > now() + interval '60 seconds'
    and po.checkout_url is not null
    and po.qr_code is not null
  order by po.created_at desc
  limit 1;

  if v_existing_code is not null then
    return query select v_existing_code, v_amount, true;
    return;
  end if;

  insert into public.payment_orders (user_id, cycle, amount, status, expires_at)
  values (v_uid, p_cycle, v_amount, 'pending', p_expires_at)
  returning public.payment_orders.order_code into v_new_code;

  return query select v_new_code, v_amount, false;
end;
$$;

revoke all on function public.create_or_reuse_my_payment_order(text, timestamptz) from public, anon, authenticated;
grant execute on function public.create_or_reuse_my_payment_order(text, timestamptz) to authenticated;

create or replace function public.attach_my_payment_order_link(
  p_order_code bigint,
  p_checkout_url text,
  p_qr_code text,
  p_payment_link_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  update public.payment_orders
  set
    checkout_url = p_checkout_url,
    qr_code = p_qr_code,
    payment_link_id = p_payment_link_id
  where order_code = p_order_code
    and user_id = v_uid
    and status = 'pending';
end;
$$;

revoke all on function public.attach_my_payment_order_link(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.attach_my_payment_order_link(bigint, text, text, text) to authenticated;

create or replace function public.cancel_my_payment_order(p_order_code bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  update public.payment_orders
  set status = 'cancelled'
  where order_code = p_order_code
    and user_id = v_uid
    and status = 'pending';
end;
$$;

revoke all on function public.cancel_my_payment_order(bigint) from public, anon, authenticated;
grant execute on function public.cancel_my_payment_order(bigint) to authenticated;

create or replace function public.expire_my_payment_order(p_order_code bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  update public.payment_orders
  set status = 'expired'
  where order_code = p_order_code
    and user_id = v_uid
    and status = 'pending'
    and expires_at <= now();
end;
$$;

revoke all on function public.expire_my_payment_order(bigint) from public, anon, authenticated;
grant execute on function public.expire_my_payment_order(bigint) to authenticated;

-- 6. Webhook payOS an toàn không cần SUPABASE_SERVICE_ROLE_KEY
-- Lưu hash của PAYOS_CHECKSUM_KEY trong bảng private_server_secrets (RLS khoá tuyệt đối)
create table if not exists public.private_server_secrets (
  key text primary key,
  secret_hash text not null,
  updated_at timestamptz not null default now()
);

alter table public.private_server_secrets enable row level security;
revoke all on table public.private_server_secrets from public, anon, authenticated;

create or replace function public.process_payos_webhook(
  p_order_code bigint,
  p_paid_amount bigint,
  p_reference text,
  p_checksum_key text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stored_hash text;
  v_input_hash text;
  v_order public.payment_orders%rowtype;
  v_ref text;
begin
  select secret_hash into v_stored_hash
  from public.private_server_secrets
  where key = 'payos_checksum';

  if v_stored_hash is null then
    raise exception 'WEBHOOK_SECRET_NOT_CONFIGURED';
  end if;

  v_input_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(coalesce(p_checksum_key, ''), 'UTF8'), 'sha256'),
    'hex'
  );

  if v_input_hash <> v_stored_hash then
    raise exception 'UNAUTHORIZED_WEBHOOK';
  end if;

  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
  for update;

  if not found then
    return 'order_not_found';
  end if;

  v_ref := coalesce(nullif(pg_catalog.btrim(coalesce(p_reference, '')), ''), 'order-' || p_order_code::text || '-' || p_paid_amount::text);

  begin
    insert into public.payment_events (reference, order_code, amount)
    values (v_ref, p_order_code, p_paid_amount);
  exception when unique_violation then
    return 'duplicate';
  end;

  if p_paid_amount <> v_order.amount then
    update public.payment_orders
    set status = 'review'
    where order_code = p_order_code;
    return 'review';
  end if;

  perform public.activate_order(p_order_code);
  return 'activated';
end;
$$;

revoke all on function public.process_payos_webhook(bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.process_payos_webhook(bigint, bigint, text, text) to anon, authenticated;

-- 7. Hệ thống Ticket hỗ trợ 100% qua Publishable Key + RLS/RPC an toàn
create or replace function public.create_public_ticket(
  p_lookup_hash text,
  p_category text,
  p_privacy_action text,
  p_subject text,
  p_body text,
  p_due_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket_id uuid;
begin
  insert into public.tickets (
    user_id, lookup_hash, category, privacy_action, subject, status, due_at
  )
  values (
    auth.uid(), p_lookup_hash, p_category, nullif(pg_catalog.btrim(coalesce(p_privacy_action, '')), ''), p_subject, 'new', p_due_at
  )
  returning id into v_ticket_id;

  insert into public.ticket_messages (ticket_id, from_admin, internal, body)
  values (v_ticket_id, false, false, p_body);

  return v_ticket_id;
end;
$$;

revoke all on function public.create_public_ticket(text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.create_public_ticket(text, text, text, text, text, timestamptz) to anon, authenticated;

create or replace function public.lookup_public_ticket(p_lookup_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.tickets%rowtype;
  v_msgs jsonb;
begin
  if nullif(pg_catalog.btrim(coalesce(p_lookup_hash, '')), '') is null then
    return null;
  end if;

  select * into v_ticket
  from public.tickets
  where lookup_hash = p_lookup_hash
  limit 1;

  if not found then
    return null;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', m.id,
        'from_admin', m.from_admin,
        'internal', false,
        'body', m.body,
        'created_at', m.created_at
      )
      order by m.created_at asc
    ),
    '[]'::jsonb
  )
  into v_msgs
  from public.ticket_messages m
  where m.ticket_id = v_ticket.id
    and m.internal = false;

  return pg_catalog.jsonb_build_object(
    'id', v_ticket.id,
    'user_id', v_ticket.user_id,
    'category', v_ticket.category,
    'privacy_action', v_ticket.privacy_action,
    'subject', v_ticket.subject,
    'status', v_ticket.status,
    'acknowledged_at', v_ticket.acknowledged_at,
    'due_at', v_ticket.due_at,
    'created_at', v_ticket.created_at,
    'messages', v_msgs
  );
end;
$$;

revoke all on function public.lookup_public_ticket(text) from public, anon, authenticated;
grant execute on function public.lookup_public_ticket(text) to anon, authenticated;

create or replace function public.reply_public_ticket(
  p_lookup_hash text,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.tickets%rowtype;
begin
  select * into v_ticket
  from public.tickets
  where lookup_hash = p_lookup_hash
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_ticket.status = 'closed' then
    return 'closed';
  end if;

  insert into public.ticket_messages (ticket_id, from_admin, internal, body)
  values (v_ticket.id, false, false, p_body);

  if v_ticket.status = 'answered' then
    update public.tickets set status = 'processing' where id = v_ticket.id;
  end if;

  return 'ok';
end;
$$;

revoke all on function public.reply_public_ticket(text, text) from public, anon, authenticated;
grant execute on function public.reply_public_ticket(text, text) to anon, authenticated;

create or replace function public.create_my_ticket(
  p_category text,
  p_privacy_action text,
  p_subject text,
  p_body text,
  p_due_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ticket_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  insert into public.tickets (
    user_id, category, privacy_action, subject, status, due_at
  )
  values (
    v_uid, p_category, nullif(pg_catalog.btrim(coalesce(p_privacy_action, '')), ''), p_subject, 'new', p_due_at
  )
  returning id into v_ticket_id;

  insert into public.ticket_messages (ticket_id, from_admin, internal, body)
  values (v_ticket_id, false, false, p_body);

  return v_ticket_id;
end;
$$;

revoke all on function public.create_my_ticket(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.create_my_ticket(text, text, text, text, timestamptz) to authenticated;

create or replace function public.reply_my_ticket(
  p_ticket_id uuid,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ticket public.tickets%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select * into v_ticket
  from public.tickets
  where id = p_ticket_id and user_id = v_uid
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_ticket.status = 'closed' then
    return 'closed';
  end if;

  insert into public.ticket_messages (ticket_id, from_admin, internal, body)
  values (v_ticket.id, false, false, p_body);

  if v_ticket.status = 'answered' then
    update public.tickets set status = 'processing' where id = v_ticket.id;
  end if;

  return 'ok';
end;
$$;

revoke all on function public.reply_my_ticket(uuid, text) from public, anon, authenticated;
grant execute on function public.reply_my_ticket(uuid, text) to authenticated;

-- Admin Ticket RPCs (kiểm tra is_admin = true bằng auth.uid() trong DB)
create or replace function public.admin_list_tickets()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select is_admin into v_is_admin from public.profiles where id = v_uid;
  if not coalesce(v_is_admin, false) then
    raise exception 'FORBIDDEN';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', t.id,
        'user_id', t.user_id,
        'username', p.username,
        'category', t.category,
        'privacy_action', t.privacy_action,
        'subject', t.subject,
        'status', t.status,
        'acknowledged_at', t.acknowledged_at,
        'due_at', t.due_at,
        'created_at', t.created_at,
        'messages', coalesce((
          select pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'id', m.id,
              'from_admin', m.from_admin,
              'internal', m.internal,
              'body', m.body,
              'created_at', m.created_at
            )
            order by m.created_at asc
          )
          from public.ticket_messages m
          where m.ticket_id = t.id
        ), '[]'::jsonb)
      )
      order by t.due_at asc nulls last, t.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from (
    select * from public.tickets
    order by due_at asc nulls last, created_at desc
    limit 200
  ) t
  left join public.profiles p on p.id = t.user_id;

  return v_result;
end;
$$;

revoke all on function public.admin_list_tickets() from public, anon, authenticated;
grant execute on function public.admin_list_tickets() to authenticated;

create or replace function public.admin_reply_ticket(
  p_ticket_id uuid,
  p_body text,
  p_internal boolean,
  p_next_status text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_ticket public.tickets%rowtype;
  v_target_status text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select is_admin into v_is_admin from public.profiles where id = v_uid;
  if not coalesce(v_is_admin, false) then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found then
    return false;
  end if;

  insert into public.ticket_messages (ticket_id, from_admin, internal, body)
  values (v_ticket.id, true, coalesce(p_internal, false), p_body);

  v_target_status := coalesce(
    nullif(pg_catalog.btrim(coalesce(p_next_status, '')), ''),
    case when coalesce(p_internal, false) then null else 'answered' end
  );

  if v_target_status is not null then
    update public.tickets
    set
      status = v_target_status,
      acknowledged_at = coalesce(v_ticket.acknowledged_at, now())
    where id = v_ticket.id;
  end if;

  return true;
end;
$$;

revoke all on function public.admin_reply_ticket(uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_reply_ticket(uuid, text, boolean, text) to authenticated;

create or replace function public.admin_update_ticket_status(
  p_ticket_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_ticket public.tickets%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select is_admin into v_is_admin from public.profiles where id = v_uid;
  if not coalesce(v_is_admin, false) then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found then
    return false;
  end if;

  update public.tickets
  set
    status = p_status,
    acknowledged_at = case
      when p_status <> 'new' and v_ticket.acknowledged_at is null then now()
      else v_ticket.acknowledged_at
    end
  where id = v_ticket.id;

  return true;
end;
$$;

revoke all on function public.admin_update_ticket_status(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_update_ticket_status(uuid, text) to authenticated;

create or replace function public.admin_grant_free_slot(p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_target_id uuid;
  v_target_username text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select is_admin into v_is_admin from public.profiles where id = v_uid;
  if not coalesce(v_is_admin, false) then
    raise exception 'FORBIDDEN';
  end if;

  select id, username into v_target_id, v_target_username
  from public.profiles
  where username = pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));

  if v_target_id is null then
    return null;
  end if;

  update public.usage_counters
  set free_granted = true
  where user_id = v_target_id;

  return v_target_username;
end;
$$;

revoke all on function public.admin_grant_free_slot(text) from public, anon, authenticated;
grant execute on function public.admin_grant_free_slot(text) to authenticated;
