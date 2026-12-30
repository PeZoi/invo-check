-- ============================================================================
-- Migration 0001: Core Schema, Anti-Abuse, Recovery Email & Support Tickets
-- InvoCheck — Quản lý hoá đơn PDF & Đối chiếu Excel kế toán
-- ============================================================================

-- 1. Hàm thuần chuẩn hoá số hoá đơn (khớp 100% với normalizeInvoiceNo ở client)
create or replace function public.normalize_invoice_no(p_raw text)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_cleaned text;
  v_stripped text;
begin
  v_cleaned := pg_catalog.regexp_replace(pg_catalog.btrim(p_raw), '[\s\-_.,]+', '', 'g');
  if v_cleaned = '' then
    return '';
  end if;
  if v_cleaned ~ '^\d+$' then
    v_stripped := pg_catalog.ltrim(v_cleaned, '0');
    return case when v_stripped = '' then '0' else v_stripped end;
  end if;
  return pg_catalog.upper(v_cleaned);
end;
$$;

-- 2. Hàm thuần tính mã băm SHA-256 chống lách hạn mức hoá đơn Free
create or replace function public.compute_invoice_claim_hash(
  p_seller_tax_code text,
  p_serial text,
  p_number text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    pg_catalog.sha256(
      pg_catalog.convert_to(
        pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_seller_tax_code, ''), '[\s\-]+', '', 'g'))
        || '|' ||
        pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_serial, ''), '\s+', '', 'g'))
        || '|' ||
        public.normalize_invoice_no(coalesce(p_number, '')),
        'UTF8'
      )
    ),
    'hex'
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. Bảng profiles (cài đặt, định danh username, trạng thái đồng ý điều khoản)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._]{4,20}$'),
  recovery_hash text not null default '',
  owner_names text[] not null default '{}',
  owner_column text not null default 'Khách hàng của KD',
  compare_basis text not null default 'after_vat' check (compare_basis in ('after_vat', 'before_vat')),
  tolerance bigint not null default 1 check (tolerance >= 0),
  check_amount boolean not null default true,
  is_admin boolean not null default false,
  last_backup_at timestamptz,
  terms_version text,
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Bảng usage_counters (bộ đếm trọn đời + trạng thái được cấp suất Free)
-- ----------------------------------------------------------------------------
create table public.usage_counters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  invoices_used int not null default 0 check (invoices_used >= 0),
  reconciliations_used int not null default 0 check (reconciliations_used >= 0),
  free_granted boolean not null default false
);

-- ----------------------------------------------------------------------------
-- 5. Bảng invoices (hoá đơn đã trích xuất hoặc nhập thủ công)
-- ----------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  serial text not null default '',
  number text not null check (pg_catalog.btrim(number) <> ''),
  normalized_number text generated always as (public.normalize_invoice_no(number)) stored,
  seller_tax_code text not null default '',
  buyer_name text not null default '',
  buyer_tax_code text,
  issued_on date,
  period date not null check (extract(day from period) = 1),
  amount_before_vat bigint,
  vat_amount bigint,
  total_amount bigint not null,
  source_file text not null default 'Nhập thủ công',
  source_pages int[],
  note text,
  is_manual boolean not null default false,
  added_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, seller_tax_code, serial, number),
  unique (user_id, seller_tax_code, serial, normalized_number)
);

create index invoices_user_period_idx on public.invoices (user_id, period desc);
create index invoices_user_added_at_idx on public.invoices (user_id, added_at desc);

-- ----------------------------------------------------------------------------
-- 6. Bảng reconciliations & reconciliation_items (lịch sử & kết quả đối chiếu)
-- Giữ nguyên 6 trạng thái ReconciliationStatus đã kiểm thử ổn định của hệ thống.
-- ----------------------------------------------------------------------------
create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  file_name text not null,
  file_hash text not null,
  sheet_name text not null,
  settings jsonb not null default '{}'::jsonb,
  totals jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, file_hash, sheet_name)
);

create index reconciliations_user_created_idx on public.reconciliations (user_id, created_at desc);
create index reconciliations_user_period_idx on public.reconciliations (user_id, period desc);

