-- >>> 202612300001_admin_dynamic_config.sql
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


-- >>> 202612300002_dynamic_limits_and_pricing_rpc.sql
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


-- >>> 202612300003_admin_rpc_functions.sql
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


-- >>> 202612300004_admin_phase2_rpc.sql
-- ============================================================================
-- Migration 202612300004: RPC Quản trị Giai đoạn 2
-- (Khuyến mại, Nội dung CMS, Bảo mật, Cài đặt hệ thống, Danh sách Admin, Nhật ký)
-- ============================================================================
-- Chạy file này trong Supabase Dashboard -> SQL Editor sau khi đã chạy Giai đoạn 1.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 0. Ghi nhận sự kiện bảo mật nhẹ (không bao giờ lưu nội dung hoá đơn hay mật khẩu)
-- ----------------------------------------------------------------------------
create or replace function public.record_security_event(
  p_event_type text,
  p_actor_ref text default null,
  p_meta jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event_type not in (
    'signin_failed',
    'device_limit_hit',
    'invoice_claim_rejected',
    'email_sent',
    'webhook_error'
  ) then
    return;
  end if;

  insert into public.security_events (event_type, actor_ref, meta)
  values (
    p_event_type,
    nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_actor_ref, '')), 120), ''),
    coalesce(p_meta, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.record_security_event(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_security_event(text, text, jsonb) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. KHUYẾN MẠI (/admin/promotions)
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_promotions(
  p_search text default null,
  p_state text default 'all',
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
  v_max_discount int := 50;
begin
  perform v_admin_id;

  select coalesce((value #>> '{}')::int, 50) into v_max_discount
  from public.app_settings
  where key = 'max_discount_percent';
  v_max_discount := coalesce(v_max_discount, 50);

  with promo_base as (
    select
      pr.*,
      case
        when pr.ends_at <= now() then 'ended'
        when pr.starts_at > now() then 'upcoming'
        when pr.enabled = true then 'running'
        else 'disabled'
      end as computed_state
    from public.promotions pr
  ),
  filtered as (
    select *
    from promo_base pb
    where (
        v_search is null
        or pg_catalog.lower(pb.name) like '%' || v_search || '%'
        or pg_catalog.lower(coalesce(pb.code, '')) like '%' || v_search || '%'
      )
      and (
        p_state = 'all'
        or pb.computed_state = p_state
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
            'code', f.code,
            'name', f.name,
            'kind', f.kind,
            'value', f.value,
            'cycles', f.cycles,
            'starts_at', f.starts_at,
            'ends_at', f.ends_at,
            'max_uses', f.max_uses,
            'per_user', f.per_user,
            'used', f.used,
            'enabled', f.enabled,
            'state', f.computed_state,
            'created_at', f.created_at,
            'updated_at', f.updated_at
          ) as row_json
          from filtered f
          order by
            case f.computed_state
              when 'running' then 0
              when 'upcoming' then 1
              when 'disabled' then 2
              else 3
            end asc,
            f.starts_at desc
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
    'page_size', v_size,
    'max_discount_percent', v_max_discount
  );
end;
$$;

revoke all on function public.admin_list_promotions(text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_promotions(text, text, int, int) to authenticated;

create or replace function public.admin_upsert_promotion(
  p_id uuid,
  p_code text,
  p_name text,
  p_kind text,
  p_value bigint,
  p_cycles text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_max_uses int,
  p_per_user int,
  p_enabled boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_clean_code text := nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_code, ''))), '');
  v_clean_name text := nullif(pg_catalog.btrim(coalesce(p_name, '')), '');
  v_max_discount int := 50;
  v_old public.promotions%rowtype;
  v_saved public.promotions%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;
  if v_clean_name is null then
    raise exception 'INVALID_PROMO_NAME';
  end if;
  if p_kind not in ('percent', 'amount') then
    raise exception 'INVALID_PROMO_KIND';
  end if;
  if p_value is null or p_value <= 0 then
    raise exception 'INVALID_PROMO_VALUE';
  end if;
  if p_cycles is null or pg_catalog.array_length(p_cycles, 1) is null then
    raise exception 'INVALID_PROMO_CYCLES';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'INVALID_PROMO_WINDOW';
  end if;

  select coalesce((value #>> '{}')::int, 50) into v_max_discount
  from public.app_settings
  where key = 'max_discount_percent';
  v_max_discount := least(100, greatest(0, coalesce(v_max_discount, 50)));

  if p_kind = 'percent' and p_value > v_max_discount then
    raise exception 'DISCOUNT_EXCEEDS_CAP';
  end if;

  if p_id is null then
    insert into public.promotions (
      code, name, kind, value, cycles, starts_at, ends_at,
      max_uses, per_user, enabled
    )
    values (
      v_clean_code, v_clean_name, p_kind, p_value, p_cycles,
      p_starts_at, p_ends_at, p_max_uses, greatest(1, coalesce(p_per_user, 1)),
      coalesce(p_enabled, false)
    )
    returning * into v_saved;

    perform public._write_audit_log(
      v_admin_id,
      'promotion.create',
      coalesce(v_saved.code, 'AUTO') || ' (' || v_saved.id::text || ')',
      null,
      to_jsonb(v_saved),
      p_reason
    );
  else
    select * into v_old from public.promotions where id = p_id for update;
    if not found then
      raise exception 'PROMOTION_NOT_FOUND';
    end if;

    update public.promotions
    set
      code = v_clean_code,
      name = v_clean_name,
      kind = p_kind,
      value = p_value,
      cycles = p_cycles,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      max_uses = p_max_uses,
      per_user = greatest(1, coalesce(p_per_user, 1)),
      enabled = coalesce(p_enabled, false)
    where id = p_id
    returning * into v_saved;

    perform public._write_audit_log(
      v_admin_id,
      'promotion.update',
      coalesce(v_saved.code, 'AUTO') || ' (' || v_saved.id::text || ')',
      to_jsonb(v_old),
      to_jsonb(v_saved),
      p_reason
    );
  end if;

  return to_jsonb(v_saved);
end;
$$;

revoke all on function public.admin_upsert_promotion(uuid, text, text, text, bigint, text[], timestamptz, timestamptz, int, int, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_upsert_promotion(uuid, text, text, text, bigint, text[], timestamptz, timestamptz, int, int, boolean, text) to authenticated;

create or replace function public.admin_toggle_promotion(
  p_id uuid,
  p_enabled boolean,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_old public.promotions%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_old from public.promotions where id = p_id for update;
  if not found then
    raise exception 'PROMOTION_NOT_FOUND';
  end if;

  update public.promotions
  set enabled = p_enabled
  where id = p_id;

  perform public._write_audit_log(
    v_admin_id,
    case when p_enabled then 'promotion.enable' else 'promotion.disable' end,
    coalesce(v_old.code, 'AUTO') || ' (' || v_old.id::text || ')',
    pg_catalog.jsonb_build_object('enabled', v_old.enabled),
    pg_catalog.jsonb_build_object('enabled', p_enabled),
    p_reason
  );

  return p_enabled;
end;
$$;

revoke all on function public.admin_toggle_promotion(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_toggle_promotion(uuid, boolean, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. NỘI DUNG CMS (/admin/content) & Đọc công khai bản đã công bố
-- ----------------------------------------------------------------------------
create or replace function public.get_published_cms_document(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', d.id,
    'slug', d.slug,
    'version', d.version,
    'title', d.title,
    'content', d.content,
    'published_at', d.published_at,
    'updated_at', d.updated_at
  )
  from public.cms_documents d
  where d.slug = p_slug
    and d.status = 'published'
  order by d.published_at desc nulls last, d.updated_at desc
  limit 1;
$$;

revoke all on function public.get_published_cms_document(text) from public, anon, authenticated;
grant execute on function public.get_published_cms_document(text) to anon, authenticated;

create or replace function public.admin_list_cms_documents()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_docs jsonb;
  v_announcement jsonb;
  v_plan_notice jsonb;
begin
  perform v_admin_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', d.id,
        'slug', d.slug,
        'version', d.version,
        'status', d.status,
        'title', d.title,
        'content', d.content,
        'published_at', d.published_at,
        'updated_by_username', p.username,
        'created_at', d.created_at,
        'updated_at', d.updated_at
      )
      order by d.slug asc,
        case d.status when 'draft' then 0 when 'published' then 1 else 2 end asc,
        d.updated_at desc
    ),
    '[]'::jsonb
  )
  into v_docs
  from public.cms_documents d
  left join public.profiles p on p.id = d.updated_by;

  select value into v_announcement from public.app_settings where key = 'top_announcement';
  select value into v_plan_notice from public.app_settings where key = 'plan_change_notice';

  return pg_catalog.jsonb_build_object(
    'documents', v_docs,
    'top_announcement', coalesce(v_announcement, '{"enabled":false,"text":"","href":"","tone":"info"}'::jsonb),
    'plan_change_notice', coalesce(v_plan_notice, '{"enabled":false,"title":"","body":"","effective_at":null}'::jsonb)
  );
end;
$$;

revoke all on function public.admin_list_cms_documents() from public, anon, authenticated;
grant execute on function public.admin_list_cms_documents() to authenticated;

create or replace function public.admin_save_cms_draft(
  p_slug text,
  p_version text,
  p_title text,
  p_content jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_existing public.cms_documents%rowtype;
  v_saved public.cms_documents%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;
  if p_slug not in ('faq', 'terms', 'privacy', 'security') then
    raise exception 'INVALID_CMS_SLUG';
  end if;

  select * into v_existing
  from public.cms_documents
  where slug = p_slug and status = 'draft'
  order by updated_at desc
  limit 1
  for update;

  if found then
    update public.cms_documents
    set
      version = coalesce(nullif(pg_catalog.btrim(p_version), ''), v_existing.version),
      title = coalesce(nullif(pg_catalog.btrim(p_title), ''), v_existing.title),
      content = coalesce(p_content, '{}'::jsonb),
      updated_by = v_admin_id,
      updated_at = now()
    where id = v_existing.id
    returning * into v_saved;

    perform public._write_audit_log(
      v_admin_id, 'content.save_draft', p_slug || '@' || v_saved.version,
      pg_catalog.jsonb_build_object('version', v_existing.version, 'title', v_existing.title),
      pg_catalog.jsonb_build_object('version', v_saved.version, 'title', v_saved.title),
      p_reason
    );
  else
    insert into public.cms_documents (slug, version, status, title, content, updated_by)
    values (
      p_slug,
      coalesce(nullif(pg_catalog.btrim(p_version), ''), to_char(now(), 'YYYY-MM-DD')),
      'draft',
      coalesce(nullif(pg_catalog.btrim(p_title), ''), p_slug),
      coalesce(p_content, '{}'::jsonb),
      v_admin_id
    )
    returning * into v_saved;

    perform public._write_audit_log(
      v_admin_id, 'content.create_draft', p_slug || '@' || v_saved.version,
      null,
      pg_catalog.jsonb_build_object('version', v_saved.version, 'title', v_saved.title),
      p_reason
    );
  end if;

  return to_jsonb(v_saved);
end;
$$;

revoke all on function public.admin_save_cms_draft(text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_save_cms_draft(text, text, text, jsonb, text) to authenticated;

create or replace function public.admin_publish_cms_document(
  p_doc_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_doc public.cms_documents%rowtype;
  v_old_pub public.cms_documents%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_doc from public.cms_documents where id = p_doc_id for update;
  if not found then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;

  select * into v_old_pub
  from public.cms_documents
  where slug = v_doc.slug and status = 'published'
  order by published_at desc nulls last
  limit 1;

  update public.cms_documents
  set status = 'archived', updated_at = now()
  where slug = v_doc.slug and status = 'published' and id <> v_doc.id;

  update public.cms_documents
  set
    status = 'published',
    published_at = now(),
    updated_by = v_admin_id,
    updated_at = now()
  where id = v_doc.id
  returning * into v_doc;

  -- Nếu công bố Điều khoản hoặc Chính sách dữ liệu -> tự cập nhật current_terms_version
  if v_doc.slug in ('terms', 'privacy') then
    insert into public.app_settings (key, value, is_public)
    values ('current_terms_version', to_jsonb(v_doc.version), true)
    on conflict (key) do update
      set value = excluded.value, is_public = true, updated_at = now();
  end if;

  perform public._write_audit_log(
    v_admin_id,
    'content.publish',
    v_doc.slug || '@' || v_doc.version,
    case when v_old_pub.id is not null then pg_catalog.jsonb_build_object('published_version', v_old_pub.version) else null end,
    pg_catalog.jsonb_build_object('published_version', v_doc.version, 'title', v_doc.title),
    p_reason
  );

  return to_jsonb(v_doc);
end;
$$;

revoke all on function public.admin_publish_cms_document(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_publish_cms_document(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. BẢO MẬT (/admin/security)
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_security_overview(
  p_tab text default 'devices',
  p_search text default null,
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
  v_max_per_device int := 3;
  v_total int := 0;
  v_rows jsonb := '[]'::jsonb;

  v_stat_devices_hit int := 0;
  v_stat_claims_total int := 0;
  v_stat_signin_failed_7d int := 0;
  v_stat_emails_7d int := 0;
begin
  perform v_admin_id;

  select coalesce((value #>> '{}')::int, 3) into v_max_per_device
  from public.app_settings where key = 'max_free_accounts_per_device';
  v_max_per_device := coalesce(v_max_per_device, 3);

  select pg_catalog.count(*)::int into v_stat_devices_hit
  from (
    select da.device_id
    from public.device_accounts da
    group by da.device_id
    having pg_catalog.count(*) filter (where da.granted_free) >= v_max_per_device
       or pg_catalog.count(*) filter (where not da.granted_free) > 0
  ) t;

  select pg_catalog.count(*)::int into v_stat_claims_total from public.invoice_claims;

  select
    pg_catalog.count(*) filter (where event_type = 'signin_failed' and created_at >= now() - interval '7 days')::int,
    pg_catalog.count(*) filter (where event_type = 'email_sent' and created_at >= now() - interval '7 days')::int
  into v_stat_signin_failed_7d, v_stat_emails_7d
  from public.security_events;

  if p_tab = 'devices' then
    with dev_base as (
      select
        d.id as device_id,
        pg_catalog.left(coalesce(d.cookie_hash, d.visitor_id, d.id::text), 16) as short_hash,
        d.created_at,
        pg_catalog.count(distinct da.user_id)::int as total_accounts,
        pg_catalog.count(distinct da.user_id) filter (where da.granted_free)::int as granted_accounts,
        pg_catalog.count(distinct da.user_id) filter (where not da.granted_free)::int as blocked_accounts,
        coalesce((
          select pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'user_id', da2.user_id,
              'username', coalesce(p.username, 'đã xoá'),
              'granted_free', da2.granted_free,
              'current_free_granted', coalesce(uc.free_granted, false),
              'created_at', da2.created_at
            )
            order by da2.created_at asc
          )
          from public.device_accounts da2
          left join public.profiles p on p.id = da2.user_id
          left join public.usage_counters uc on uc.user_id = da2.user_id
          where da2.device_id = d.id
        ), '[]'::jsonb) as accounts
      from public.devices d
      join public.device_accounts da on da.device_id = d.id
      group by d.id
      having pg_catalog.count(distinct da.user_id) filter (where da.granted_free) >= v_max_per_device
         or pg_catalog.count(distinct da.user_id) filter (where not da.granted_free) > 0
    ),
    filtered as (
      select * from dev_base db
      where v_search is null
        or db.device_id::text like '%' || v_search || '%'
        or pg_catalog.lower(db.accounts::text) like '%' || v_search || '%'
    )
    select
      (select pg_catalog.count(*)::int from filtered),
      coalesce(
        (
          select pg_catalog.jsonb_agg(to_jsonb(page_rows))
          from (
            select * from filtered
            order by blocked_accounts desc, granted_accounts desc, created_at desc
            limit v_size offset v_offset
          ) page_rows
        ),
        '[]'::jsonb
      )
    into v_total, v_rows;

  elsif p_tab = 'claims' then
    with claim_base as (
      select
        ic.claim_hash,
        ic.user_id,
        coalesce(p.username, 'đã xoá') as username,
        ic.created_at
      from public.invoice_claims ic
      left join public.profiles p on p.id = ic.user_id
    ),
    filtered as (
      select * from claim_base cb
      where v_search is null
        or pg_catalog.lower(cb.claim_hash) like '%' || v_search || '%'
        or pg_catalog.lower(cb.username) like '%' || v_search || '%'
        or cb.user_id::text = v_search
    )
    select
      (select pg_catalog.count(*)::int from filtered),
      coalesce(
        (
          select pg_catalog.jsonb_agg(to_jsonb(page_rows))
          from (
            select * from filtered
            order by created_at desc
            limit v_size offset v_offset
          ) page_rows
        ),
        '[]'::jsonb
      )
    into v_total, v_rows;

  else
    -- signin_failed, emails, invoice_claim_rejected
    with ev_base as (
      select
        se.id,
        se.event_type,
        se.actor_ref,
        se.meta,
        se.created_at
      from public.security_events se
      where (p_tab = 'signin_failed' and se.event_type = 'signin_failed')
         or (p_tab = 'emails' and se.event_type = 'email_sent')
         or (p_tab = 'claim_rejected' and se.event_type = 'invoice_claim_rejected')
    ),
    filtered as (
      select * from ev_base eb
      where v_search is null
        or pg_catalog.lower(coalesce(eb.actor_ref, '')) like '%' || v_search || '%'
        or pg_catalog.lower(eb.meta::text) like '%' || v_search || '%'
    )
    select
      (select pg_catalog.count(*)::int from filtered),
      coalesce(
        (
          select pg_catalog.jsonb_agg(to_jsonb(page_rows))
          from (
            select * from filtered
            order by created_at desc, id desc
            limit v_size offset v_offset
          ) page_rows
        ),
        '[]'::jsonb
      )
    into v_total, v_rows;
  end if;

  return pg_catalog.jsonb_build_object(
    'stats', pg_catalog.jsonb_build_object(
      'devices_hit', v_stat_devices_hit,
      'max_per_device', v_max_per_device,
      'claims_total', v_stat_claims_total,
      'signin_failed_7d', v_stat_signin_failed_7d,
      'emails_7d', v_stat_emails_7d
    ),
    'items', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

revoke all on function public.admin_get_security_overview(text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_get_security_overview(text, text, int, int) to authenticated;

create or replace function public.admin_remove_invoice_claim(
  p_claim_hash text,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_old public.invoice_claims%rowtype;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_old
  from public.invoice_claims
  where claim_hash = pg_catalog.btrim(coalesce(p_claim_hash, ''))
  for update;

  if not found then
    return false;
  end if;

  delete from public.invoice_claims where claim_hash = v_old.claim_hash;

  perform public._write_audit_log(
    v_admin_id,
    'security.remove_invoice_claim',
    pg_catalog.left(v_old.claim_hash, 16) || '...',
    pg_catalog.jsonb_build_object('claim_hash', v_old.claim_hash, 'user_id', v_old.user_id),
    null,
    p_reason
  );

  return true;
end;
$$;

revoke all on function public.admin_remove_invoice_claim(text, text) from public, anon, authenticated;
grant execute on function public.admin_remove_invoice_claim(text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. CÀI ĐẶT HỆ THỐNG & DANH SÁCH ADMIN (/admin/settings)
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_settings_and_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_settings jsonb;
  v_admins jsonb;
begin
  perform v_admin_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'key', s.key,
        'value', s.value,
        'is_public', s.is_public,
        'updated_at', s.updated_at
      )
      order by s.key asc
    ),
    '[]'::jsonb
  )
  into v_settings
  from public.app_settings s;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'user_id', a.user_id,
        'username', coalesce(p.username, '—'),
        'created_at', a.created_at
      )
      order by a.created_at asc
    ),
    '[]'::jsonb
  )
  into v_admins
  from public.admins a
  left join public.profiles p on p.id = a.user_id;

  return pg_catalog.jsonb_build_object(
    'settings', v_settings,
    'admins', v_admins,
    'current_admin_id', v_admin_id
  );
end;
$$;

revoke all on function public.admin_get_settings_and_admins() from public, anon, authenticated;
grant execute on function public.admin_get_settings_and_admins() to authenticated;

create or replace function public.admin_update_settings(
  p_entries jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_key text;
  v_val jsonb;
  v_is_public boolean;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  v_old_val jsonb;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;
  if p_entries is null or pg_catalog.jsonb_typeof(p_entries) <> 'object' then
    raise exception 'INVALID_SETTINGS_PAYLOAD';
  end if;

  for v_key, v_val in
    select key, value from pg_catalog.jsonb_each(p_entries)
  loop
    if v_key not in (
      'max_free_accounts_per_device',
      'allow_signups',
      'maintenance_mode',
      'top_announcement',
      'payment_order_ttl_minutes',
      'max_auth_emails_per_hour',
      'max_discount_percent',
      'current_terms_version',
      'plan_change_notice'
    ) then
      raise exception 'UNSUPPORTED_SETTING_KEY';
    end if;

    v_is_public := v_key in (
      'max_free_accounts_per_device',
      'allow_signups',
      'maintenance_mode',
      'top_announcement',
      'payment_order_ttl_minutes',
      'current_terms_version',
      'plan_change_notice'
    );

    select value into v_old_val from public.app_settings where key = v_key;

    insert into public.app_settings (key, value, is_public)
    values (v_key, v_val, v_is_public)
    on conflict (key) do update
      set value = excluded.value, is_public = excluded.is_public, updated_at = now();

    v_before := v_before || pg_catalog.jsonb_build_object(v_key, v_old_val);
    v_after := v_after || pg_catalog.jsonb_build_object(v_key, v_val);
  end loop;

  perform public._write_audit_log(
    v_admin_id,
    'settings.update',
    'app_settings',
    v_before,
    v_after,
    p_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_settings(jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_update_settings(jsonb, text) to authenticated;

create or replace function public.admin_add_admin(
  p_username text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_target_id uuid;
  v_target_username text;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select id, username into v_target_id, v_target_username
  from public.profiles
  where username = pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));

  if v_target_id is null then
    raise exception 'USER_NOT_FOUND';
  end if;

  if exists (select 1 from public.admins where user_id = v_target_id) then
    raise exception 'ALREADY_ADMIN';
  end if;

  insert into public.admins (user_id) values (v_target_id);

  perform public._write_audit_log(
    v_admin_id,
    'admin.add',
    v_target_username || ' (' || v_target_id::text || ')',
    pg_catalog.jsonb_build_object('is_admin', false),
    pg_catalog.jsonb_build_object('is_admin', true),
    p_reason
  );

  return pg_catalog.jsonb_build_object('user_id', v_target_id, 'username', v_target_username);
end;
$$;

revoke all on function public.admin_add_admin(text, text) from public, anon, authenticated;
grant execute on function public.admin_add_admin(text, text) to authenticated;

create or replace function public.admin_remove_admin(
  p_user_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := public._require_admin_uid();
  v_admin_count int;
  v_username text;
begin
  if nullif(pg_catalog.btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  if p_user_id = v_admin_id then
    raise exception 'CANNOT_REMOVE_SELF_ADMIN';
  end if;

  select pg_catalog.count(*)::int into v_admin_count from public.admins;
  if v_admin_count <= 1 then
    raise exception 'CANNOT_REMOVE_LAST_ADMIN';
  end if;

  if not exists (select 1 from public.admins where user_id = p_user_id) then
    return false;
  end if;

  select username into v_username from public.profiles where id = p_user_id;

  delete from public.admins where user_id = p_user_id;

  perform public._write_audit_log(
    v_admin_id,
    'admin.remove',
    coalesce(v_username, p_user_id::text) || ' (' || p_user_id::text || ')',
    pg_catalog.jsonb_build_object('is_admin', true),
    pg_catalog.jsonb_build_object('is_admin', false),
    p_reason
  );

  return true;
end;
$$;

revoke all on function public.admin_remove_admin(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_remove_admin(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Nâng cấp admin_list_audit_logs hỗ trợ lọc theo admin và khoảng ngày
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_audit_logs_v2(
  p_search text default null,
  p_action text default 'all',
  p_admin_username text default 'all',
  p_page int default 1,
  p_page_size int default 25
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
  v_size int := greatest(5, least(100, coalesce(p_page_size, 25)));
  v_offset int := (v_page - 1) * v_size;
  v_total int := 0;
  v_rows jsonb;
  v_actions jsonb;
  v_admins jsonb;
begin
  perform v_admin_id;

  select coalesce(pg_catalog.jsonb_agg(distinct action order by action asc), '[]'::jsonb)
    into v_actions
  from public.audit_log;

  select coalesce(
    pg_catalog.jsonb_agg(distinct coalesce(p.username, al.admin_id::text) order by coalesce(p.username, al.admin_id::text) asc),
    '[]'::jsonb
  )
  into v_admins
  from public.audit_log al
  left join public.profiles p on p.id = al.admin_id;

  with filtered as (
    select
      al.*,
      coalesce(p.username, al.admin_id::text) as admin_username
    from public.audit_log al
    left join public.profiles p on p.id = al.admin_id
    where (p_action = 'all' or al.action = p_action)
      and (p_admin_username = 'all' or coalesce(p.username, al.admin_id::text) = p_admin_username)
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
    'page_size', v_size,
    'available_actions', v_actions,
    'available_admins', v_admins
  );
end;
$$;

revoke all on function public.admin_list_audit_logs_v2(text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_list_audit_logs_v2(text, text, text, int, int) to authenticated;

commit;


-- >>> 202612300005_seed_cms_documents.sql
-- ============================================================================
-- Migration 202612300005: Seed nội dung mặc định 4 tài liệu công khai
-- (FAQ, Điều khoản sử dụng, Chính sách dữ liệu, Bảo mật hệ thống)
-- viết theo ngôn ngữ dễ hiểu, ít thuật ngữ kỹ thuật.
-- An toàn khi chạy nhiều lần: chỉ chèn nếu slug đó chưa có bản published.
-- ============================================================================

begin;

-- 1. FAQ (Câu hỏi thường gặp)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'faq',
  '2026-12-29',
  'published',
  'Câu hỏi thường gặp',
  jsonb_build_object(
    'items',
    jsonb_build_array(
      jsonb_build_object(
        'question', 'Dữ liệu hoá đơn được lưu ở đâu? Có lưu file PDF không?',
        'answer', 'Hệ thống chỉ lưu các thông tin chính của hoá đơn (số hoá đơn, ký hiệu, ngày lập, người mua, số tiền) và kết quả đối chiếu, tách riêng cho từng tài khoản nên người khác không thể xem được. File PDF được đọc ngay trên máy của bạn và không lưu lên máy chủ; file Excel của kế toán cũng không bị lưu lại cả bảng.'
      ),
      jsonb_build_object(
        'question', 'Đổi máy tính hoặc dùng ở văn phòng và ở nhà thì sao?',
        'answer', 'Bạn chỉ cần đăng nhập cùng một tài khoản InvoCheck trên máy mới là thấy đầy đủ hoá đơn, cài đặt và lịch sử đối chiếu. Bạn cũng có thể tải file Excel sao lưu (.xlsx) về máy bất cứ lúc nào.'
      ),
      jsonb_build_object(
        'question', 'Quên mật khẩu thì lấy lại bằng cách nào?',
        'answer', 'Bạn có thể thêm email khôi phục (không bắt buộc) trong mục Cài đặt và xác nhận bằng mã 6 số. Khi quên mật khẩu, bạn vào trang Quên mật khẩu để lấy lại ngay, hoặc gửi yêu cầu tại trang Hỗ trợ.'
      ),
      jsonb_build_object(
        'question', 'Lượt dùng miễn phí được tính như thế nào?',
        'answer', 'Lượt miễn phí tính trọn đời theo tài khoản (xoá hoá đơn không hoàn lại lượt; hoá đơn bị trùng sẽ tự bỏ qua và không mất lượt). Mỗi lần bạn đối chiếu với một file Excel hoặc một trang tính mới trong kỳ mới sẽ tính 1 lượt — còn việc lọc lại, đổi tên nhân viên, đổi Trước/Sau VAT hay mở xem lại kết quả cũ đều miễn phí.'
      ),
      jsonb_build_object(
        'question', 'Khi hết hạn gói Pro thì dữ liệu của tôi có bị mất không?',
        'answer', 'Không. Gói Pro không tự động trừ tiền hay gia hạn. Khi hết hạn, toàn bộ hoá đơn và lịch sử của bạn vẫn còn nguyên; bạn vẫn xem, tải file Excel và xoá bình thường, chỉ phần thêm mới hoặc đối chiếu mới sẽ quay về giới hạn gói miễn phí.'
      ),
      jsonb_build_object(
        'question', 'Chính sách hoàn tiền như thế nào?',
        'answer', 'Đang cập nhật. Nếu gặp sự cố như chuyển khoản nhầm số tiền hoặc đã thanh toán nhưng gói chưa kích hoạt, bạn hãy gửi yêu cầu ở mục Hỗ trợ thanh toán để được kiểm tra và xử lý ngay.'
      )
    )
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'faq' and status = 'published'
);

-- 2. Điều khoản sử dụng (/terms)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'terms',
  '2026-12-29',
  'published',
  'Điều khoản sử dụng',
  jsonb_build_object(
    'body',
    E'1. Giới thiệu dịch vụ & Đơn vị vận hành\n'
    || E'InvoCheck là ứng dụng web giúp bạn lưu danh sách hoá đơn từ file PDF và đối chiếu nhanh với bảng kê Excel của kế toán.\n'
    || E'- Đơn vị vận hành: Đang cập nhật\n'
    || E'- Địa chỉ trụ sở: Đang cập nhật\n'
    || E'- Mã số thuế / Giấy đăng ký kinh doanh: Đang cập nhật\n'
    || E'- Kênh liên hệ & hỗ trợ: Trung tâm hỗ trợ (/support)\n\n'
    || E'2. Kết quả chỉ mang tính hỗ trợ\n'
    || E'Khi đọc thông tin từ file PDF hoá đơn và so sánh với file Excel, đôi lúc vẫn có thể xảy ra nhầm lẫn do mẫu hoá đơn khác nhau, file bị scan mờ hoặc bảng Excel đổi vị trí cột. Vì vậy, kết quả trên InvoCheck giúp bạn rà soát nhanh hơn nhưng bạn vẫn cần kiểm tra lại trước khi chốt doanh số, làm báo cáo kế toán hoặc kê khai thuế.\n\n'
    || E'3. Tài khoản & Giới hạn dùng thử trên mỗi máy\n'
    || E'Bạn tự bảo quản mật khẩu và email khôi phục (nếu có) của tài khoản. Để gói miễn phí công bằng cho mọi người, mỗi máy tính chỉ được cấp một số lượng nhất định tài khoản có lượt dùng thử. Các tài khoản tạo thêm trên cùng máy vẫn dùng được bình thường khi nâng cấp gói Pro. Việc xoá tài khoản sẽ không hoàn lại lượt dùng thử trên máy.\n\n'
    || E'4. Trách nhiệm với dữ liệu bạn tải lên\n'
    || E'Bạn cam kết mình có quyền hợp pháp để sử dụng các file hoá đơn và bảng Excel đưa vào InvoCheck, đồng thời tự chịu trách nhiệm về tính chính xác của dữ liệu đó.\n\n'
    || E'5. Gói dịch vụ, thanh toán & hoàn tiền\n'
    || E'Hạn mức gói miễn phí và giá gói Pro được niêm yết công khai tại trang Bảng giá (/pricing). Bạn thanh toán bằng chuyển khoản QR qua payOS theo từng kỳ 1 tháng hoặc 1 năm, không tự động trừ tiền hay gia hạn. Khi hết hạn Pro, dữ liệu của bạn vẫn còn nguyên để xem, tải về Excel hoặc xoá.\n'
    || E'Chính sách hoàn tiền: Đang cập nhật. Nếu gặp sự cố thanh toán như chuyển nhầm số tiền hoặc đã chuyển khoản nhưng gói chưa kích hoạt, bạn hãy gửi yêu cầu ở mục Hỗ trợ thanh toán (/support?category=payment) để được xử lý ngay.\n\n'
    || E'6. Những việc không được phép làm\n'
    || E'- Tải lên dữ liệu không thuộc quyền sử dụng của bạn hoặc xâm phạm quyền riêng tư của người khác.\n'
    || E'- Dò mật khẩu, tìm cách phá hoại hoặc làm quá tải hệ thống.\n'
    || E'- Tạo nhiều tài khoản hoặc dùng phần mềm tự động để lách giới hạn dùng thử miễn phí.\n\n'
    || E'7. Ngừng sử dụng, tạm khoá & khiếu nại\n'
    || E'Bạn có thể tải dữ liệu về máy, ngừng sử dụng hoặc xoá tài khoản bất cứ lúc nào trong mục Cài đặt. Nếu InvoCheck buộc phải tạm khoá tài khoản do vi phạm điều khoản, chúng tôi sẽ thông báo lý do và vẫn để bạn tải dữ liệu của mình về (trừ khi pháp luật yêu cầu khác).\n'
    || E'Khiếu nại: Hãy gửi tại Trung tâm hỗ trợ (/support?category=complaint). Chúng tôi xác nhận tiếp nhận trong tối đa 3 ngày làm việc và phản hồi phương án xử lý (thời hạn hoàn thành cụ thể: đang cập nhật).\n\n'
    || E'8. Thay đổi điều khoản & pháp luật áp dụng\n'
    || E'Điều khoản giới hạn trách nhiệm bồi thường chi tiết: Đang cập nhật. Khi Điều khoản sử dụng có thay đổi, hệ thống sẽ thông báo để bạn xem lại; nếu không đồng ý, bạn vẫn có thể tải toàn bộ dữ liệu về máy và xoá tài khoản.\n'
    || E'Điều khoản này tuân theo pháp luật Việt Nam.'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'terms' and status = 'published'
);

-- 3. Chính sách dữ liệu cá nhân (/privacy)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'privacy',
  '2026-12-29',
  'published',
  'Chính sách dữ liệu cá nhân',
  jsonb_build_object(
    'body',
    E'1. Chúng tôi lưu những thông tin gì và lưu bao lâu?\n'
    || E'- Tên đăng nhập & mật khẩu (đã mã hoá): Dùng để đăng nhập và bảo vệ tài khoản. Lưu cho đến khi bạn xoá tài khoản.\n'
    || E'- Email khôi phục (chỉ khi bạn tự thêm): Dùng để gửi mã 6 số khi cần xác minh hoặc lấy lại mật khẩu. Lưu đến khi bạn gỡ email hoặc xoá tài khoản.\n'
    || E'- Thông tin hoá đơn & kết quả đối chiếu (gồm tên người mua, tên nhân viên kinh doanh): Dùng để hiển thị danh sách hoá đơn và đối chiếu với file Excel. Lưu đến khi bạn xoá dữ liệu hoặc xoá tài khoản.\n'
    || E'- Mã nhận diện thiết bị & dấu nhận diện hoá đơn đã mã hoá: Dùng để áp dụng giới hạn gói miễn phí công bằng. Thời gian giữ: Đang cập nhật (giữ lại cả sau khi xoá tài khoản).\n'
    || E'- Thông tin đơn hàng & mã giao dịch (không lưu tên hay số tài khoản ngân hàng của bạn): Dùng để kích hoạt gói Pro và đối soát thanh toán. Thời gian giữ: Đang cập nhật (theo quy định lưu chứng từ kế toán).\n'
    || E'- Nhật ký chống spam và sửa lỗi hệ thống: Giúp ứng dụng ổn định, không ghi nội dung hoá đơn hay file Excel. Thời gian giữ: Đang cập nhật.\n\n'
    || E'2. Đối tác hạ tầng & nơi lưu trữ\n'
    || E'Để ứng dụng chạy ổn định, InvoCheck dùng dịch vụ của các đơn vị sau (một phần dữ liệu có thể đặt trên máy chủ ở nước ngoài):\n'
    || E'- Supabase (lưu dữ liệu tài khoản và hoá đơn): Đang cập nhật.\n'
    || E'- Vercel (máy chủ chạy trang web): Đang cập nhật.\n'
    || E'- payOS (cổng thanh toán chuyển khoản QR): máy chủ đặt tại Việt Nam.\n'
    || E'- Cloudflare (kiểm tra chống đăng ký tự động): hệ thống máy chủ toàn cầu.\n'
    || E'- Google Gmail (chỉ dùng khi gửi mã 6 số tới email khôi phục của bạn): hạ tầng toàn cầu của Google.\n\n'
    || E'3. Cam kết bảo vệ thông tin\n'
    || E'InvoCheck không bán dữ liệu cá nhân, không chia sẻ danh sách khách hàng hay hoá đơn cho bên thứ ba để quảng cáo, và không ghi nội dung hoá đơn hay file Excel vào nhật ký lỗi hệ thống.\n\n'
    || E'4. Quyền của bạn & thời gian xử lý\n'
    || E'Bạn luôn có quyền xem, sửa, tải bản sao hoặc xoá dữ liệu của mình. Nút Xuất sao lưu (.xlsx) và Xoá dữ liệu / Xoá tài khoản trong Cài đặt hoạt động ngay lập tức.\n'
    || E'Nếu gửi yêu cầu hỗ trợ tại /support?category=privacy:\n'
    || E'- Xem, sửa hoặc nhận bản sao dữ liệu: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 10 ngày.\n'
    || E'- Rút đồng ý, hạn chế hoặc ngừng xử lý dữ liệu: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 15 ngày.\n'
    || E'- Xoá dữ liệu cá nhân: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 20 ngày.\n\n'
    || E'5. Khi bạn xoá tài khoản\n'
    || E'Toàn bộ thông tin tài khoản, email khôi phục, danh sách hoá đơn và lịch sử đối chiếu sẽ bị xoá vĩnh viễn khỏi hệ thống. Để đảm bảo gói dùng thử công bằng, hệ thống chỉ giữ lại lượt dùng thử đã cấp trên thiết bị và dấu nhận diện đã mã hoá của hoá đơn miễn phí đã dùng (không chứa tên người mua, số tiền hay nội dung đọc lại được).'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'privacy' and status = 'published'
);

-- 4. Bảo mật hệ thống (/security)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'security',
  '2026-12-29',
  'published',
  'Bảo mật hệ thống',
  jsonb_build_object(
    'body',
    E'1. Bốn lớp bảo vệ đang áp dụng\n'
    || E'- Kết nối được mã hoá an toàn: Mọi thông tin truyền giữa máy tính của bạn với InvoCheck và cổng thanh toán đều đi qua kết nối bảo mật HTTPS, tránh bị nghe lén.\n'
    || E'- Dữ liệu tách biệt theo từng tài khoản: Dữ liệu của ai chỉ tài khoản đó mới xem và sửa được. Người dùng khác không thể truy cập vào hoá đơn của bạn, và người quản trị hệ thống cũng không xem được nội dung hoá đơn hay kết quả đối chiếu.\n'
    || E'- Không lưu mật khẩu gốc: Mật khẩu đăng nhập và mã xác minh 6 số đều được mã hoá ngay khi lưu; không ai có thể xem lại mật khẩu của bạn.\n'
    || E'- Không lưu file PDF và cả file Excel: File PDF hoá đơn được đọc ngay trên trình duyệt của bạn chứ không gửi lên máy chủ; khi đối chiếu, hệ thống chỉ lưu phần kết quả, không lưu toàn bộ bảng Excel của kế toán.\n\n'
    || E'2. Chia sẻ thẳng thắn về bảo mật\n'
    || E'Không có hệ thống trực tuyến nào an toàn tuyệt đối 100%. Vì vậy InvoCheck thu thập ít dữ liệu nhất có thể và không ghi nội dung hoá đơn hay bảng Excel vào nhật ký sửa lỗi. Để an toàn hơn, bạn nên đặt mật khẩu riêng từ 8 ký tự trở lên, thêm email khôi phục trong Cài đặt và tải file Excel sao lưu định kỳ.\n\n'
    || E'3. Báo lỗi bảo mật\n'
    || E'Nếu phát hiện lỗi bảo mật hoặc điểm bất thường, xin đừng đăng công khai trước khi chúng tôi kịp xử lý. Hãy gửi báo cáo trực tiếp tại mục Bảo mật (/support?category=security, ưu tiên phản hồi trong tối đa 2 ngày) và không đính kèm mật khẩu hay dữ liệu của người dùng khác.'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'security' and status = 'published'
);

commit;


-- >>> 202612300006_admin_promotion_usages_rpc.sql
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


-- >>> 202612300007_fix_promo_order_reuse.sql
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


-- >>> 202612300008_publishable_password_reset_rpc.sql
-- ============================================================================
-- Migration 202612300008: Khôi phục mật khẩu bằng mã 6 số KHÔNG cần SUPABASE_SECRET_KEY
-- Bảo vệ bằng private_server_secrets (giống process_payos_webhook) để trình duyệt
-- không thể gọi trực tiếp RPC này.
-- ============================================================================

begin;

-- Kiểm tra khoá bí mật máy chủ lưu hash trong private_server_secrets
create or replace function public._verify_server_action_secret(p_server_secret text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_input_hash text;
  v_has_any boolean := false;
  v_matched boolean := false;
begin
  select exists (
    select 1
    from public.private_server_secrets
    where key in ('auth_reset_secret', 'payos_checksum')
  ) into v_has_any;

  if not v_has_any then
    raise exception 'SERVER_SECRET_NOT_CONFIGURED';
  end if;

  v_input_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(coalesce(p_server_secret, ''), 'UTF8'), 'sha256'),
    'hex'
  );

  select exists (
    select 1
    from public.private_server_secrets
    where key in ('auth_reset_secret', 'payos_checksum')
      and secret_hash = v_input_hash
  ) into v_matched;

  if not v_matched then
    raise exception 'UNAUTHORIZED_SERVER_ACTION';
  end if;
end;
$$;

revoke all on function public._verify_server_action_secret(text) from public, anon, authenticated;

-- 1. Cấp mã đặt lại mật khẩu 6 số theo username (chỉ trả email đã xác minh)
create or replace function public.issue_password_reset_code_by_username(
  p_username text,
  p_code text,
  p_expires_at timestamptz,
  p_server_secret text
)
returns table (
  user_id uuid,
  username text,
  email text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clean_username text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));
  v_clean_code text := pg_catalog.btrim(coalesce(p_code, ''));
  v_uid uuid;
  v_username text;
  v_email text;
  v_code_hash text;
begin
  perform public._verify_server_action_secret(p_server_secret);

  if v_clean_username = '' or v_clean_code !~ '^\d{6}$' then
    return;
  end if;

  select p.id, p.username, r.email
    into v_uid, v_username, v_email
  from public.profiles p
  join public.recovery_emails r on r.user_id = p.id
  where p.username = v_clean_username
    and r.verified_at is not null
  limit 1;

  if v_uid is null or v_email is null then
    return;
  end if;

  v_code_hash := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_uid::text || ':reset_password:' || v_clean_code, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  insert into public.auth_codes (user_id, purpose, code_hash, expires_at, attempts)
  values (v_uid, 'reset_password', v_code_hash, p_expires_at, 0)
  on conflict on constraint auth_codes_pkey do update
    set code_hash = excluded.code_hash,
        expires_at = excluded.expires_at,
        attempts = 0;

  return query select v_uid, v_username, v_email;
end;
$$;

revoke all on function public.issue_password_reset_code_by_username(text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.issue_password_reset_code_by_username(text, text, timestamptz, text) to anon, authenticated;

-- 1b. Kiểm tra mã 6 số trước khi cho nhập mật khẩu mới (chưa xoá mã để bước đổi mật khẩu xác minh lại)
create or replace function public.verify_password_reset_code_by_username(
  p_username text,
  p_code text,
  p_server_secret text
)
returns table (
  status text,
  attempts_left int
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clean_username text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));
  v_clean_code text := pg_catalog.btrim(coalesce(p_code, ''));
  v_uid uuid;
  v_row public.auth_codes%rowtype;
  v_expected text;
  v_next_attempts int;
begin
  perform public._verify_server_action_secret(p_server_secret);

  if v_clean_username = '' or v_clean_code !~ '^\d{6}$' then
    return query select 'missing'::text, 0;
    return;
  end if;

  select p.id into v_uid
  from public.profiles p
  where p.username = v_clean_username
  limit 1;

  if v_uid is null then
    return query select 'missing'::text, 0;
    return;
  end if;

  select * into v_row
  from public.auth_codes
  where user_id = v_uid and purpose = 'reset_password'
  for update;

  if not found then
    return query select 'missing'::text, 0;
    return;
  end if;

  if v_row.expires_at < now() then
    delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
    return query select 'expired'::text, 0;
    return;
  end if;

  if v_row.attempts >= 5 then
    delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
    return query select 'too_many'::text, 0;
    return;
  end if;

  v_expected := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_uid::text || ':reset_password:' || v_clean_code, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  if v_expected <> v_row.code_hash then
    v_next_attempts := v_row.attempts + 1;
    if v_next_attempts >= 5 then
      delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
      return query select 'too_many'::text, 0;
      return;
    end if;

    update public.auth_codes
    set attempts = v_next_attempts
    where user_id = v_uid and purpose = 'reset_password';

    return query select 'invalid'::text, greatest(0, 5 - v_next_attempts);
    return;
  end if;

  return query select 'ok'::text, greatest(0, 5 - v_row.attempts);
end;
$$;

revoke all on function public.verify_password_reset_code_by_username(text, text, text) from public, anon, authenticated;
grant execute on function public.verify_password_reset_code_by_username(text, text, text) to anon, authenticated;

-- 2. Xác minh mã 6 số & cập nhật mật khẩu mới vào auth.users
create or replace function public.confirm_password_reset_by_username(
  p_username text,
  p_code text,
  p_new_password text,
  p_server_secret text
)
returns table (
  status text,
  attempts_left int
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clean_username text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, '')));
  v_clean_code text := pg_catalog.btrim(coalesce(p_code, ''));
  v_uid uuid;
  v_row public.auth_codes%rowtype;
  v_expected text;
  v_next_attempts int;
begin
  perform public._verify_server_action_secret(p_server_secret);

  if pg_catalog.char_length(coalesce(p_new_password, '')) < 8
     or pg_catalog.char_length(coalesce(p_new_password, '')) > 128 then
    raise exception 'INVALID_PASSWORD_LENGTH';
  end if;

  select p.id into v_uid
  from public.profiles p
  where p.username = v_clean_username
  limit 1;

  if v_uid is null then
    return query select 'missing'::text, 0;
    return;
  end if;

  select * into v_row
  from public.auth_codes
  where user_id = v_uid and purpose = 'reset_password'
  for update;

  if not found then
    return query select 'missing'::text, 0;
    return;
  end if;

  if v_row.expires_at < now() then
    delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
    return query select 'expired'::text, 0;
    return;
  end if;

  if v_row.attempts >= 5 then
    delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
    return query select 'too_many'::text, 0;
    return;
  end if;

  v_expected := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_uid::text || ':reset_password:' || v_clean_code, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  if v_expected <> v_row.code_hash then
    v_next_attempts := v_row.attempts + 1;
    if v_next_attempts >= 5 then
      delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';
      return query select 'too_many'::text, 0;
      return;
    end if;

    update public.auth_codes
    set attempts = v_next_attempts
    where user_id = v_uid and purpose = 'reset_password';

    return query select 'invalid'::text, greatest(0, 5 - v_next_attempts);
    return;
  end if;

  update auth.users
  set
    encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)),
    updated_at = now()
  where id = v_uid;

  if not found then
    raise exception 'AUTH_USER_NOT_FOUND';
  end if;

  delete from public.auth_codes where user_id = v_uid and purpose = 'reset_password';

  return query select 'ok'::text, 5;
end;
$$;

revoke all on function public.confirm_password_reset_by_username(text, text, text, text) from public, anon, authenticated;
grant execute on function public.confirm_password_reset_by_username(text, text, text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
