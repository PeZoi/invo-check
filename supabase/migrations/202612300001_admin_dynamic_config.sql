-- ============================================================================
-- Migration 202612300001: Admin & Cấu hình động (admins, plans, prices,
-- promotions, app_settings, audit_log, cms_documents, security_events)
-- ============================================================================
-- LƯU Ý TRIỂN KHAI:
-- 1. Sao lưu database trước khi chạy migration này.
-- 2. Sau khi chạy xong, tạo admin đầu tiên bằng câu lệnh SQL:
--    insert into public.admins (user_id)
--    select id from public.profiles where username = '<username_admin>'
--    on conflict do nothing;
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Bảng admins (nguồn sự thật duy nhất cho quyền quản trị)
-- ----------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Di chuyển các tài khoản đã từng gắn profiles.is_admin = true sang bảng admins
insert into public.admins (user_id)
select p.id
from public.profiles p
where p.is_admin = true
on conflict (user_id) do nothing;

-- ----------------------------------------------------------------------------
-- 2. Bảng plans (hạn mức & tính năng động cho gói Free / Pro)
-- ----------------------------------------------------------------------------
create table if not exists public.plans (
  code text primary key,
  name text not null,
  invoice_limit int check (invoice_limit is null or invoice_limit >= 0),
  reconcile_limit int check (reconcile_limit is null or reconcile_limit >= 0),
  history_months int check (history_months is null or history_months >= 0),
  features jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.plans (code, name, invoice_limit, reconcile_limit, history_months, features)
values
  (
    'free',
    'Gói Free',
    30,
    2,
    2,
    jsonb_build_object(
      'view_table', false,
      'raw_sheet', false,
      'custom_export', false,
      'search_sheets', false,
      'edit_invoice_identity', false
    )
  ),
  (
    'pro',
    'Gói Pro',
    null,
    null,
    null,
    jsonb_build_object(
      'view_table', true,
      'raw_sheet', true,
      'custom_export', true,
      'search_sheets', true,
      'edit_invoice_identity', true
    )
  )
on conflict (code) do nothing;

-- ----------------------------------------------------------------------------
-- 3. Bảng prices (lịch sử & hẹn giờ giá — chỉ chèn dòng mới, không sửa dòng đã hiệu lực)
-- ----------------------------------------------------------------------------
create table if not exists public.prices (
  id uuid primary key default gen_random_uuid(),
  plan_code text not null references public.plans(code) on delete restrict,
  cycle text not null check (cycle in ('month', 'year')),
  amount bigint not null check (amount >= 0),
  active_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists prices_plan_cycle_active_idx
  on public.prices (plan_code, cycle, active_from desc);

-- Seed giá Pro mặc định nếu bảng chưa có dữ liệu
insert into public.prices (plan_code, cycle, amount, active_from)
select 'pro', 'month', 79000, now()
where not exists (
  select 1 from public.prices where plan_code = 'pro' and cycle = 'month'
);

insert into public.prices (plan_code, cycle, amount, active_from)
select 'pro', 'year', 790000, now()
where not exists (
  select 1 from public.prices where plan_code = 'pro' and cycle = 'year'
);

-- Chặn sửa dòng giá đã tồn tại và chặn xoá dòng giá đã từng có hiệu lực
create or replace function public.guard_prices_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'PRICES_ARE_APPEND_ONLY';
  end if;
  if tg_op = 'DELETE' and old.active_from <= now() then
    raise exception 'CANNOT_DELETE_ACTIVE_OR_PAST_PRICE';
  end if;
  return old;
end;
$$;

revoke all on function public.guard_prices_immutable() from public, anon, authenticated;

drop trigger if exists trg_guard_prices_immutable on public.prices;
create trigger trg_guard_prices_immutable
  before update or delete on public.prices
  for each row execute function public.guard_prices_immutable();

-- ----------------------------------------------------------------------------
-- 4. Bảng promotions (chương trình khuyến mại & mã giảm giá)
-- ----------------------------------------------------------------------------
create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  kind text not null check (kind in ('percent', 'amount')),
  value bigint not null check (value > 0),
  cycles text[] not null check (pg_catalog.array_length(cycles, 1) > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  max_uses int check (max_uses is null or max_uses > 0),
  per_user int not null default 1 check (per_user > 0),
  used int not null default 0 check (used >= 0),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index if not exists promotions_code_lower_uniq
  on public.promotions (pg_catalog.lower(code))
  where code is not null;

create index if not exists promotions_active_window_idx
  on public.promotions (enabled, starts_at, ends_at);

drop trigger if exists trg_touch_promotions_updated_at on public.promotions;
create trigger trg_touch_promotions_updated_at
  before update on public.promotions
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Bảng app_settings (cấu hình hệ thống — cấm lưu mật khẩu/khoá bí mật)
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.guard_app_settings_no_secrets()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_catalog.lower(new.key) ~ '(secret|password|passwd|private_key|api_key|checksum|token)' then
    raise exception 'SECRETS_NOT_ALLOWED_IN_APP_SETTINGS';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_app_settings_no_secrets() from public, anon, authenticated;

drop trigger if exists trg_guard_app_settings_no_secrets on public.app_settings;
create trigger trg_guard_app_settings_no_secrets
  before insert or update on public.app_settings
  for each row execute function public.guard_app_settings_no_secrets();

insert into public.app_settings (key, value, is_public)
values
  ('max_free_accounts_per_device', '3'::jsonb, true),
  ('allow_signups', 'true'::jsonb, true),
  ('maintenance_mode', '{"enabled": false, "message": ""}'::jsonb, true),
  ('top_announcement', '{"enabled": false, "text": "", "href": "", "tone": "info"}'::jsonb, true),
  ('payment_order_ttl_minutes', '15'::jsonb, true),
  ('max_auth_emails_per_hour', '5'::jsonb, false),
  ('max_discount_percent', '50'::jsonb, false),
  ('current_terms_version', '"2026-12-29"'::jsonb, true),
  ('plan_change_notice', '{"enabled": false, "title": "", "body": "", "effective_at": null}'::jsonb, true)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 6. Bảng audit_log (nhật ký mọi thay đổi của admin — chỉ đọc & chèn mới)
-- ----------------------------------------------------------------------------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  action text not null,
  target text,
  before jsonb,
  after jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);
create index if not exists audit_log_admin_id_idx on public.audit_log (admin_id, created_at desc);
create index if not exists audit_log_action_idx on public.audit_log (action, created_at desc);

create or replace function public.guard_audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'AUDIT_LOG_IS_APPEND_ONLY';
end;
$$;

revoke all on function public.guard_audit_log_append_only() from public, anon, authenticated;

drop trigger if exists trg_guard_audit_log_append_only on public.audit_log;
create trigger trg_guard_audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function public.guard_audit_log_append_only();

-- ----------------------------------------------------------------------------
-- 7. Bảng phụ trợ nền tảng cho Giai đoạn 2 (cms_documents & security_events)
-- ----------------------------------------------------------------------------
create table if not exists public.cms_documents (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug in ('faq', 'terms', 'privacy', 'security')),
  version text not null,
  status text not null check (status in ('draft', 'published', 'archived')),
  title text not null,
  content jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cms_documents_slug_status_idx
  on public.cms_documents (slug, status, updated_at desc);

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  event_type text not null check (
    event_type in (
      'signin_failed',
      'device_limit_hit',
      'invoice_claim_rejected',
      'email_sent',
      'webhook_error'
    )
  ),
  actor_ref text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists security_events_type_created_idx
  on public.security_events (event_type, created_at desc);

-- ----------------------------------------------------------------------------
-- 8. Mở rộng các bảng hiện có
-- ----------------------------------------------------------------------------
alter table public.payment_orders
  add column if not exists list_amount bigint,
  add column if not exists discount_amount bigint not null default 0,
  add column if not exists promotion_id uuid references public.promotions(id) on delete set null,
  add column if not exists promotion_reserved boolean not null default false,
  add column if not exists refunded_amount bigint not null default 0,
  add column if not exists refunded_at timestamptz,
  add column if not exists admin_note text;

-- Điền list_amount cho các đơn cũ nếu đang null
update public.payment_orders
set list_amount = amount + coalesce(discount_amount, 0)
where list_amount is null;

-- Nới ràng buộc amount > 0 thành amount >= 0 để hỗ trợ đơn 0đ
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'payment_orders'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%amount > 0%'
  loop
    execute format('alter table public.payment_orders drop constraint %I', v_con);
  end loop;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'payment_orders_amount_non_negative'
  ) then
    alter table public.payment_orders
      add constraint payment_orders_amount_non_negative check (amount >= 0);
  end if;
end;
$$;

create index if not exists payment_orders_promotion_idx
  on public.payment_orders (promotion_id, user_id, status)
  where promotion_id is not null;

create index if not exists payment_orders_status_created_idx
  on public.payment_orders (status, created_at desc);

alter table public.usage_counters
  add column if not exists bonus_invoices int not null default 0 check (bonus_invoices >= 0),
  add column if not exists bonus_reconciliations int not null default 0 check (bonus_reconciliations >= 0);

alter table public.profiles
  add column if not exists locked_at timestamptz,
  add column if not exists lock_reason text,
  add column if not exists last_active_at timestamptz;

alter table public.subscriptions
  add column if not exists features_snapshot jsonb;

-- Chặn client tự mở khoá hoặc sửa lock_reason/locked_at/last_active_at trên profiles
create or replace function public.guard_profiles_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     or coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '') = 'authenticated' then
    if new.id is distinct from old.id then
      raise exception 'IMMUTABLE_PROFILE_ID';
    end if;
    if new.username is distinct from old.username then
      raise exception 'IMMUTABLE_PROFILE_USERNAME';
    end if;
    if new.recovery_hash is distinct from old.recovery_hash then
      raise exception 'IMMUTABLE_PROFILE_RECOVERY_HASH';
    end if;
    if new.is_admin is distinct from old.is_admin then
      raise exception 'IMMUTABLE_PROFILE_IS_ADMIN';
    end if;
    if new.locked_at is distinct from old.locked_at
       or new.lock_reason is distinct from old.lock_reason then
      raise exception 'IMMUTABLE_PROFILE_LOCK_STATUS';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_profiles_update() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. Bật RLS & thu hồi quyền mặc định cho toàn bộ bảng mới