create table public.reconciliation_items (
  id uuid primary key default gen_random_uuid(),
  reconciliation_id uuid not null references public.reconciliations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invoice_id uuid references public.invoices(id) on delete set null,
  invoice_number text,
  normalized_invoice_no text,
  status text not null check (
    status in (
      'matched',
      'wrong_owner',
      'amount_mismatch',
      'missing_in_excel',
      'extra_in_excel',
      'duplicate_in_excel'
    )
  ),
  pdf_amount bigint,
  excel_amount bigint,
  amount_diff bigint,
  excel_row int,
  excel_owner text,
  excel_buyer text,
  duplicate_excel_rows jsonb,
  reason text,
  note text
);

create index reconciliation_items_rec_idx on public.reconciliation_items (reconciliation_id);
create index reconciliation_items_user_idx on public.reconciliation_items (user_id);
create index reconciliation_items_invoice_idx on public.reconciliation_items (invoice_id);

-- ----------------------------------------------------------------------------
-- 7. Thanh toán payOS & Gói Pro
-- ----------------------------------------------------------------------------
create table public.payment_orders (
  order_code bigint generated always as identity (start with 100000) primary key,
  user_id uuid references auth.users(id) on delete set null,
  cycle text not null check (cycle in ('month', 'year')),
  amount bigint not null check (amount > 0),
  status text not null default 'pending' check (
    status in ('pending', 'paid', 'cancelled', 'expired', 'review')
  ),
  checkout_url text,
  qr_code text,
  payment_link_id text,
  expires_at timestamptz not null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index payment_orders_user_status_idx on public.payment_orders (user_id, status, expires_at desc);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_code bigint unique references public.payment_orders(order_code) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index subscriptions_user_ends_idx on public.subscriptions (user_id, ends_at desc);

create table public.payment_events (
  reference text primary key,
  order_code bigint references public.payment_orders(order_code) on delete set null,
  amount bigint not null,
  received_at timestamptz not null default now()
);

create index payment_events_order_code_idx on public.payment_events (order_code);

-- ----------------------------------------------------------------------------
-- 8. Chống tạo nhiều tài khoản Free (mục 15)
-- Lưu ý: device_accounts.user_id và invoice_claims.user_id KHÔNG có FK cascade
-- để xoá tài khoản vẫn giữ suất thiết bị và dấu hoá đơn đã dùng.
-- ----------------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  cookie_hash text unique,
  visitor_id text,
  created_at timestamptz not null default now()
);

create index devices_visitor_id_idx on public.devices (visitor_id);

create table public.device_accounts (
  device_id uuid not null references public.devices(id) on delete cascade,
  user_id uuid not null,
  granted_free boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (device_id, user_id)
);

create index device_accounts_user_id_idx on public.device_accounts (user_id);

create table public.invoice_claims (
  claim_hash text primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);

create index invoice_claims_user_id_idx on public.invoice_claims (user_id);

-- ----------------------------------------------------------------------------
-- 9. Email khôi phục & Mã xác minh 6 số (mục 18)
-- ----------------------------------------------------------------------------
create table public.recovery_emails (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.auth_codes (
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email', 'reset_password')),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, purpose)
);

-- ----------------------------------------------------------------------------
-- 10. Ticket hỗ trợ (mục 19)
-- ----------------------------------------------------------------------------
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  lookup_hash text unique,
  category text not null check (category in ('support', 'payment', 'complaint', 'privacy', 'security')),
  privacy_action text check (privacy_action in ('access', 'edit', 'export', 'delete', 'withdraw')),
  subject text not null,
  status text not null default 'new' check (status in ('new', 'received', 'processing', 'answered', 'closed')),
  acknowledged_at timestamptz,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tickets_user_created_idx on public.tickets (user_id, created_at desc);
create index tickets_status_due_idx on public.tickets (status, due_at);

create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  from_admin boolean not null default false,
  internal boolean not null default false,
  body text not null,
  created_at timestamptz not null default now()
);

create index ticket_messages_ticket_created_idx on public.ticket_messages (ticket_id, created_at asc);
