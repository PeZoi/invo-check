-- ============================================================================
-- Migration 202612300007: Sửa lỗi tái sử dụng đơn pending đang giữ mã khuyến mại
-- ============================================================================
-- Tránh báo nhầm PROMO_USER_LIMIT / PROMO_EXHAUSTED khi người dùng mở lại
-- trang thanh toán của chính đơn pending còn hạn đã áp mã khuyến mại.
-- ============================================================================

begin;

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

  -- Ưu tiên tái sử dụng đơn pending còn hạn của chính user nếu khớp chu kỳ & mã khuyến mại
  -- (tránh báo nhầm PROMO_USER_LIMIT / PROMO_EXHAUSTED cho chính lượt đang giữ)
  select po.* into v_existing
  from public.payment_orders po
  left join public.promotions pr on pr.id = po.promotion_id
  where po.user_id = v_uid
    and po.cycle = p_cycle
    and po.status = 'pending'
    and po.amount > 0
    and po.expires_at > now() + interval '60 seconds'
    and po.checkout_url is not null
    and po.qr_code is not null
    and (
      (v_code is not null and pr.code is not null and pg_catalog.lower(pr.code) = pg_catalog.lower(v_code))
      or (v_code is null and (po.promotion_id is null or pr.code is null))
    )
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

commit;

notify pgrst, 'reload schema';
