-- ============================================================================
-- Migration 0003: RPC Security Definer Functions (Quota, Reconcile, PayOS, Device)
-- Không hàm nào cho client truyền user_id.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. create_invoices(p_rows jsonb) -> int
-- Chèn nhiều hoá đơn trong 1 transaction nguyên tử, khoá bộ đếm usage_counters,
-- kiểm tra free_granted (QUOTA_DEVICE), hạn mức 30 hoá đơn Free (QUOTA_INVOICES),
-- và chống tải lại hoá đơn đã dùng ở tài khoản Free khác (INVOICE_CLAIMED).
-- Hoá đơn trùng của chính người dùng bị bỏ qua và không trừ lượt.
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
  v_free_granted boolean;
  v_is_pro boolean;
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

  -- Khoá dòng bộ đếm để chống mở nhiều tab gửi song song vượt hạn mức
  select invoices_used, free_granted
    into v_used, v_free_granted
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

  -- Chuẩn bị tập hoá đơn hợp lệ và chèn (bỏ qua trùng trong DB của chính user)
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
      user_id,
      serial,
      number,
      seller_tax_code,
      buyer_name,
      buyer_tax_code,
      issued_on,
      period,
      amount_before_vat,
      vat_amount,
      total_amount,
      source_file,
      source_pages,
      note,
      is_manual,
      added_at
    )
    select
      v_uid,
      i.serial,
      i.number,
      i.seller_tax_code,
      i.buyer_name,
      i.buyer_tax_code,
      i.issued_on,
      i.period,
      i.amount_before_vat,
      i.vat_amount,
      i.total_amount,
      i.source_file,
      i.source_pages,
      i.note,
      i.is_manual,
      i.added_at
    from incoming i
    on conflict do nothing
    returning seller_tax_code, serial, number
  ),
  claims as (
    select distinct public.compute_invoice_claim_hash(seller_tax_code, serial, number) as claim_hash
    from inserted
  ),
  -- Ghi nhận invoice_claims một cách nguyên tử (ON CONFLICT DO UPDATE khoá dòng để
  -- serialize 2 tài khoản Free gửi cùng 1 hoá đơn đồng thời)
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

  -- Nếu Free cố tải hoá đơn đã thuộc tài khoản khác -> rollback toàn bộ
  if not v_is_pro and v_has_foreign_claim then
    raise exception 'INVOICE_CLAIMED';
  end if;

  -- Nếu Free vượt quá 30 hoá đơn trọn đời -> rollback toàn bộ
  if not v_is_pro and v_used + v_added > 30 then
    raise exception 'QUOTA_INVOICES';
  end if;

  if v_added > 0 then
    update public.usage_counters
    set invoices_used = invoices_used + v_added
    where user_id = v_uid;
  end if;

  return v_added;
end;
$$;