-- ----------------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.plans enable row level security;
alter table public.prices enable row level security;
alter table public.promotions enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_log enable row level security;
alter table public.cms_documents enable row level security;
alter table public.security_events enable row level security;

revoke all on table
  public.admins,
  public.plans,
  public.prices,
  public.promotions,
  public.app_settings,
  public.audit_log,
  public.cms_documents,
  public.security_events
from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. Hàm trợ giúp kiểm tra admin & đọc cấu hình công khai
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admins a
    where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated, service_role;

create or replace function public.is_my_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin();
$$;

revoke all on function public.is_my_admin() from public, anon, authenticated;
grant execute on function public.is_my_admin() to authenticated;

-- Đọc số tháng lịch sử của gói Free (null = không giới hạn)
create or replace function public.free_history_months()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select p.history_months
  from public.plans p
  where p.code = 'free'
  limit 1;
$$;

revoke all on function public.free_history_months() from public, anon, authenticated;
grant execute on function public.free_history_months() to authenticated, service_role;

-- Lấy quyền lợi features hiệu lực của người dùng hiện tại (Pro giữ features_snapshot đã mua)
create or replace function public.get_my_effective_features()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub_features jsonb;
  v_plan_features jsonb;
begin
  if v_uid is null then
    select features into v_plan_features from public.plans where code = 'free';
    return coalesce(v_plan_features, '{}'::jsonb);
  end if;

  select s.features_snapshot into v_sub_features
  from public.subscriptions s
  where s.user_id = v_uid
    and now() >= s.starts_at
    and now() < s.ends_at
  order by s.ends_at desc
  limit 1;

  if found then
    if v_sub_features is not null then
      return v_sub_features;
    end if;
    select features into v_plan_features from public.plans where code = 'pro';
    return coalesce(v_plan_features, '{}'::jsonb);
  end if;

  select features into v_plan_features from public.plans where code = 'free';
  return coalesce(v_plan_features, '{}'::jsonb);
