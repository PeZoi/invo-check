-- ============================================================================
-- Migration 0005: Bảng rate_limits chỉ máy chủ (chống brute-force & spam email)
-- ============================================================================

create table public.rate_limits (
  bucket text primary key,
  count int not null default 0 check (count >= 0),
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

-- Hàm nguyên tử kiểm tra và tăng bộ đếm giới hạn tốc độ theo cửa sổ thời gian cố định
create or replace function public.consume_rate_limit(
  p_bucket text,
  p_limit int,
  p_window_seconds int
)
returns table (
  allowed boolean,
  remaining int,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_new_reset timestamptz := v_now + pg_catalog.make_interval(secs => p_window_seconds);
  v_count int;
  v_reset timestamptz;
begin
  if pg_catalog.btrim(coalesce(p_bucket, '')) = '' or p_limit <= 0 or p_window_seconds <= 0 then
    raise exception 'INVALID_RATE_LIMIT_ARGS';
  end if;

  insert into public.rate_limits (bucket, count, reset_at)
  values (p_bucket, 1, v_new_reset)
  on conflict (bucket) do update
    set
      count = case
        when public.rate_limits.reset_at <= v_now then 1
        when public.rate_limits.count < p_limit then public.rate_limits.count + 1
        else public.rate_limits.count + 1
      end,
      reset_at = case
        when public.rate_limits.reset_at <= v_now then v_new_reset
        else public.rate_limits.reset_at
      end
  returning public.rate_limits.count, public.rate_limits.reset_at
  into v_count, v_reset;

  return query
  select
    (v_count <= p_limit),
    greatest(0, p_limit - v_count),
    v_reset;
end;
$$;

revoke all on function public.consume_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, int, int) to service_role;
