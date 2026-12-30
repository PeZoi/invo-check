-- ============================================================================
-- Migration 202612300002: Hạn mức động, Giá động, Khuyến mại & Đơn 0đ
-- Loại bỏ 100% số viết cứng (30, 2, 3, 79000, 790000, 2 months) trong SQL.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Cập nhật RLS cửa sổ lịch sử đọc từ plans.history_months
-- ----------------------------------------------------------------------------
drop policy if exists "reconciliations_select_own_plan_window" on public.reconciliations;
create policy "reconciliations_select_own_plan_window"
  on public.reconciliations for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (
      (select public.is_pro())
      or (select public.free_history_months()) is null
      or created_at >= now() - pg_catalog.make_interval(months => (select public.free_history_months()))
    )
  );

drop policy if exists "reconciliation_items_select_own_plan_window" on public.reconciliation_items;
create policy "reconciliation_items_select_own_plan_window"
  on public.reconciliation_items for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.reconciliations r
      where r.id = reconciliation_id
        and r.user_id = (select auth.uid())
        and (
          (select public.is_pro())
          or (select public.free_history_months()) is null
          or r.created_at >= now() - pg_catalog.make_interval(months => (select public.free_history_months()))
        )
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Cập nhật guard_invoices_update kiểm tra quyền edit_invoice_identity & khoá tài khoản
-- ----------------------------------------------------------------------------
create or replace function public.guard_invoices_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_locked boolean := false;
  v_features jsonb;
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'IMMUTABLE_INVOICE_USER_ID';
  end if;

  if (
    current_user = 'authenticated'
    or coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '') = 'authenticated'
  ) then
    select (locked_at is not null) into v_locked
    from public.profiles
    where id = (select auth.uid());

    if coalesce(v_locked, false) then
      raise exception 'ACCOUNT_LOCKED';
    end if;

    v_features := public.get_my_effective_features();
    if not coalesce((v_features ->> 'edit_invoice_identity')::boolean, false) then
      if new.number is distinct from old.number
         or new.serial is distinct from old.serial
         or new.seller_tax_code is distinct from old.seller_tax_code then
        raise exception 'FREE_CANNOT_EDIT_INVOICE_IDENTITY';
      end if;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_invoices_update() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Cập nhật create_invoices đọc hạn mức từ plans + bonus_invoices