revoke all on function public.create_invoices(jsonb) from public;
grant execute on function public.create_invoices(jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. save_reconciliation(...) -> uuid
-- Khoá dòng usage_counters; nếu tổ hợp (user_id, period, file_hash, sheet_name)
-- đã tồn tại thì cập nhật kết quả và không trừ lượt; nếu mới và Free đã dùng 2
-- thì raise QUOTA_RECONCILIATIONS.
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
  v_free_granted boolean;
  v_is_pro boolean;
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

  v_period := pg_catalog.date_trunc('month', p_period::timestamp)::date;

  -- Khoá dòng bộ đếm chống 2 request chạy đồng thời vượt hạn mức
  select reconciliations_used, free_granted
    into v_used, v_free_granted
  from public.usage_counters
  where user_id = v_uid
  for update;

  if not found then
    raise exception 'USAGE_COUNTER_MISSING';
  end if;

  v_is_pro := public.is_pro();

  -- Kiểm tra tổ hợp (user_id, period, file_hash, sheet_name) đã tồn tại chưa
  select id into v_rec_id
  from public.reconciliations
  where user_id = v_uid
    and period = v_period
    and file_hash = p_file_hash
    and sheet_name = p_sheet_name
  for update;

  if v_rec_id is not null then
    -- Đã tồn tại -> cập nhật lại kết quả, KHÔNG trừ thêm lượt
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
    -- Tổ hợp mới -> kiểm tra suất Free và hạn mức 2 lượt đối chiếu trọn đời
    if not v_is_pro then
      if not v_free_granted then
        raise exception 'QUOTA_DEVICE';
      end if;
      if v_used >= 2 then
        raise exception 'QUOTA_RECONCILIATIONS';
      end if;
    end if;

    insert into public.reconciliations (
      user_id,
      period,
      file_name,
      file_hash,
      sheet_name,
      settings,
      totals
    )
    values (
      v_uid,
      v_period,
      p_file_name,
      p_file_hash,
      p_sheet_name,
      coalesce(p_settings, '{}'::jsonb),
      coalesce(p_totals, '{}'::jsonb)
    )
    returning id into v_rec_id;

    update public.usage_counters
    set reconciliations_used = reconciliations_used + 1
    where user_id = v_uid;
  end if;

  -- Chèn chi tiết kết quả (chỉ gắn invoice_id nếu hoá đơn thực sự thuộc v_uid)
  if p_items is not null and pg_catalog.jsonb_array_length(p_items) > 0 then
    insert into public.reconciliation_items (
      reconciliation_id,
      user_id,
      invoice_id,
      invoice_number,
      normalized_invoice_no,
      status,
      pdf_amount,
      excel_amount,
      amount_diff,
      excel_row,
      excel_owner,
      excel_buyer,
      duplicate_excel_rows,
      reason,
      note
    )
    select
      v_rec_id,
      v_uid,
      inv.id,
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

  return v_rec_id;
end;
$$;

revoke all on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) from public;
grant execute on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. activate_order(p_order_code bigint) -> timestamptz
-- Chỉ service_role; idempotent (chạy hai lần không cộng hai lần);
-- cộng hạn nối tiếp từ greatest(now(), hạn hiện tại).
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
begin
  -- Khoá dòng đơn hàng
  select * into v_order
  from public.payment_orders
  where order_code = p_order_code
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  -- Idempotency: nếu đơn đã kích hoạt gói trước đó -> trả về ngày hết hạn cũ, không cộng thêm
  select ends_at into v_existing_end
  from public.subscriptions
  where order_code = p_order_code;

  if found then
    return v_existing_end;
  end if;

  if v_order.user_id is null then
    raise exception 'ORDER_USER_MISSING';
  end if;

  -- Khoá trên dòng usage_counters của user để chống 2 đơn kích hoạt song song ghi đè hạn nhau
  perform 1
  from public.usage_counters
  where user_id = v_order.user_id
  for update;

  select pg_catalog.max(ends_at) into v_current_end
  from public.subscriptions
  where user_id = v_order.user_id;

  v_starts_at := greatest(now(), coalesce(v_current_end, now()));
  v_ends_at := case
    when v_order.cycle = 'year' then v_starts_at + interval '1 year'
    else v_starts_at + interval '1 month'
  end;

  insert into public.subscriptions (user_id, order_code, starts_at, ends_at)
  values (v_order.user_id, p_order_code, v_starts_at, v_ends_at);

  update public.payment_orders
  set
    status = 'paid',
    paid_at = coalesce(paid_at, now())
  where order_code = p_order_code;

  return v_ends_at;
end;
$$;

revoke all on function public.activate_order(bigint) from public;
grant execute on function public.activate_order(bigint) to service_role;

-- ----------------------------------------------------------------------------
-- 4. register_device(p_user_id uuid, p_cookie_hash text, p_visitor_id text) -> boolean
-- Chỉ service_role; khoá theo thiết bị; tối đa 3 tài khoản Free mỗi máy.
-- Xoá tài khoản không xoá dòng device_accounts nên vẫn chiếm suất.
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
  v_grant boolean := false;
begin
  if p_user_id is null then
    raise exception 'INVALID_USER_ID';
  end if;

  if v_cookie_hash is null and v_visitor_id is null then
    raise exception 'MISSING_DEVICE_IDENTIFIER';
  end if;

  -- Khoá transaction-scoped advisory lock theo thứ tự ổn định tránh deadlock & race condition
  if v_cookie_hash is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('invocheck:cookie:' || v_cookie_hash));
  end if;
  if v_visitor_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('invocheck:visitor:' || v_visitor_id));
  end if;

  -- Tìm hoặc tạo bản ghi thiết bị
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
    -- Bổ sung cookie_hash hoặc visitor_id nếu thiết bị trước đó chưa lưu đủ cả hai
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

  -- Gom tất cả device_id trùng cookie_hash hoặc visitor_id
  select pg_catalog.array_agg(id)
    into v_device_ids
  from public.devices
  where id = v_device_id
     or (v_cookie_hash is not null and cookie_hash = v_cookie_hash)
     or (v_visitor_id is not null and visitor_id = v_visitor_id);

  -- Khoá usage_counters của user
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

  -- Đếm số tài khoản phân biệt đã từng được cấp suất Free trên thiết bị này
  select pg_catalog.count(distinct da.user_id)::int
    into v_granted_count
  from public.device_accounts da
  where da.device_id = any(v_device_ids)
    and da.granted_free = true
    and da.user_id <> p_user_id;

  v_grant := (v_granted_count < 3);

  insert into public.device_accounts (device_id, user_id, granted_free)
  values (v_device_id, p_user_id, v_grant)
  on conflict (device_id, user_id) do update
    set granted_free = public.device_accounts.granted_free or excluded.granted_free;

  if v_grant then
    update public.usage_counters
    set free_granted = true
    where user_id = p_user_id;
  end if;

  return v_grant;
end;
$$;

revoke all on function public.register_device(uuid, text, text) from public;
grant execute on function public.register_device(uuid, text, text) to service_role;
