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
