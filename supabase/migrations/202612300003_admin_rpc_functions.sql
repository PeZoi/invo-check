-- ============================================================================
-- Migration 202612300003: Hệ thống RPC Quản trị (/admin) + Nhật ký audit_log
-- NGUYÊN TẮC CỐT LÕI:
-- 1. Mọi hàm đều kiểm tra bảng public.admins qua _require_admin_uid().
-- 2. KHÔNG BAO GIỜ đọc nội dung invoices hay reconciliation_items — chỉ đếm số lượng.
-- 3. Mọi thao tác thay đổi bắt buộc ghi dòng vào public.audit_log.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Hàm nội bộ xác thực admin và ghi nhật ký
-- ----------------------------------------------------------------------------
create or replace function public._require_admin_uid()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if not exists (select 1 from public.admins where user_id = v_uid) then
    raise exception 'FORBIDDEN';
  end if;

  return v_uid;
end;
$$;

revoke all on function public._require_admin_uid() from public, anon, authenticated;

create or replace function public._write_audit_log(
  p_admin_id uuid,
  p_action text,
  p_target text,
  p_before jsonb,
  p_after jsonb,
  p_reason text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_reason text := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
begin
  insert into public.audit_log (admin_id, action, target, before, after, reason)
  values (p_admin_id, p_action, p_target, p_before, p_after, v_reason)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public._write_audit_log(uuid, text, text, jsonb, jsonb, text) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. TỔNG QUAN (/admin) — Mọi số tổng hợp ở máy chủ theo giờ Việt Nam
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_vn_now timestamp := timezone('Asia/Ho_Chi_Minh', now());
  v_vn_month_start timestamptz := timezone('Asia/Ho_Chi_Minh', date_trunc('month', v_vn_now));
  v_vn_today date := v_vn_now::date;
  v_vn_7d_ago timestamptz := timezone('Asia/Ho_Chi_Minh', (v_vn_today - 6)::timestamp);
  v_free_inv_limit int;
  v_free_rec_limit int;

  v_monthly_revenue bigint := 0;
  v_active_pro int := 0;
  v_total_users int := 0;
  v_new_users_7d int := 0;
  v_tickets_due_soon int := 0;
  v_conversion_rate numeric := 0;

  v_review_orders int := 0;
  v_overdue_tickets int := 0;
  v_pro_expiring_7d int := 0;
  v_webhook_errors_7d int := 0;

  v_revenue_30d jsonb;
  v_funnel jsonb;
  v_f_registered int := 0;
  v_f_first_invoice int := 0;
  v_f_first_reconcile int := 0;
  v_f_hit_limit int := 0;
  v_f_paid int := 0;
begin
  perform v_admin_id;

  select invoice_limit, reconcile_limit
    into v_free_inv_limit, v_free_rec_limit
  from public.plans
  where code = 'free';

  -- Doanh thu tháng hiện tại (giờ VN): tổng thực thu trừ hoàn tiền của đơn đã thanh toán
  select coalesce(sum(greatest(0, po.amount - coalesce(po.refunded_amount, 0))), 0)::bigint
    into v_monthly_revenue
  from public.payment_orders po
  where po.status = 'paid'
    and coalesce(po.paid_at, po.created_at) >= v_vn_month_start;

  -- Số người đang ở gói Pro
  select pg_catalog.count(distinct s.user_id)::int
    into v_active_pro
  from public.subscriptions s
  where now() >= s.starts_at and now() < s.ends_at;

  -- Tổng số người dùng & người mới 7 ngày (giờ VN)
  select
    pg_catalog.count(*)::int,
    pg_catalog.count(*) filter (where p.created_at >= v_vn_7d_ago)::int
  into v_total_users, v_new_users_7d
  from public.profiles p;

  -- Ticket sắp quá hạn (<= 24h hoặc đã quá hạn, chưa đóng)
  select
    pg_catalog.count(*) filter (where t.due_at <= now() + interval '24 hours')::int,
    pg_catalog.count(*) filter (where t.due_at < now())::int
  into v_tickets_due_soon, v_overdue_tickets
  from public.tickets t
  where t.status <> 'closed'
    and t.due_at is not null;

  -- Đơn review
  select pg_catalog.count(*)::int
    into v_review_orders
  from public.payment_orders po
  where po.status = 'review';

  -- Pro hết hạn trong 7 ngày tới (dựa trên hạn cuối xa nhất của mỗi user)
  select pg_catalog.count(*)::int
    into v_pro_expiring_7d
  from (
    select s.user_id, max(s.ends_at) as max_end
    from public.subscriptions s
    group by s.user_id
  ) sub
  where sub.max_end > now()
    and sub.max_end <= now() + interval '7 days';

  -- Webhook lỗi 7 ngày gần nhất
  select pg_catalog.count(*)::int
    into v_webhook_errors_7d
  from public.security_events se
  where se.event_type = 'webhook_error'
    and se.created_at >= now() - interval '7 days';

  -- Biểu đồ doanh thu 30 ngày gần nhất (theo ngày giờ Việt Nam)
  with days as (
    select generate_series(v_vn_today - 29, v_vn_today, interval '1 day')::date as d
  ),
  daily_rev as (
    select
      timezone('Asia/Ho_Chi_Minh', coalesce(po.paid_at, po.created_at))::date as d,
      coalesce(sum(greatest(0, po.amount - coalesce(po.refunded_amount, 0))), 0)::bigint as rev,
      pg_catalog.count(*)::int as orders_count
    from public.payment_orders po
    where po.status = 'paid'
      and coalesce(po.paid_at, po.created_at) >= timezone('Asia/Ho_Chi_Minh', (v_vn_today - 29)::timestamp)
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'date', to_char(days.d, 'YYYY-MM-DD'),
        'label', to_char(days.d, 'DD/MM'),
        'revenue', coalesce(dr.rev, 0),
        'orders', coalesce(dr.orders_count, 0)
      )
      order by days.d asc
    ),
    '[]'::jsonb
  )
  into v_revenue_30d
  from days
  left join daily_rev dr on dr.d = days.d;

  -- Phễu 5 bước: đăng ký -> tải HĐ đầu -> đối chiếu đầu -> hết lượt -> trả tiền
  v_f_registered := v_total_users;

  select
    pg_catalog.count(*) filter (where uc.invoices_used > 0)::int,
    pg_catalog.count(*) filter (where uc.reconciliations_used > 0)::int,
    pg_catalog.count(*) filter (
      where (v_free_inv_limit is not null and uc.invoices_used >= v_free_inv_limit + uc.bonus_invoices)
         or (v_free_rec_limit is not null and uc.reconciliations_used >= v_free_rec_limit + uc.bonus_reconciliations)
    )::int
  into v_f_first_invoice, v_f_first_reconcile, v_f_hit_limit
  from public.usage_counters uc;

  select pg_catalog.count(distinct po.user_id)::int
    into v_f_paid
  from public.payment_orders po
  where po.status = 'paid'
    and po.user_id is not null;

  if v_total_users > 0 then
    v_conversion_rate := round((v_f_paid::numeric / v_total_users::numeric) * 100.0, 2);
  end if;

  v_funnel := pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object('key', 'registered', 'label', 'Đăng ký tài khoản', 'count', v_f_registered),
    pg_catalog.jsonb_build_object('key', 'first_invoice', 'label', 'Tải hoá đơn đầu', 'count', v_f_first_invoice),
    pg_catalog.jsonb_build_object('key', 'first_reconcile', 'label', 'Đối chiếu lần đầu', 'count', v_f_first_reconcile),
    pg_catalog.jsonb_build_object('key', 'hit_limit', 'label', 'Chạm hạn mức Free', 'count', v_f_hit_limit),
    pg_catalog.jsonb_build_object('key', 'paid', 'label', 'Thanh toán lên Pro', 'count', v_f_paid)
  );

  return pg_catalog.jsonb_build_object(
    'kpis', pg_catalog.jsonb_build_object(
      'monthly_revenue', v_monthly_revenue,
      'active_pro_count', v_active_pro,
      'total_users', v_total_users,
      'new_users_7d', v_new_users_7d,
      'tickets_due_soon', v_tickets_due_soon,
      'conversion_rate', v_conversion_rate
    ),
    'revenue_30d', v_revenue_30d,
    'funnel', v_funnel,
    'action_required', pg_catalog.jsonb_build_object(
      'review_orders', v_review_orders,
      'overdue_tickets', v_overdue_tickets,
      'pro_expiring_7d', v_pro_expiring_7d,
      'webhook_errors_7d', v_webhook_errors_7d
    ),
    'generated_at', now()
  );