end;
$$;

revoke all on function public.get_my_effective_features() from public, anon, authenticated;
grant execute on function public.get_my_effective_features() to authenticated, service_role;

-- Đọc toàn bộ cấu hình công khai (gói, giá hiện hành, khuyến mại tự áp dụng tốt nhất, app_settings công khai)
create or replace function public.get_public_runtime_config()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_free public.plans%rowtype;
  v_pro public.plans%rowtype;
  v_month_price bigint;
  v_year_price bigint;
  v_settings jsonb;
  v_max_discount int;
  v_month_promo jsonb;
  v_year_promo jsonb;
begin
  select * into v_free from public.plans where code = 'free';
  select * into v_pro from public.plans where code = 'pro';

  select pr.amount into v_month_price
  from public.prices pr
  where pr.plan_code = 'pro' and pr.cycle = 'month' and pr.active_from <= now()
  order by pr.active_from desc, pr.created_at desc
  limit 1;

  select pr.amount into v_year_price
  from public.prices pr
  where pr.plan_code = 'pro' and pr.cycle = 'year' and pr.active_from <= now()
  order by pr.active_from desc, pr.created_at desc
  limit 1;

  select coalesce(
    pg_catalog.jsonb_object_agg(s.key, s.value),
    '{}'::jsonb
  )
  into v_settings
  from public.app_settings s
  where s.is_public = true;

  select coalesce((s.value #>> '{}')::int, 50)
  into v_max_discount
  from public.app_settings s
  where s.key = 'max_discount_percent';
  v_max_discount := coalesce(v_max_discount, 50);

  -- Tìm 1 khuyến mại tự áp dụng (code is null) tốt nhất cho từng chu kỳ
  select pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'kind', p.kind,
    'value', p.value,
    'starts_at', p.starts_at,
    'ends_at', p.ends_at,
    'max_uses', p.max_uses,
    'used', p.used,
    'remaining_uses', case when p.max_uses is null then null else greatest(0, p.max_uses - p.used) end,
    'discount_amount', coalesce(v_month_price, 0) - (pg_catalog.floor(greatest(0, coalesce(v_month_price, 0) - p.calc_discount) / 1000.0)::bigint * 1000),
    'final_amount', pg_catalog.floor(greatest(0, coalesce(v_month_price, 0) - p.calc_discount) / 1000.0)::bigint * 1000
  )
  into v_month_promo
  from (
    select
      pr.*,
      least(
        case
          when pr.kind = 'percent' then pg_catalog.floor(coalesce(v_month_price, 0) * pr.value / 100.0)::bigint
          else pr.value
        end,
        pg_catalog.floor(coalesce(v_month_price, 0) * v_max_discount / 100.0)::bigint
      ) as calc_discount
    from public.promotions pr
    where pr.enabled = true
      and pr.code is null
      and 'month' = any(pr.cycles)
      and pr.starts_at <= now()
      and pr.ends_at > now()
      and (pr.max_uses is null or pr.used < pr.max_uses)
  ) p
  where p.calc_discount > 0
  order by p.calc_discount desc, p.ends_at asc
  limit 1;

  select pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'kind', p.kind,
    'value', p.value,
    'starts_at', p.starts_at,
    'ends_at', p.ends_at,
    'max_uses', p.max_uses,
    'used', p.used,
    'remaining_uses', case when p.max_uses is null then null else greatest(0, p.max_uses - p.used) end,
    'discount_amount', coalesce(v_year_price, 0) - (pg_catalog.floor(greatest(0, coalesce(v_year_price, 0) - p.calc_discount) / 1000.0)::bigint * 1000),
    'final_amount', pg_catalog.floor(greatest(0, coalesce(v_year_price, 0) - p.calc_discount) / 1000.0)::bigint * 1000
  )
  into v_year_promo
  from (
    select
      pr.*,
      least(
        case
          when pr.kind = 'percent' then pg_catalog.floor(coalesce(v_year_price, 0) * pr.value / 100.0)::bigint
          else pr.value
        end,
        pg_catalog.floor(coalesce(v_year_price, 0) * v_max_discount / 100.0)::bigint
      ) as calc_discount
    from public.promotions pr
    where pr.enabled = true
      and pr.code is null
      and 'year' = any(pr.cycles)
      and pr.starts_at <= now()
      and pr.ends_at > now()
      and (pr.max_uses is null or pr.used < pr.max_uses)
  ) p
  where p.calc_discount > 0
  order by p.calc_discount desc, p.ends_at asc
  limit 1;

  return pg_catalog.jsonb_build_object(
    'plans', pg_catalog.jsonb_build_object(
      'free', pg_catalog.jsonb_build_object(
        'code', v_free.code,
        'name', v_free.name,
        'invoice_limit', v_free.invoice_limit,
        'reconcile_limit', v_free.reconcile_limit,
        'history_months', v_free.history_months,
        'features', v_free.features,
        'updated_at', v_free.updated_at
      ),
      'pro', pg_catalog.jsonb_build_object(
        'code', v_pro.code,
        'name', v_pro.name,
        'invoice_limit', v_pro.invoice_limit,
        'reconcile_limit', v_pro.reconcile_limit,
        'history_months', v_pro.history_months,
        'features', v_pro.features,
        'updated_at', v_pro.updated_at
      )
    ),
    'prices', pg_catalog.jsonb_build_object(
      'month', coalesce(v_month_price, 0),
      'year', coalesce(v_year_price, 0)
    ),
    'auto_promotions', pg_catalog.jsonb_build_object(
      'month', v_month_promo,
      'year', v_year_promo
    ),
    'settings', v_settings
  );
end;
$$;

revoke all on function public.get_public_runtime_config() from public, anon, authenticated;
grant execute on function public.get_public_runtime_config() to anon, authenticated;
