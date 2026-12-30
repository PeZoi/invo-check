-- ============================================================================
-- Migration 0002: is_pro(), RLS Policies, Triggers & Table-level Privileges
-- ============================================================================

-- 1. Hàm kiểm tra tài khoản hiện tại có đang ở gói Pro còn hạn hay không
create or replace function public.is_pro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions
    where user_id = (select auth.uid())
      and now() >= starts_at
      and now() < ends_at
  );
$$;

revoke all on function public.is_pro() from public;
grant execute on function public.is_pro() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Bật RLS cho TOÀN BỘ 15 bảng
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.usage_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.reconciliations enable row level security;
alter table public.reconciliation_items enable row level security;
alter table public.payment_orders enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_events enable row level security;
alter table public.devices enable row level security;
alter table public.device_accounts enable row level security;
alter table public.invoice_claims enable row level security;
alter table public.recovery_emails enable row level security;
alter table public.auth_codes enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;

-- ----------------------------------------------------------------------------
-- 3. Thu hồi quyền dư thừa ở mức bảng (Defense-in-Depth)
-- Khách chưa đăng nhập (anon) không có quyền đọc/ghi bất kỳ bảng nào.
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;

-- Các bảng chỉ máy chủ (service_role) được truy cập
revoke all on table
  public.payment_events,
  public.devices,
  public.device_accounts,
  public.invoice_claims,
  public.recovery_emails,
  public.auth_codes
from authenticated;

-- Các bảng client chỉ được select (hoặc select/update/delete theo đúng vai trò)
revoke all on table
  public.profiles,
  public.usage_counters,
  public.invoices,
  public.reconciliations,
  public.reconciliation_items,
  public.payment_orders,
  public.subscriptions,
  public.tickets,
  public.ticket_messages
from authenticated;

grant select, update on table public.profiles to authenticated;
grant select on table public.usage_counters to authenticated;
grant select, update, delete on table public.invoices to authenticated;
grant select, delete on table public.reconciliations to authenticated;
grant select, delete on table public.reconciliation_items to authenticated;
grant select on table public.payment_orders to authenticated;
grant select on table public.subscriptions to authenticated;
grant select on table public.tickets to authenticated;
grant select on table public.ticket_messages to authenticated;

-- ----------------------------------------------------------------------------
-- 4. RLS Policies (dùng subquery (select auth.uid()) để tối ưu initPlan)
-- ----------------------------------------------------------------------------

-- profiles: xem và sửa cài đặt của chính mình (trigger chặn sửa cột nhạy cảm)
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- usage_counters: chỉ xem của chính mình
create policy "usage_counters_select_own"
  on public.usage_counters for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- invoices: select, update, delete của chính mình; INSERT chỉ qua create_invoices()
create policy "invoices_select_own"
  on public.invoices for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "invoices_update_own"
  on public.invoices for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "invoices_delete_own"
  on public.invoices for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- reconciliations: select (Free giới hạn 2 tháng gần nhất) và delete của mình; ghi qua save_reconciliation()
create policy "reconciliations_select_own_plan_window"
  on public.reconciliations for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (
      (select public.is_pro())
      or created_at >= now() - interval '2 months'
    )
  );

create policy "reconciliations_delete_own"
  on public.reconciliations for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- reconciliation_items: select theo đúng cửa sổ lịch sử của bản ghi reconciliations cha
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
          or r.created_at >= now() - interval '2 months'
        )
    )
  );

create policy "reconciliation_items_delete_own"
  on public.reconciliation_items for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- payment_orders & subscriptions: chỉ xem của chính mình
create policy "payment_orders_select_own"
  on public.payment_orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "subscriptions_select_own"
  on public.subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- tickets & ticket_messages: chỉ xem ticket của mình và KHÔNG BAO GIỜ đọc ghi chú internal
create policy "tickets_select_own"
  on public.tickets for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "ticket_messages_select_own_public"
  on public.ticket_messages for select
  to authenticated
  using (
    internal = false
    and exists (
      select 1
      from public.tickets t
      where t.id = ticket_id
        and t.user_id = (select auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 5. Triggers bảo vệ tính toàn vẹn dữ liệu & khởi tạo tài khoản mới
-- ----------------------------------------------------------------------------

-- 5a. Tự động tạo profiles và usage_counters khi có user mới trong auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_recovery_hash text;
  v_terms_version text;
  v_consented_at timestamptz;
begin
  v_username := pg_catalog.lower(
    pg_catalog.btrim(
      coalesce(
        new.raw_user_meta_data ->> 'username',
        pg_catalog.split_part(coalesce(new.email, ''), '@', 1)
      )
    )
  );

  if v_username !~ '^[a-z0-9._]{4,20}$' then
    v_username := 'u_' || pg_catalog.substr(pg_catalog.replace(new.id::text, '-', ''), 1, 12);
  end if;

  v_recovery_hash := coalesce(new.raw_user_meta_data ->> 'recovery_hash', '');
  v_terms_version := nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'terms_version', '')), '');

  begin
    v_consented_at := nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'consented_at', '')), '')::timestamptz;
  exception when others then
    v_consented_at := null;
  end;

  insert into public.profiles (id, username, recovery_hash, terms_version, consented_at)
  values (new.id, v_username, v_recovery_hash, v_terms_version, v_consented_at)
  on conflict (id) do nothing;

  insert into public.usage_counters (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5b. Chặn client sửa id, username, recovery_hash, is_admin trên profiles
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
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_profiles_update() from public;

drop trigger if exists trg_guard_profiles_update on public.profiles;
create trigger trg_guard_profiles_update
  before update on public.profiles
  for each row execute function public.guard_profiles_update();

-- 5c. Chặn đổi user_id trên invoices và chặn Free đổi số/ký hiệu/MST người bán
create or replace function public.guard_invoices_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'IMMUTABLE_INVOICE_USER_ID';
  end if;

  if (
    current_user = 'authenticated'
    or coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '') = 'authenticated'
  ) then
    if not public.is_pro() then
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

revoke all on function public.guard_invoices_update() from public;

drop trigger if exists trg_guard_invoices_update on public.invoices;
create trigger trg_guard_invoices_update
  before update on public.invoices
  for each row execute function public.guard_invoices_update();

-- 5d. Tự động cập nhật updated_at cho tickets và recovery_emails
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.touch_updated_at() from public;

drop trigger if exists trg_touch_tickets_updated_at on public.tickets;
create trigger trg_touch_tickets_updated_at
  before update on public.tickets
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_touch_recovery_emails_updated_at on public.recovery_emails;
create trigger trg_touch_recovery_emails_updated_at
  before update on public.recovery_emails
  for each row execute function public.touch_updated_at();