end;
$$;

revoke all on function public.admin_get_overview() from public, anon, authenticated;
grant execute on function public.admin_get_overview() to authenticated;

-- ----------------------------------------------------------------------------
-- 2. NGƯỜI DÙNG (/admin/users) — Chỉ xem metadata & số lượng, KHÔNG xem nội dung
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_search text default null,
  p_plan text default 'all',
  p_filter text default 'all',
  p_page int default 1,
  p_page_size int default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_search text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, ''))), '');
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(5, least(100, coalesce(p_page_size, 20)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
  v_free_inv_limit int;
  v_free_rec_limit int;
begin
  perform v_admin_id;

  select invoice_limit, reconcile_limit
    into v_free_inv_limit, v_free_rec_limit
  from public.plans where code = 'free';

  with user_base as (
    select
      p.id as user_id,
      p.username,
      p.created_at,
      coalesce(p.last_active_at, p.updated_at, p.created_at) as last_active_at,
      p.locked_at,
      p.lock_reason,
      exists (select 1 from public.admins a where a.user_id = p.id) as is_admin,
      coalesce(uc.invoices_used, 0) as invoices_used,
      coalesce(uc.reconciliations_used, 0) as reconciliations_used,
      coalesce(uc.bonus_invoices, 0) as bonus_invoices,
      coalesce(uc.bonus_reconciliations, 0) as bonus_reconciliations,
      coalesce(uc.free_granted, false) as free_granted,
      sub.pro_ends_at,
      (sub.pro_ends_at is not null and sub.pro_ends_at > now()) as is_pro,
      (select pg_catalog.count(*)::int from public.invoices inv where inv.user_id = p.id) as stored_invoices_count,
      (select pg_catalog.count(*)::int from public.reconciliations rec where rec.user_id = p.id) as stored_reconciliations_count,
      (select pg_catalog.count(distinct da.device_id)::int from public.device_accounts da where da.user_id = p.id) as device_count,
      (select pg_catalog.count(*)::int from public.payment_orders po where po.user_id = p.id and po.status = 'paid') as paid_orders_count
    from public.profiles p
    left join public.usage_counters uc on uc.user_id = p.id
    left join lateral (
      select max(s.ends_at) as pro_ends_at
      from public.subscriptions s
      where s.user_id = p.id
    ) sub on true
  ),
  filtered as (
    select *
    from user_base ub
    where (v_search is null or ub.username like '%' || v_search || '%' or ub.user_id::text = v_search)
      and (
        p_plan = 'all'
        or (p_plan = 'pro' and ub.is_pro)
        or (p_plan = 'free' and not ub.is_pro)
      )
      and (
        p_filter = 'all'
        or (p_filter = 'locked' and ub.locked_at is not null)
        or (p_filter = 'no_free_slot' and not ub.free_granted and not ub.is_pro)
        or (p_filter = 'new_7d' and ub.created_at >= now() - interval '7 days')
        or (p_filter = 'pro_expiring_7d' and ub.is_pro and ub.pro_ends_at <= now() + interval '7 days')
        or (
          p_filter = 'hit_limit'
          and not ub.is_pro
          and (
            (v_free_inv_limit is not null and ub.invoices_used >= v_free_inv_limit + ub.bonus_invoices)
            or (v_free_rec_limit is not null and ub.reconciliations_used >= v_free_rec_limit + ub.bonus_reconciliations)
          )
        )
      )
  )
  select
    (select pg_catalog.count(*)::int from filtered),
    coalesce(
      (
        select pg_catalog.jsonb_agg(row_json)
        from (
          select pg_catalog.jsonb_build_object(
            'user_id', f.user_id,
            'username', f.username,
            'is_admin', f.is_admin,
            'plan', case when f.is_pro then 'pro' else 'free' end,
            'pro_ends_at', f.pro_ends_at,
            'invoices_used', f.invoices_used,
            'bonus_invoices', f.bonus_invoices,
            'invoice_limit', case when f.is_pro or v_free_inv_limit is null then null else v_free_inv_limit + f.bonus_invoices end,
            'reconciliations_used', f.reconciliations_used,
            'bonus_reconciliations', f.bonus_reconciliations,
            'reconcile_limit', case when f.is_pro or v_free_rec_limit is null then null else v_free_rec_limit + f.bonus_reconciliations end,
            'free_granted', f.free_granted,
            'locked_at', f.locked_at,
            'lock_reason', f.lock_reason,
            'created_at', f.created_at,
            'last_active_at', f.last_active_at,
            'stored_invoices_count', f.stored_invoices_count,
            'stored_reconciliations_count', f.stored_reconciliations_count,
            'device_count', f.device_count,
            'paid_orders_count', f.paid_orders_count
          ) as row_json
          from filtered f
          order by f.created_at desc
          limit v_size offset v_offset
        ) page_rows
      ),
      '[]'::jsonb
    )
  into v_total, v_rows;

  return pg_catalog.jsonb_build_object(
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_list_users(text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_users(text, text, text, int, int) to authenticated;

create or replace function public.admin_grant_bonus(
  p_user_id uuid,
  p_add_invoices int,
  p_add_reconciliations int,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_before jsonb;
  v_after jsonb;
  v_uc public.usage_counters%rowtype;
  v_username text;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    raise exception 'USER_NOT_FOUND';
  end if;

  select * into v_uc from public.usage_counters where user_id = p_user_id for update;
  if not found then
    raise exception 'USAGE_COUNTER_MISSING';
  end if;

  v_before := pg_catalog.jsonb_build_object(
    'bonus_invoices', v_uc.bonus_invoices,
    'bonus_reconciliations', v_uc.bonus_reconciliations
  );

  update public.usage_counters
  set
    bonus_invoices = greatest(0, bonus_invoices + coalesce(p_add_invoices, 0)),
    bonus_reconciliations = greatest(0, bonus_reconciliations + coalesce(p_add_reconciliations, 0))
  where user_id = p_user_id
  returning * into v_uc;

  v_after := pg_catalog.jsonb_build_object(
    'bonus_invoices', v_uc.bonus_invoices,
    'bonus_reconciliations', v_uc.bonus_reconciliations
  );

  perform public._write_audit_log(
    v_admin_id, 'user.grant_bonus', v_username || ' (' || p_user_id::text || ')',
    v_before, v_after, p_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_grant_bonus(uuid, int, int, text) from public, anon, authenticated;
grant execute on function public.admin_grant_bonus(uuid, int, int, text) to authenticated;

create or replace function public.admin_grant_pro(
  p_user_id uuid,
  p_days int,
  p_reason text
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_username text;
  v_current_end timestamptz;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_pro_features jsonb;
begin
  if p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'INVALID_DAYS';
  end if;
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    raise exception 'USER_NOT_FOUND';
  end if;

  perform 1 from public.usage_counters where user_id = p_user_id for update;

  select max(ends_at) into v_current_end
  from public.subscriptions
  where user_id = p_user_id;

  select features into v_pro_features from public.plans where code = 'pro';

  v_starts_at := greatest(now(), coalesce(v_current_end, now()));
  v_ends_at := v_starts_at + pg_catalog.make_interval(days => p_days);

  insert into public.subscriptions (user_id, order_code, starts_at, ends_at, features_snapshot)
  values (p_user_id, null, v_starts_at, v_ends_at, v_pro_features);

  perform public._write_audit_log(
    v_admin_id, 'user.grant_pro', v_username || ' (' || p_user_id::text || ')',
    pg_catalog.jsonb_build_object('pro_ends_at', v_current_end),
    pg_catalog.jsonb_build_object('pro_ends_at', v_ends_at, 'added_days', p_days),
    p_reason
  );

  return v_ends_at;
end;
$$;

revoke all on function public.admin_grant_pro(uuid, int, text) from public, anon, authenticated;
grant execute on function public.admin_grant_pro(uuid, int, text) to authenticated;

create or replace function public.admin_set_free_slot(
  p_user_id uuid,
  p_granted boolean,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_username text;
  v_old boolean;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    raise exception 'USER_NOT_FOUND';
  end if;

  select free_granted into v_old
  from public.usage_counters
  where user_id = p_user_id
  for update;

  update public.usage_counters
  set free_granted = p_granted
  where user_id = p_user_id;

  perform public._write_audit_log(
    v_admin_id, 'user.set_free_slot', v_username || ' (' || p_user_id::text || ')',
    pg_catalog.jsonb_build_object('free_granted', v_old),
    pg_catalog.jsonb_build_object('free_granted', p_granted),
    p_reason
  );

  return p_granted;
end;
$$;

revoke all on function public.admin_set_free_slot(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_set_free_slot(uuid, boolean, text) to authenticated;

create or replace function public.admin_toggle_user_lock(
  p_user_id uuid,
  p_locked boolean,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_profile public.profiles%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  if p_user_id = v_admin_id and p_locked then
    raise exception 'CANNOT_LOCK_SELF';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  update public.profiles
  set
    locked_at = case when p_locked then now() else null end,
    lock_reason = case when p_locked then pg_catalog.btrim(p_reason) else null end
  where id = p_user_id;

  perform public._write_audit_log(
    v_admin_id,
    case when p_locked then 'user.lock' else 'user.unlock' end,
    v_profile.username || ' (' || p_user_id::text || ')',
    pg_catalog.jsonb_build_object('locked_at', v_profile.locked_at, 'lock_reason', v_profile.lock_reason),
    pg_catalog.jsonb_build_object('locked', p_locked, 'lock_reason', case when p_locked then p_reason else null end),
    p_reason
  );

  return p_locked;
end;
$$;

revoke all on function public.admin_toggle_user_lock(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_toggle_user_lock(uuid, boolean, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. ĐƠN HÀNG (/admin/orders)
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_orders(
  p_search text default null,
  p_status text default 'all',
  p_cycle text default 'all',
  p_page int default 1,
  p_page_size int default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_search text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, ''))), '');
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(5, least(100, coalesce(p_page_size, 20)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
begin
  perform v_admin_id;

  with order_base as (
    select
      po.order_code,
      po.user_id,
      p.username,
      po.cycle,
      coalesce(po.list_amount, po.amount + coalesce(po.discount_amount, 0)) as list_amount,
      coalesce(po.discount_amount, 0) as discount_amount,
      po.amount,
      coalesce(po.refunded_amount, 0) as refunded_amount,
      po.refunded_at,
      po.status,
      po.promotion_id,
      pr.code as promo_code,
      pr.name as promo_name,
      po.admin_note,
      po.expires_at,
      po.paid_at,
      po.created_at,
      coalesce((
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'reference', pe.reference,
            'amount', pe.amount,
            'received_at', pe.received_at
          )
          order by pe.received_at desc
        )
        from public.payment_events pe
        where pe.order_code = po.order_code
      ), '[]'::jsonb) as events
    from public.payment_orders po
    left join public.profiles p on p.id = po.user_id
    left join public.promotions pr on pr.id = po.promotion_id
  ),
  filtered as (
    select *
    from order_base ob
    where (
        v_search is null
        or ob.order_code::text like '%' || v_search || '%'
        or ('ic' || ob.order_code::text) like '%' || v_search || '%'
        or coalesce(ob.username, '') like '%' || v_search || '%'
        or coalesce(pg_catalog.lower(ob.promo_code), '') like '%' || v_search || '%'
      )
      and (p_status = 'all' or ob.status = p_status)
      and (p_cycle = 'all' or ob.cycle = p_cycle)
  )
  select
    (select pg_catalog.count(*)::int from filtered),
    coalesce(
      (
        select pg_catalog.jsonb_agg(row_json)
        from (
          select pg_catalog.jsonb_build_object(
            'order_code', f.order_code,
            'user_id', f.user_id,
            'username', f.username,
            'cycle', f.cycle,
            'list_amount', f.list_amount,
            'discount_amount', f.discount_amount,
            'amount', f.amount,
            'refunded_amount', f.refunded_amount,
            'refunded_at', f.refunded_at,
            'status', f.status,
            'promotion_id', f.promotion_id,
            'promo_code', f.promo_code,
            'promo_name', f.promo_name,
            'admin_note', f.admin_note,
            'expires_at', f.expires_at,
            'paid_at', f.paid_at,
            'created_at', f.created_at,
            'events', f.events
          ) as row_json
          from filtered f
          order by
            case when f.status = 'review' then 0 else 1 end asc,
            f.created_at desc
          limit v_size offset v_offset
        ) page_rows
      ),
      '[]'::jsonb
    )
  into v_total, v_rows;

  return pg_catalog.jsonb_build_object(
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_list_orders(text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_orders(text, text, text, int, int) to authenticated;

create or replace function public.admin_resolve_order(
  p_order_code bigint,
  p_action text,
  p_refund_amount bigint default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_order public.payment_orders%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_ends_at timestamptz;
  v_refund bigint;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  if p_action not in ('activate', 'cancel', 'mark_refund') then
    raise exception 'INVALID_ORDER_ACTION';
  end if;

  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  v_before := pg_catalog.jsonb_build_object(
    'status', v_order.status,
    'amount', v_order.amount,
    'refunded_amount', v_order.refunded_amount,
    'admin_note', v_order.admin_note
  );

  if p_action = 'activate' then
    v_ends_at := public.activate_order(p_order_code);
    update public.payment_orders
    set admin_note = p_reason
    where order_code = p_order_code;

    v_after := pg_catalog.jsonb_build_object(
      'status', 'paid',
      'pro_ends_at', v_ends_at,
      'admin_note', p_reason
    );
  elsif p_action = 'cancel' then
    if v_order.status = 'paid' then
      raise exception 'CANNOT_CANCEL_PAID_ORDER';
    end if;

    update public.payment_orders
    set
      status = 'cancelled',
      promotion_reserved = false,
      admin_note = p_reason
    where order_code = p_order_code;

    if v_order.promotion_id is not null and v_order.promotion_reserved then
      update public.promotions
      set used = greatest(0, used - 1)
      where id = v_order.promotion_id;
    end if;

    v_after := pg_catalog.jsonb_build_object(
      'status', 'cancelled',
      'admin_note', p_reason
    );
  elsif p_action = 'mark_refund' then
    if v_order.status <> 'paid' then
      raise exception 'ONLY_PAID_ORDER_CAN_BE_REFUNDED';
    end if;

    v_refund := coalesce(p_refund_amount, v_order.amount);
    if v_refund < 0 or v_refund > v_order.amount then
      raise exception 'INVALID_REFUND_AMOUNT';
    end if;

    update public.payment_orders
    set
      refunded_amount = v_refund,
      refunded_at = now(),
      admin_note = p_reason
    where order_code = p_order_code;

    v_after := pg_catalog.jsonb_build_object(
      'status', v_order.status,
      'refunded_amount', v_refund,
      'admin_note', p_reason
    );
  end if;

  perform public._write_audit_log(
    v_admin_id, 'order.' || p_action, 'IC' || p_order_code::text,
    v_before, v_after, p_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_resolve_order(bigint, text, bigint, text) from public, anon, authenticated;
grant execute on function public.admin_resolve_order(bigint, text, bigint, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. TICKET (/admin/tickets) — Chuyển kiểm tra sang bảng admins + ghi audit_log
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_tickets()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_result jsonb;
begin
  perform v_admin_id;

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
    limit 500
  ) t
  left join public.profiles p on p.id = t.user_id;

  return v_result;
end;
$$;

revoke all on function public.admin_list_tickets() from public, anon, authenticated;
grant execute on function public.admin_list_tickets() to authenticated;

create or replace function public.admin_list_tickets_paginated(
  p_search text default null,
  p_category text default 'all',
  p_status text default 'all',
  p_sla text default 'all',
  p_page int default 1,
  p_page_size int default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_search text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, ''))), '');
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(5, least(100, coalesce(p_page_size, 20)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
begin
  perform v_admin_id;

  with ticket_base as (
    select
      t.*,
      p.username
    from public.tickets t
    left join public.profiles p on p.id = t.user_id
  ),
  filtered as (
    select *
    from ticket_base tb
    where (
        v_search is null
        or pg_catalog.lower(tb.subject) like '%' || v_search || '%'
        or coalesce(tb.username, '') like '%' || v_search || '%'
        or tb.id::text like '%' || v_search || '%'
      )
      and (p_category = 'all' or tb.category = p_category)
      and (p_status = 'all' or tb.status = p_status)
      and (
        p_sla = 'all'
        or (p_sla = 'overdue' and tb.status <> 'closed' and tb.due_at is not null and tb.due_at < now())
        or (p_sla = 'soon' and tb.status <> 'closed' and tb.due_at is not null and tb.due_at >= now() and tb.due_at <= now() + interval '24 hours')
        or (p_sla = 'due_or_overdue' and tb.status <> 'closed' and tb.due_at is not null and tb.due_at <= now() + interval '24 hours')
      )
  )
  select
    (select pg_catalog.count(*)::int from filtered),
    coalesce(
      (
        select pg_catalog.jsonb_agg(row_json)
        from (
          select pg_catalog.jsonb_build_object(
            'id', f.id,
            'user_id', f.user_id,
            'username', f.username,
            'category', f.category,
            'privacy_action', f.privacy_action,
            'subject', f.subject,
            'status', f.status,
            'acknowledged_at', f.acknowledged_at,
            'due_at', f.due_at,
            'created_at', f.created_at,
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
              where m.ticket_id = f.id
            ), '[]'::jsonb)
          ) as row_json
          from filtered f
          order by
            case when f.status = 'closed' then 1 else 0 end asc,
            f.due_at asc nulls last,
            f.created_at desc
          limit v_size offset v_offset
        ) page_rows
      ),
      '[]'::jsonb
    )
  into v_total, v_rows;

  return pg_catalog.jsonb_build_object(
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_list_tickets_paginated(text, text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_tickets_paginated(text, text, text, text, int, int) to authenticated;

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
  v_admin_id uuid := public._require_admin_uid();
  v_ticket public.tickets%rowtype;
  v_target_status text;
begin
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

  perform public._write_audit_log(
    v_admin_id,
    case when coalesce(p_internal, false) then 'ticket.internal_note' else 'ticket.reply' end,
    v_ticket.id::text,
    pg_catalog.jsonb_build_object('status', v_ticket.status),
    pg_catalog.jsonb_build_object('status', coalesce(v_target_status, v_ticket.status), 'internal', coalesce(p_internal, false)),
    left(p_body, 180)
  );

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
  v_admin_id uuid := public._require_admin_uid();
  v_ticket public.tickets%rowtype;
begin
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

  perform public._write_audit_log(
    v_admin_id,
    'ticket.update_status',
    v_ticket.id::text,
    pg_catalog.jsonb_build_object('status', v_ticket.status),
    pg_catalog.jsonb_build_object('status', p_status),
    'Đổi trạng thái ticket'
  );

  return true;
end;
$$;

revoke all on function public.admin_update_ticket_status(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_update_ticket_status(uuid, text) to authenticated;

-- Cập nhật hàm mở suất Free theo username để dùng admins + audit_log
create or replace function public.admin_grant_free_slot(p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_target_id uuid;
  v_target_username text;
  v_old boolean;
begin
  select id, username into v_target_id, v_target_username
  from public.profiles
  where username = pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));

  if v_target_id is null then
    return null;
  end if;

  select free_granted into v_old from public.usage_counters where user_id = v_target_id for update;

  update public.usage_counters
  set free_granted = true
  where user_id = v_target_id;

  perform public._write_audit_log(
    v_admin_id,
    'user.set_free_slot',
    v_target_username || ' (' || v_target_id::text || ')',
    pg_catalog.jsonb_build_object('free_granted', v_old),
    pg_catalog.jsonb_build_object('free_granted', true),
    'Mở suất miễn phí nhanh từ trang quản trị'
  );

  return v_target_username;
end;
$$;

revoke all on function public.admin_grant_free_slot(text) from public, anon, authenticated;
grant execute on function public.admin_grant_free_slot(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. GÓI & GIÁ (/admin/plans)
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_plans_and_prices()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_plans jsonb;
  v_prices jsonb;
begin
  perform v_admin_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'code', p.code,
        'name', p.name,
        'invoice_limit', p.invoice_limit,
        'reconcile_limit', p.reconcile_limit,
        'history_months', p.history_months,
        'features', p.features,
        'updated_at', p.updated_at
      )
      order by case when p.code = 'free' then 0 else 1 end asc
    ),
    '[]'::jsonb
  )
  into v_plans
  from public.plans p;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', pr.id,
        'plan_code', pr.plan_code,
        'cycle', pr.cycle,
        'amount', pr.amount,
        'active_from', pr.active_from,
        'created_at', pr.created_at,
        'state', case
          when pr.active_from > now() then 'scheduled'
          when pr.id = (
            select pr2.id
            from public.prices pr2
            where pr2.plan_code = pr.plan_code
              and pr2.cycle = pr.cycle
              and pr2.active_from <= now()
            order by pr2.active_from desc, pr2.created_at desc
            limit 1
          ) then 'active'
          else 'past'
        end
      )
      order by pr.cycle asc, pr.active_from desc, pr.created_at desc
    ),
    '[]'::jsonb
  )
  into v_prices
  from public.prices pr;

  return pg_catalog.jsonb_build_object(
    'plans', v_plans,
    'prices', v_prices
  );
end;
$$;

revoke all on function public.admin_get_plans_and_prices() from public, anon, authenticated;
grant execute on function public.admin_get_plans_and_prices() to authenticated;

create or replace function public.admin_preview_limit_impact(
  p_plan_code text,
  p_invoice_limit int,
  p_reconcile_limit int
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_affected_invoices int := 0;
  v_affected_reconciles int := 0;
  v_affected_total int := 0;
begin
  perform v_admin_id;

  if p_plan_code = 'free' then
    select
      pg_catalog.count(*) filter (
        where p_invoice_limit is not null
          and uc.invoices_used >= p_invoice_limit + uc.bonus_invoices
      )::int,
      pg_catalog.count(*) filter (
        where p_reconcile_limit is not null
          and uc.reconciliations_used >= p_reconcile_limit + uc.bonus_reconciliations
      )::int,
      pg_catalog.count(*) filter (
        where (p_invoice_limit is not null and uc.invoices_used >= p_invoice_limit + uc.bonus_invoices)
           or (p_reconcile_limit is not null and uc.reconciliations_used >= p_reconcile_limit + uc.bonus_reconciliations)
      )::int
    into v_affected_invoices, v_affected_reconciles, v_affected_total
    from public.usage_counters uc
    where not exists (
      select 1 from public.subscriptions s
      where s.user_id = uc.user_id and now() >= s.starts_at and now() < s.ends_at
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'affected_invoices', v_affected_invoices,
    'affected_reconciles', v_affected_reconciles,
    'affected_total', v_affected_total
  );
end;
$$;

revoke all on function public.admin_preview_limit_impact(text, int, int) from public, anon, authenticated;
grant execute on function public.admin_preview_limit_impact(text, int, int) to authenticated;

create or replace function public.admin_update_plan(
  p_code text,
  p_name text,
  p_invoice_limit int,
  p_reconcile_limit int,
  p_history_months int,
  p_features jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_old public.plans%rowtype;
  v_new public.plans%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_old from public.plans where code = p_code for update;
  if not found then
    raise exception 'PLAN_NOT_FOUND';
  end if;

  update public.plans
  set
    name = coalesce(nullif(pg_catalog.btrim(p_name), ''), v_old.name),
    invoice_limit = p_invoice_limit,
    reconcile_limit = p_reconcile_limit,
    history_months = p_history_months,
    features = coalesce(p_features, v_old.features),
    updated_at = now()
  where code = p_code
  returning * into v_new;

  perform public._write_audit_log(
    v_admin_id,
    'plan.update',
    p_code,
    to_jsonb(v_old),
    to_jsonb(v_new),
    p_reason
  );

  return to_jsonb(v_new);
end;
$$;

revoke all on function public.admin_update_plan(text, text, int, int, int, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_update_plan(text, text, int, int, int, jsonb, text) to authenticated;

create or replace function public.admin_schedule_price(
  p_plan_code text,
  p_cycle text,
  p_amount bigint,
  p_active_from timestamptz,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_current_amount bigint;
  v_effective_from timestamptz := coalesce(p_active_from, now());
  v_created public.prices%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;
  if p_cycle not in ('month', 'year') then
    raise exception 'INVALID_CYCLE';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  select pr.amount into v_current_amount
  from public.prices pr
  where pr.plan_code = p_plan_code and pr.cycle = p_cycle and pr.active_from <= now()
  order by pr.active_from desc, pr.created_at desc
  limit 1;

  insert into public.prices (plan_code, cycle, amount, active_from)
  values (p_plan_code, p_cycle, p_amount, v_effective_from)
  returning * into v_created;

  perform public._write_audit_log(
    v_admin_id,
    'price.create',
    p_plan_code || ':' || p_cycle,
    pg_catalog.jsonb_build_object('current_amount', v_current_amount),
    to_jsonb(v_created),
    p_reason
  );

  return to_jsonb(v_created);
end;
$$;

revoke all on function public.admin_schedule_price(text, text, bigint, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_schedule_price(text, text, bigint, timestamptz, text) to authenticated;

create or replace function public.admin_cancel_scheduled_price(
  p_price_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_old public.prices%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_old from public.prices where id = p_price_id for update;
  if not found then
    return false;
  end if;
  if v_old.active_from <= now() then
    raise exception 'CANNOT_DELETE_ACTIVE_OR_PAST_PRICE';
  end if;

  delete from public.prices where id = p_price_id;

  perform public._write_audit_log(
    v_admin_id,
    'price.cancel_scheduled',
    v_old.plan_code || ':' || v_old.cycle,
    to_jsonb(v_old),
    null,
    p_reason
  );

  return true;
end;
$$;

revoke all on function public.admin_cancel_scheduled_price(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_cancel_scheduled_price(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. NHẬT KÝ THAY ĐỔI (chỉ đọc) & CÀI ĐẶT CƠ BẢN (sẵn nền cho Giai đoạn 2)
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_audit_logs(
  p_search text default null,
  p_action text default 'all',
  p_page int default 1,
  p_page_size int default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_search text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, ''))), '');
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(5, least(100, coalesce(p_page_size, 30)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
begin
  perform v_admin_id;

  with filtered as (
    select
      al.*,
      p.username as admin_username
    from public.audit_log al
    left join public.profiles p on p.id = al.admin_id
    where (p_action = 'all' or al.action = p_action)
      and (
        v_search is null
        or pg_catalog.lower(coalesce(al.target, '')) like '%' || v_search || '%'
        or pg_catalog.lower(coalesce(al.reason, '')) like '%' || v_search || '%'
        or pg_catalog.lower(coalesce(al.action, '')) like '%' || v_search || '%'
        or pg_catalog.lower(coalesce(p.username, '')) like '%' || v_search || '%'
      )
  )
  select
    (select pg_catalog.count(*)::int from filtered),
    coalesce(
      (
        select pg_catalog.jsonb_agg(row_json)
        from (
          select pg_catalog.jsonb_build_object(
            'id', f.id,
            'admin_id', f.admin_id,
            'admin_username', f.admin_username,
            'action', f.action,
            'target', f.target,
            'before', f.before,
            'after', f.after,
            'reason', f.reason,
            'created_at', f.created_at
          ) as row_json
          from filtered f
          order by f.created_at desc, f.id desc
          limit v_size offset v_offset
        ) page_rows
      ),
      '[]'::jsonb
    )
  into v_total, v_rows;

  return pg_catalog.jsonb_build_object(
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_list_audit_logs(text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_audit_logs(text, text, int, int) to authenticated;

-- Cho phép server (qua publishable key) đọc 1 setting private an toàn không phải bí mật (vd: max_auth_emails_per_hour)
create or replace function public.get_runtime_rate_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    pg_catalog.jsonb_object_agg(key, value),
    '{}'::jsonb
  )
  from public.app_settings
  where key in ('max_auth_emails_per_hour', 'payment_order_ttl_minutes', 'max_discount_percent');
$$;

revoke all on function public.get_runtime_rate_config() from public, anon, authenticated;
grant execute on function public.get_runtime_rate_config() to anon, authenticated;