-- ----------------------------------------------------------------------------
create or replace function public.create_invoices(p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_used int;
  v_bonus int;
  v_free_granted boolean;
  v_is_pro boolean;
  v_locked boolean := false;
  v_plan_limit int;
  v_effective_limit int;
  v_added int := 0;
  v_has_foreign_claim boolean := false;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array' then
    raise exception 'INVALID_PAYLOAD';
  end if;

  if pg_catalog.jsonb_array_length(p_rows) = 0 then
    return 0;
  end if;

  select (locked_at is not null) into v_locked
  from public.profiles
  where id = v_uid;

  if coalesce(v_locked, false) then
    raise exception 'ACCOUNT_LOCKED';
  end if;

  select invoices_used, bonus_invoices, free_granted
    into v_used, v_bonus, v_free_granted
  from public.usage_counters
  where user_id = v_uid
  for update;

  if not found then
    raise exception 'USAGE_COUNTER_MISSING';
  end if;

  v_is_pro := public.is_pro();

  if not v_is_pro and not v_free_granted then
    raise exception 'QUOTA_DEVICE';
  end if;

  select invoice_limit into v_plan_limit
  from public.plans
  where code = case when v_is_pro then 'pro' else 'free' end;

  if v_plan_limit is not null then
    v_effective_limit := v_plan_limit + coalesce(v_bonus, 0);
  else
    v_effective_limit := null;
  end if;

  with incoming as (
    select
      pg_catalog.btrim(coalesce(elem ->> 'serial', '')) as serial,
      pg_catalog.btrim(coalesce(elem ->> 'number', '')) as number,
      pg_catalog.upper(pg_catalog.regexp_replace(coalesce(elem ->> 'seller_tax_code', ''), '\s+', '', 'g')) as seller_tax_code,
      pg_catalog.btrim(coalesce(elem ->> 'buyer_name', '')) as buyer_name,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'buyer_tax_code', '')), '') as buyer_tax_code,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'issued_on', '')), '')::date as issued_on,
      pg_catalog.date_trunc('month', (elem ->> 'period')::date::timestamp)::date as period,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'amount_before_vat', '')), '')::bigint as amount_before_vat,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'vat_amount', '')), '')::bigint as vat_amount,
      (elem ->> 'total_amount')::bigint as total_amount,
      coalesce(nullif(pg_catalog.btrim(coalesce(elem ->> 'source_file', '')), ''), 'Nhập thủ công') as source_file,
      case
        when elem ? 'source_pages' and pg_catalog.jsonb_typeof(elem -> 'source_pages') = 'array' then
          (select pg_catalog.array_agg(x::int) from pg_catalog.jsonb_array_elements_text(elem -> 'source_pages') as x)
        else null
      end as source_pages,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'note', '')), '') as note,
      coalesce((elem ->> 'is_manual')::boolean, false) as is_manual,
      coalesce(nullif(pg_catalog.btrim(coalesce(elem ->> 'added_at', '')), '')::timestamptz, now()) as added_at
    from pg_catalog.jsonb_array_elements(p_rows) as elem
    where pg_catalog.btrim(coalesce(elem ->> 'number', '')) <> ''
  ),
  inserted as (
    insert into public.invoices (
      user_id, serial, number, seller_tax_code, buyer_name, buyer_tax_code,
      issued_on, period, amount_before_vat, vat_amount, total_amount,
      source_file, source_pages, note, is_manual, added_at
    )
    select
      v_uid, i.serial, i.number, i.seller_tax_code, i.buyer_name, i.buyer_tax_code,
      i.issued_on, i.period, i.amount_before_vat, i.vat_amount, i.total_amount,
      i.source_file, i.source_pages, i.note, i.is_manual, i.added_at
    from incoming i
    on conflict do nothing
    returning seller_tax_code, serial, number
  ),
  claims as (
    select distinct public.compute_invoice_claim_hash(seller_tax_code, serial, number) as claim_hash
    from inserted
  ),
  claimed as (
    insert into public.invoice_claims (claim_hash, user_id)
    select c.claim_hash, v_uid
    from claims c
    on conflict (claim_hash) do update
      set user_id = public.invoice_claims.user_id
    returning user_id
  )
  select
    (select pg_catalog.count(*)::int from inserted),
    exists (select 1 from claimed where user_id <> v_uid)
  into v_added, v_has_foreign_claim;

  if not v_is_pro and v_has_foreign_claim then
    raise exception 'INVOICE_CLAIMED';
  end if;

  if v_effective_limit is not null and v_used + v_added > v_effective_limit then
    raise exception 'QUOTA_INVOICES';
  end if;

  if v_added > 0 then
    update public.usage_counters
    set invoices_used = invoices_used + v_added
    where user_id = v_uid;
  end if;

  update public.profiles
  set last_active_at = now()
  where id = v_uid;

  return v_added;
end;
$$;

