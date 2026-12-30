-- ============================================================================
-- Migration 202612300006: RPC xem danh sách người dùng đã dùng khuyến mại
-- ============================================================================
-- Chạy file này trong Supabase Dashboard -> SQL Editor để bật tab "Ai đã dùng"
-- trong /admin/promotions. Chỉ đọc metadata đơn hàng & username, không đọc hoá đơn.
-- ============================================================================

begin;

create index if not exists idx_payment_orders_promotion_id_created
  on public.payment_orders (promotion_id, created_at desc)
  where promotion_id is not null;

create or replace function public.admin_list_promotion_usages(
  p_promotion_id uuid,
  p_status text default 'all',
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
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(5, least(100, coalesce(p_page_size, 20)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
  v_summary jsonb;
begin
  perform v_admin_id;

  if p_promotion_id is null then
    raise exception 'PROMOTION_ID_REQUIRED';
  end if;

  select pg_catalog.jsonb_build_object(
    'paid_count', pg_catalog.count(*) filter (where po.status = 'paid')::int,
    'holding_count', pg_catalog.count(*) filter (where po.status in ('pending', 'review'))::int,
    'released_count', pg_catalog.count(*) filter (where po.status in ('cancelled', 'expired'))::int,
    'unique_users', pg_catalog.count(distinct po.user_id) filter (where po.status in ('paid', 'pending', 'review'))::int,
    'total_discount_paid', coalesce(sum(coalesce(po.discount_amount, 0)) filter (where po.status = 'paid'), 0)::bigint,
    'total_revenue_paid', coalesce(sum(po.amount) filter (where po.status = 'paid'), 0)::bigint
  )
  into v_summary
  from public.payment_orders po
  where po.promotion_id = p_promotion_id;

  with filtered as (
    select
      po.order_code,
      po.user_id,
      p.username,
      po.cycle,
      coalesce(po.list_amount, po.amount + coalesce(po.discount_amount, 0)) as list_amount,
      coalesce(po.discount_amount, 0) as discount_amount,
      po.amount,
      po.status,
      po.paid_at,
      po.created_at
    from public.payment_orders po
    left join public.profiles p on p.id = po.user_id
    where po.promotion_id = p_promotion_id
      and (
        p_status = 'all'
        or (p_status = 'paid' and po.status = 'paid')
        or (p_status = 'holding' and po.status in ('pending', 'review'))
        or (p_status = 'released' and po.status in ('cancelled', 'expired'))
        or po.status = p_status
      )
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
            'status', f.status,
            'paid_at', f.paid_at,
            'created_at', f.created_at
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
    'summary', coalesce(
      v_summary,
      pg_catalog.jsonb_build_object(
        'paid_count', 0,
        'holding_count', 0,
        'released_count', 0,
        'unique_users', 0,
        'total_discount_paid', 0,
        'total_revenue_paid', 0
      )
    ),
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_list_promotion_usages(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_promotion_usages(uuid, text, int, int) to authenticated;

commit;

notify pgrst, 'reload schema';
