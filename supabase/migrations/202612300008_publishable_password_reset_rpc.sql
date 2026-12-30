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