revoke all on function public.create_invoices(jsonb) from public, anon;
grant execute on function public.create_invoices(jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Cập nhật save_reconciliation đọc hạn mức từ plans + bonus_reconciliations
-- ----------------------------------------------------------------------------
create or replace function public.save_reconciliation(
  p_period date,
  p_file_name text,
  p_file_hash text,
  p_sheet_name text,
  p_settings jsonb,
  p_totals jsonb,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_period date;
  v_used int;
  v_bonus int;
  v_free_granted boolean;
  v_is_pro boolean;
  v_locked boolean := false;
  v_plan_limit int;
  v_effective_limit int;
  v_rec_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_period is null
     or pg_catalog.btrim(coalesce(p_file_name, '')) = ''
     or pg_catalog.btrim(coalesce(p_file_hash, '')) = ''
     or pg_catalog.btrim(coalesce(p_sheet_name, '')) = '' then
    raise exception 'INVALID_PAYLOAD';
  end if;

  if p_items is not null and pg_catalog.jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS_PAYLOAD';
  end if;

  select (locked_at is not null) into v_locked
  from public.profiles
  where id = v_uid;

  if coalesce(v_locked, false) then
    raise exception 'ACCOUNT_LOCKED';
  end if;

  v_period := pg_catalog.date_trunc('month', p_period::timestamp)::date;

  select reconciliations_used, bonus_reconciliations, free_granted
    into v_used, v_bonus, v_free_granted
  from public.usage_counters
  where user_id = v_uid
  for update;

  if not found then
    raise exception 'USAGE_COUNTER_MISSING';
  end if;

  v_is_pro := public.is_pro();

  select reconcile_limit into v_plan_limit
  from public.plans
  where code = case when v_is_pro then 'pro' else 'free' end;

  if v_plan_limit is not null then
    v_effective_limit := v_plan_limit + coalesce(v_bonus, 0);
  else
    v_effective_limit := null;
  end if;

  select id into v_rec_id
  from public.reconciliations
  where user_id = v_uid
    and period = v_period
    and file_hash = p_file_hash
    and sheet_name = p_sheet_name
  for update;

  if v_rec_id is not null then
    update public.reconciliations
    set
      file_name = p_file_name,
      settings = coalesce(p_settings, '{}'::jsonb),
      totals = coalesce(p_totals, '{}'::jsonb),
      updated_at = now()
    where id = v_rec_id;

    delete from public.reconciliation_items
    where reconciliation_id = v_rec_id
      and user_id = v_uid;
  else
    if not v_is_pro and not v_free_granted then
      raise exception 'QUOTA_DEVICE';
    end if;

    if v_effective_limit is not null and v_used >= v_effective_limit then
      raise exception 'QUOTA_RECONCILIATIONS';
    end if;

    insert into public.reconciliations (
      user_id, period, file_name, file_hash, sheet_name, settings, totals
    )
    values (
      v_uid, v_period, p_file_name, p_file_hash, p_sheet_name,
      coalesce(p_settings, '{}'::jsonb), coalesce(p_totals, '{}'::jsonb)
    )
    returning id into v_rec_id;

    update public.usage_counters
    set reconciliations_used = reconciliations_used + 1
    where user_id = v_uid;
  end if;

  if p_items is not null and pg_catalog.jsonb_array_length(p_items) > 0 then
    insert into public.reconciliation_items (
      reconciliation_id, user_id, invoice_id, invoice_number, normalized_invoice_no,
      status, pdf_amount, excel_amount, amount_diff, excel_row, excel_owner,
      excel_buyer, duplicate_excel_rows, reason, note
    )
    select
      v_rec_id, v_uid, inv.id,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'invoice_number', '')), ''),
      nullif(pg_catalog.btrim(coalesce(elem ->> 'normalized_invoice_no', '')), ''),
      elem ->> 'status',
      nullif(pg_catalog.btrim(coalesce(elem ->> 'pdf_amount', '')), '')::bigint,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'excel_amount', '')), '')::bigint,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'amount_diff', '')), '')::bigint,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'excel_row', '')), '')::int,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'excel_owner', '')), ''),
      nullif(pg_catalog.btrim(coalesce(elem ->> 'excel_buyer', '')), ''),
      case
        when elem ? 'duplicate_excel_rows' and pg_catalog.jsonb_typeof(elem -> 'duplicate_excel_rows') = 'array'
          then elem -> 'duplicate_excel_rows'
        else null
      end,
      nullif(pg_catalog.btrim(coalesce(elem ->> 'reason', '')), ''),
      nullif(pg_catalog.btrim(coalesce(elem ->> 'note', '')), '')
    from pg_catalog.jsonb_array_elements(p_items) as elem
    left join public.invoices inv
      on inv.id = nullif(pg_catalog.btrim(coalesce(elem ->> 'invoice_id', '')), '')::uuid
     and inv.user_id = v_uid;
  end if;

  update public.profiles
  set last_active_at = now()
  where id = v_uid;

  return v_rec_id;
end;
$$;

revoke all on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Cập nhật register_device đọc max_free_accounts_per_device từ app_settings
-- ----------------------------------------------------------------------------
create or replace function public.register_device(
  p_user_id uuid,
  p_cookie_hash text,
  p_visitor_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cookie_hash text := nullif(pg_catalog.btrim(coalesce(p_cookie_hash, '')), '');
  v_visitor_id text := nullif(pg_catalog.btrim(coalesce(p_visitor_id, '')), '');
  v_device_id uuid;
  v_device_ids uuid[];
  v_already_granted boolean := false;
  v_granted_count int := 0;
  v_max_per_device int := 3;
  v_grant boolean := false;
begin
  if p_user_id is null then
    raise exception 'INVALID_USER_ID';
  end if;

  if v_cookie_hash is null and v_visitor_id is null then
    raise exception 'MISSING_DEVICE_IDENTIFIER';
  end if;

  if v_cookie_hash is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('invocheck:cookie:' || v_cookie_hash));
  end if;
  if v_visitor_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('invocheck:visitor:' || v_visitor_id));
  end if;

  select coalesce((value #>> '{}')::int, 3) into v_max_per_device
  from public.app_settings
  where key = 'max_free_accounts_per_device';
  v_max_per_device := greatest(0, coalesce(v_max_per_device, 3));

  if v_cookie_hash is not null then
    select id into v_device_id
    from public.devices
    where cookie_hash = v_cookie_hash
    for update;
  end if;

  if v_device_id is null and v_visitor_id is not null then
    select id into v_device_id
    from public.devices
    where visitor_id = v_visitor_id
    order by created_at asc
    limit 1
    for update;
  end if;

  if v_device_id is null then
    insert into public.devices (cookie_hash, visitor_id)
    values (v_cookie_hash, v_visitor_id)
    returning id into v_device_id;
  else
    update public.devices
    set
      cookie_hash = coalesce(cookie_hash, v_cookie_hash),
      visitor_id = coalesce(visitor_id, v_visitor_id)
    where id = v_device_id
      and (
        (cookie_hash is null and v_cookie_hash is not null)
        or (visitor_id is null and v_visitor_id is not null)
      );
  end if;

  select pg_catalog.array_agg(id)
    into v_device_ids
  from public.devices
  where id = v_device_id
     or (v_cookie_hash is not null and cookie_hash = v_cookie_hash)
     or (v_visitor_id is not null and visitor_id = v_visitor_id);

  select free_granted into v_already_granted
  from public.usage_counters
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'USAGE_COUNTER_MISSING';
  end if;

  if v_already_granted then
    insert into public.device_accounts (device_id, user_id, granted_free)
    values (v_device_id, p_user_id, true)
    on conflict (device_id, user_id) do update
      set granted_free = true;
    return true;
  end if;

  select pg_catalog.count(distinct da.user_id)::int
    into v_granted_count
  from public.device_accounts da
  where da.device_id = any(v_device_ids)
    and da.granted_free = true
    and da.user_id <> p_user_id;

  v_grant := (v_granted_count < v_max_per_device);

  insert into public.device_accounts (device_id, user_id, granted_free)
  values (v_device_id, p_user_id, v_grant)
  on conflict (device_id, user_id) do update
    set granted_free = public.device_accounts.granted_free or excluded.granted_free;

  if v_grant then
    update public.usage_counters
    set free_granted = true
    where user_id = p_user_id;
  else
    insert into public.security_events (event_type, actor_ref, meta)
    values (
      'device_limit_hit',
      p_user_id::text,
      pg_catalog.jsonb_build_object(
        'device_id', v_device_id,
        'granted_count', v_granted_count,
        'limit', v_max_per_device
      )
    );
  end if;

  return v_grant;
end;
$$;

revoke all on function public.register_device(uuid, text, text) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, text) to service_role;

-- ----------------------------------------------------------------------------
-- 6. Cập nhật activate_order để lưu features_snapshot của gói Pro tại thời điểm mua
-- ----------------------------------------------------------------------------
create or replace function public.activate_order(p_order_code bigint)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders%rowtype;
  v_existing_end timestamptz;
  v_current_end timestamptz;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_pro_features jsonb;
begin
  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  select ends_at into v_existing_end
  from public.subscriptions
  where order_code = p_order_code;

  if found then
    return v_existing_end;
  end if;

  if v_order.user_id is null then
    raise exception 'ORDER_USER_MISSING';
  end if;

  perform 1
  from public.usage_counters
  where user_id = v_order.user_id
  for update;

  select pg_catalog.max(ends_at) into v_current_end
  from public.subscriptions
  where user_id = v_order.user_id;

  select features into v_pro_features
  from public.plans
  where code = 'pro';

  v_starts_at := greatest(now(), coalesce(v_current_end, now()));
  v_ends_at := case
    when v_order.cycle = 'year' then v_starts_at + interval '1 year'
    else v_starts_at + interval '1 month'
  end;

  insert into public.subscriptions (user_id, order_code, starts_at, ends_at, features_snapshot)
  values (v_order.user_id, p_order_code, v_starts_at, v_ends_at, v_pro_features);

  update public.payment_orders
  set
    status = 'paid',
    paid_at = coalesce(paid_at, now())
  where order_code = p_order_code;

  return v_ends_at;
end;
$$;

revoke all on function public.activate_order(bigint) from public, anon, authenticated;
grant execute on function public.activate_order(bigint) to service_role;

-- ----------------------------------------------------------------------------
-- 7. Hoàn lượt khuyến mại cho các đơn hết hạn (gọi nội bộ trong transaction)
-- ----------------------------------------------------------------------------
create or replace function public._release_expired_promotion_holds(p_promotion_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_released int := 0;
begin
  if p_promotion_id is null then
    return 0;
  end if;

  with expired_orders as (
    update public.payment_orders
    set
      status = 'expired',
      promotion_reserved = false
    where promotion_id = p_promotion_id
      and status = 'pending'
      and promotion_reserved = true
      and expires_at <= now()
    returning order_code
  )
  select pg_catalog.count(*)::int into v_released from expired_orders;

  if v_released > 0 then
    update public.promotions
    set used = greatest(0, used - v_released)
    where id = p_promotion_id;
  end if;

  return v_released;
end;
$$;

revoke all on function public._release_expired_promotion_holds(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. Báo giá máy chủ (lấy giá hiện hành, chọn 1 khuyến mại có lợi nhất, làm tròn nghìn)
-- ----------------------------------------------------------------------------
create or replace function public.quote_pro_price(
  p_cycle text,
  p_promo_code text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := nullif(pg_catalog.btrim(coalesce(p_promo_code, '')), '');
  v_list_amount bigint;
  v_max_discount_pct int := 50;
  v_best record;
  v_final_amount bigint;
  v_discount_amount bigint := 0;
  v_code_error text := null;
  v_code_promo public.promotions%rowtype;
  v_user_used int := 0;
begin
  if p_cycle not in ('month', 'year') then
    raise exception 'INVALID_CYCLE';
  end if;

  select pr.amount into v_list_amount
  from public.prices pr
  where pr.plan_code = 'pro' and pr.cycle = p_cycle and pr.active_from <= now()
  order by pr.active_from desc, pr.created_at desc
  limit 1;

  if v_list_amount is null then
    raise exception 'PRICE_NOT_CONFIGURED';
  end if;

  select coalesce((value #>> '{}')::int, 50) into v_max_discount_pct
  from public.app_settings
  where key = 'max_discount_percent';
  v_max_discount_pct := least(100, greatest(0, coalesce(v_max_discount_pct, 50)));

  -- Kiểm tra mã nhập tay (nếu có) để báo lỗi rõ ràng nếu mã không hợp lệ
  if v_code is not null then
    select * into v_code_promo
    from public.promotions
    where pg_catalog.lower(code) = pg_catalog.lower(v_code)
    limit 1;

    if not found or not v_code_promo.enabled then
      v_code_error := 'Mã khuyến mại không tồn tại hoặc chưa được bật.';
    elsif now() < v_code_promo.starts_at then
      v_code_error := 'Mã khuyến mại chưa đến thời gian áp dụng.';
    elsif now() >= v_code_promo.ends_at then
      v_code_error := 'Mã khuyến mại đã hết hạn.';
    elsif not (p_cycle = any(v_code_promo.cycles)) then
      v_code_error := 'Mã khuyến mại không áp dụng cho chu kỳ đã chọn.';
    elsif v_code_promo.max_uses is not null and v_code_promo.used >= v_code_promo.max_uses then
      v_code_error := 'Mã khuyến mại đã hết lượt sử dụng.';
    elsif v_uid is not null then
      select pg_catalog.count(*)::int into v_user_used
      from public.payment_orders po
      where po.user_id = v_uid
        and po.promotion_id = v_code_promo.id
        and (
          po.status in ('paid', 'review')
          or (po.status = 'pending' and po.expires_at > now())
        );
      if v_user_used >= v_code_promo.per_user then
        v_code_error := 'Bạn đã dùng hết số lượt cho phép của mã khuyến mại này.';
      end if;
    end if;
  end if;

  -- Chọn duy nhất 1 khuyến mại có lợi nhất giữa tự áp dụng và mã nhập tay hợp lệ
  select
    cand.id,
    cand.code,
    cand.name,
    cand.kind,
    cand.value,
    cand.ends_at,
    cand.max_uses,
    cand.used,
    cand.final_amt,
    (v_list_amount - cand.final_amt) as effective_discount
  into v_best
  from (
    select
      pr.*,
      pg_catalog.floor(
        greatest(
          0,
          v_list_amount - least(
            case
              when pr.kind = 'percent' then pg_catalog.floor(v_list_amount * pr.value / 100.0)::bigint
              else pr.value
            end,
            pg_catalog.floor(v_list_amount * v_max_discount_pct / 100.0)::bigint
          )
        ) / 1000.0
      )::bigint * 1000 as final_amt
    from public.promotions pr
    where pr.enabled = true
      and p_cycle = any(pr.cycles)
      and pr.starts_at <= now()
      and pr.ends_at > now()
      and (pr.max_uses is null or pr.used < pr.max_uses)
      and (
        pr.code is null
        or (v_code is not null and v_code_error is null and pg_catalog.lower(pr.code) = pg_catalog.lower(v_code))
      )
      and (
        v_uid is null
        or (
          select pg_catalog.count(*)::int
          from public.payment_orders po
          where po.user_id = v_uid
            and po.promotion_id = pr.id
            and (
              po.status in ('paid', 'review')
              or (po.status = 'pending' and po.expires_at > now())
            )
        ) < pr.per_user
      )
  ) cand
  where cand.final_amt < v_list_amount
  order by cand.final_amt asc, (cand.code is not null) desc, cand.ends_at asc
  limit 1;

  if found then
    v_final_amount := v_best.final_amt;
    v_discount_amount := v_best.effective_discount;
    return pg_catalog.jsonb_build_object(
      'cycle', p_cycle,
      'list_amount', v_list_amount,
      'discount_amount', v_discount_amount,
      'final_amount', v_final_amount,
      'code_error', v_code_error,
      'promotion', pg_catalog.jsonb_build_object(
        'id', v_best.id,
        'code', v_best.code,
        'name', v_best.name,
        'kind', v_best.kind,
        'value', v_best.value,
        'ends_at', v_best.ends_at,
        'max_uses', v_best.max_uses,
        'remaining_uses', case when v_best.max_uses is null then null else greatest(0, v_best.max_uses - v_best.used) end
      )
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'cycle', p_cycle,
    'list_amount', v_list_amount,
    'discount_amount', 0,
    'final_amount', v_list_amount,
    'code_error', v_code_error,
    'promotion', null
  );
end;
$$;

revoke all on function public.quote_pro_price(text, text) from public, anon, authenticated;
grant execute on function public.quote_pro_price(text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. Tạo / tái sử dụng đơn thanh toán an toàn (khoá dòng mã giảm giá + đơn 0đ)
-- ----------------------------------------------------------------------------
drop function if exists public.create_or_reuse_my_payment_order(text, timestamptz);

create or replace function public.create_or_reuse_my_payment_order(
  p_cycle text,
  p_promo_code text default null
)
returns table (
  order_code bigint,
  list_amount bigint,
  discount_amount bigint,
  amount bigint,
  status text,
  expires_at timestamptz,
  promotion_id uuid,
  reused boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := nullif(pg_catalog.btrim(coalesce(p_promo_code, '')), '');
  v_locked boolean := false;
  v_ttl_minutes int := 15;
  v_expires_at timestamptz;
  v_list_amount bigint;
  v_max_discount_pct int := 50;
  v_best_promo_id uuid := null;
  v_promo public.promotions%rowtype;
  v_discount_amount bigint := 0;
  v_final_amount bigint;
  v_user_used int := 0;
  v_existing public.payment_orders%rowtype;
  v_new_code bigint;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_cycle not in ('month', 'year') then
    raise exception 'INVALID_CYCLE';
  end if;

  select (locked_at is not null) into v_locked
  from public.profiles
  where id = v_uid;

  if coalesce(v_locked, false) then
    raise exception 'ACCOUNT_LOCKED';
  end if;

  -- Khoá usage_counters để chống cùng user bấm đúp tạo 2 đơn song song
  perform 1 from public.usage_counters where user_id = v_uid for update;

  select coalesce((value #>> '{}')::int, 15) into v_ttl_minutes
  from public.app_settings
  where key = 'payment_order_ttl_minutes';
  v_ttl_minutes := greatest(5, least(1440, coalesce(v_ttl_minutes, 15)));
  v_expires_at := now() + pg_catalog.make_interval(mins => v_ttl_minutes);

  select pr.amount into v_list_amount
  from public.prices pr
  where pr.plan_code = 'pro' and pr.cycle = p_cycle and pr.active_from <= now()
  order by pr.active_from desc, pr.created_at desc
  limit 1;

  if v_list_amount is null then
    raise exception 'PRICE_NOT_CONFIGURED';
  end if;

  select coalesce((value #>> '{}')::int, 50) into v_max_discount_pct
  from public.app_settings
  where key = 'max_discount_percent';
  v_max_discount_pct := least(100, greatest(0, coalesce(v_max_discount_pct, 50)));

  -- Nếu người dùng nhập mã khuyến mại tường minh -> kiểm tra chặt và báo lỗi rõ nếu sai
  if v_code is not null then
    select id into v_best_promo_id
    from public.promotions
    where pg_catalog.lower(code) = pg_catalog.lower(v_code)
    limit 1;

    if v_best_promo_id is null then
      raise exception 'PROMO_NOT_FOUND';
    end if;

    -- Khoá dòng promotion trước khi kiểm tra lượt (chống race condition)
    select * into v_promo
    from public.promotions
    where id = v_best_promo_id
    for update;

    perform public._release_expired_promotion_holds(v_promo.id);

    -- Đọc lại sau khi sweep đơn hết hạn
    select * into v_promo
    from public.promotions
    where id = v_best_promo_id;

    if not v_promo.enabled or now() < v_promo.starts_at or now() >= v_promo.ends_at then
      raise exception 'PROMO_INACTIVE';
    end if;
    if not (p_cycle = any(v_promo.cycles)) then
      raise exception 'PROMO_CYCLE_MISMATCH';
    end if;
    if v_promo.max_uses is not null and v_promo.used >= v_promo.max_uses then
      raise exception 'PROMO_EXHAUSTED';
    end if;

    select pg_catalog.count(*)::int into v_user_used
    from public.payment_orders po
    where po.user_id = v_uid
      and po.promotion_id = v_promo.id
      and (
        po.status in ('paid', 'review')
        or (po.status = 'pending' and po.expires_at > now())
      );
    if v_user_used >= v_promo.per_user then
      raise exception 'PROMO_USER_LIMIT';
    end if;
  end if;

  -- Tìm thêm khuyến mại tự áp dụng tốt nhất; so sánh nếu cả 2 cùng tồn tại
  declare
    v_auto_id uuid := null;
    v_auto_promo public.promotions%rowtype;
    v_code_final bigint := v_list_amount;
    v_auto_final bigint := v_list_amount;
  begin
    if v_promo.id is not null then
      v_code_final := pg_catalog.floor(
        greatest(
          0,
          v_list_amount - least(
            case
              when v_promo.kind = 'percent' then pg_catalog.floor(v_list_amount * v_promo.value / 100.0)::bigint
              else v_promo.value
            end,
            pg_catalog.floor(v_list_amount * v_max_discount_pct / 100.0)::bigint
          )
        ) / 1000.0
      )::bigint * 1000;
    end if;

    select pr.id into v_auto_id
    from public.promotions pr
    where pr.enabled = true
      and pr.code is null
      and p_cycle = any(pr.cycles)
      and pr.starts_at <= now()
      and pr.ends_at > now()
    order by
      pg_catalog.floor(
        greatest(
          0,
          v_list_amount - least(
            case
              when pr.kind = 'percent' then pg_catalog.floor(v_list_amount * pr.value / 100.0)::bigint
              else pr.value
            end,
            pg_catalog.floor(v_list_amount * v_max_discount_pct / 100.0)::bigint
          )
        ) / 1000.0
      )::bigint * 1000 asc,
      pr.ends_at asc
    limit 1;

    if v_auto_id is not null then
      select * into v_auto_promo
      from public.promotions
      where id = v_auto_id
      for update;

      perform public._release_expired_promotion_holds(v_auto_promo.id);

      select * into v_auto_promo
      from public.promotions
      where id = v_auto_id;

      if v_auto_promo.enabled
         and now() >= v_auto_promo.starts_at
         and now() < v_auto_promo.ends_at
         and (v_auto_promo.max_uses is null or v_auto_promo.used < v_auto_promo.max_uses) then
        select pg_catalog.count(*)::int into v_user_used
        from public.payment_orders po
        where po.user_id = v_uid
          and po.promotion_id = v_auto_promo.id
          and (
            po.status in ('paid', 'review')
            or (po.status = 'pending' and po.expires_at > now())
          );

        if v_user_used < v_auto_promo.per_user then
          v_auto_final := pg_catalog.floor(
            greatest(
              0,
              v_list_amount - least(
                case
                  when v_auto_promo.kind = 'percent' then pg_catalog.floor(v_list_amount * v_auto_promo.value / 100.0)::bigint
                  else v_auto_promo.value
                end,
                pg_catalog.floor(v_list_amount * v_max_discount_pct / 100.0)::bigint
              )
            ) / 1000.0
          )::bigint * 1000;
        end if;
      end if;
    end if;

    -- Chọn phương án có giá cuối thấp nhất
    if v_promo.id is not null and v_code_final <= v_auto_final and v_code_final < v_list_amount then
      v_best_promo_id := v_promo.id;
      v_final_amount := v_code_final;
      v_discount_amount := v_list_amount - v_code_final;
    elsif v_auto_promo.id is not null and v_auto_final < v_list_amount then
      v_best_promo_id := v_auto_promo.id;
      v_final_amount := v_auto_final;
      v_discount_amount := v_list_amount - v_auto_final;
    else
      v_best_promo_id := null;
      v_final_amount := v_list_amount;
      v_discount_amount := 0;
    end if;
  end;

  -- Tái sử dụng đơn pending còn hạn nếu khớp chu kỳ, số tiền và khuyến mại (chỉ với đơn > 0đ)
  if v_final_amount > 0 then
    select * into v_existing
    from public.payment_orders po
    where po.user_id = v_uid
      and po.cycle = p_cycle
      and po.amount = v_final_amount
      and po.promotion_id is not distinct from v_best_promo_id
      and po.status = 'pending'
      and po.expires_at > now() + interval '60 seconds'
      and po.checkout_url is not null
      and po.qr_code is not null
    order by po.created_at desc
    limit 1;

    if found then
      return query
      select
        v_existing.order_code,
        coalesce(v_existing.list_amount, v_existing.amount),
        v_existing.discount_amount,
        v_existing.amount,
        v_existing.status,
        v_existing.expires_at,
        v_existing.promotion_id,
        true;
      return;
    end if;
  end if;

  -- Giữ lượt khuyến mại nguyên tử khi tạo đơn
  if v_best_promo_id is not null then
    update public.promotions
    set used = used + 1
    where id = v_best_promo_id;
  end if;

  insert into public.payment_orders (
    user_id, cycle, list_amount, discount_amount, amount,
    promotion_id, promotion_reserved, status, expires_at
  )
  values (
    v_uid, p_cycle, v_list_amount, v_discount_amount, v_final_amount,
    v_best_promo_id, (v_best_promo_id is not null), 'pending', v_expires_at
  )
  returning public.payment_orders.order_code into v_new_code;

  -- Giá còn 0đ -> kích hoạt ngay không qua payOS, vẫn ghi đơn đầy đủ
  if v_final_amount = 0 then
    perform public.activate_order(v_new_code);
    return query
    select
      v_new_code,
      v_list_amount,
      v_discount_amount,
      0::bigint,
      'paid'::text,
      v_expires_at,
      v_best_promo_id,
      false;
    return;
  end if;

  return query
  select
    v_new_code,
    v_list_amount,
    v_discount_amount,
    v_final_amount,
    'pending'::text,
    v_expires_at,
    v_best_promo_id,
    false;
end;
$$;

revoke all on function public.create_or_reuse_my_payment_order(text, text) from public, anon, authenticated;
grant execute on function public.create_or_reuse_my_payment_order(text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. Huỷ & hết hạn đơn thanh toán: tự động trả lại lượt mã giảm giá (nếu đã giữ)
-- ----------------------------------------------------------------------------
create or replace function public.cancel_my_payment_order(p_order_code bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.payment_orders%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
    and user_id = v_uid
  for update;

  if not found or v_order.status <> 'pending' then
    return;
  end if;

  update public.payment_orders
  set
    status = 'cancelled',
    promotion_reserved = false
  where order_code = p_order_code;

  if v_order.promotion_id is not null and v_order.promotion_reserved then
    update public.promotions
    set used = greatest(0, used - 1)
    where id = v_order.promotion_id;
  end if;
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
  v_uid uuid := (select auth.uid());
  v_order public.payment_orders%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
    and user_id = v_uid
  for update;

  if not found or v_order.status <> 'pending' or v_order.expires_at > now() then
    return;
  end if;

  update public.payment_orders
  set
    status = 'expired',
    promotion_reserved = false
  where order_code = p_order_code;

  if v_order.promotion_id is not null and v_order.promotion_reserved then
    update public.promotions
    set used = greatest(0, used - 1)
    where id = v_order.promotion_id;
  end if;
end;
$$;

revoke all on function public.expire_my_payment_order(bigint) from public, anon, authenticated;
grant execute on function public.expire_my_payment_order(bigint) to authenticated;

-- ----------------------------------------------------------------------------
-- 11. Cập nhật process_payos_webhook: ghi security_events khi lệch tiền / lỗi
-- ----------------------------------------------------------------------------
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
    insert into public.security_events (event_type, actor_ref, meta)
    values ('webhook_error', p_order_code::text, jsonb_build_object('reason', 'unauthorized_checksum'));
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

    insert into public.security_events (event_type, actor_ref, meta)
    values (
      'webhook_error',
      p_order_code::text,
      pg_catalog.jsonb_build_object(
        'reason', 'amount_mismatch',
        'expected', v_order.amount,
        'paid', p_paid_amount,
        'reference', v_ref
      )
    );
    return 'review';
  end if;

  perform public.activate_order(p_order_code);
  return 'activated';
end;
$$;

revoke all on function public.process_payos_webhook(bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.process_payos_webhook(bigint, bigint, text, text) to anon, authenticated;
