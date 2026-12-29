-- Cài đặt Supabase cho trang portfolio.
-- Cách chạy: mở SQL Editor của Supabase, dán toàn bộ tệp này, bấm Run.
-- Dùng cho cả lần cài đầu lẫn khi nâng cấp. Chạy lại nhiều lần cũng không mất dữ liệu.
--
-- Mỗi tài khoản có một portfolio, một thư mục tệp và một đường dẫn xem riêng.
-- Việc ai được sửa gì do cơ sở dữ liệu quyết định, không dựa vào mã của trang web.

create extension if not exists pgcrypto with schema extensions;

-- 1. Lớp: mã mời và mức dung lượng cho mỗi tài khoản. Bảng chỉ có một dòng.
create or replace function public.chu_ngau_nhien(so_chu integer)
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(b.day, i) % 31, 1), '')
  from (select extensions.gen_random_bytes(so_chu) as day) b, generate_series(0, so_chu - 1) i;
$$;
revoke all on function public.chu_ngau_nhien(integer) from public, anon, authenticated;

create table if not exists public.lop (
  mot         boolean primary key default true check (mot),
  ma          text    not null default public.chu_ngau_nhien(8),
  mo          boolean not null default true,
  han_muc_mb  integer not null default 30 check (han_muc_mb between 1 and 1000)
);
insert into public.lop default values on conflict (mot) do nothing;
alter table public.lop enable row level security;
revoke all on public.lop from anon, authenticated;

-- 2. Trang: mỗi tài khoản một dòng, gồm bản đang soạn và bản cho người khác xem.
create table if not exists public.trang (
  id             uuid primary key references auth.users (id) on delete cascade,
  duong_dan      text        not null unique check (duong_dan ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(duong_dan) between 2 and 40),
  quan_ly        boolean     not null default false,
  khoa           boolean     not null default false,
  hien           boolean     not null default true,
  nhap           jsonb,
  rev            integer     not null default 0,
  nhap_luc       timestamptz,
  cong_khai      jsonb,
  cong_khai_luc  timestamptz,
  tao_luc        timestamptz not null default now(),
  constraint vua_phai check (length(nhap::text) <= 1000000 and length(cong_khai::text) <= 1000000)
);
create unique index if not exists trang_mot_quan_ly on public.trang (quan_ly) where quan_ly;

create or replace function public.ghi_gio_luu()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.nhap is distinct from old.nhap then new.nhap_luc := now(); end if;
  if new.cong_khai is distinct from old.cong_khai then new.cong_khai_luc := now(); end if;
  return new;
end;
$$;
drop trigger if exists ghi_gio_luu on public.trang;
create trigger ghi_gio_luu before update on public.trang
  for each row execute function public.ghi_gio_luu();

-- 3. Quyền trên bảng: mỗi người chỉ đọc và sửa được dòng của mình, và chỉ sửa được phần nội dung.
alter table public.trang enable row level security;
revoke all on public.trang from anon, authenticated;
grant select on public.trang to authenticated;
grant update (hien, nhap, rev, cong_khai) on public.trang to authenticated;

drop policy if exists "Doc trang cua minh" on public.trang;
create policy "Doc trang cua minh" on public.trang
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Sua trang cua minh" on public.trang;
create policy "Sua trang cua minh" on public.trang
  for update to authenticated
  using (id = (select auth.uid()) and not khoa)
  with check (id = (select auth.uid()) and not khoa);

-- 4. Người xem: đưa đúng một đường dẫn thì nhận bản công khai của đường dẫn đó, không liệt kê được cả lớp.
--    Bỏ trống là trang của người quản lý.
create or replace function public.xem_trang(ten text default '')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when t.hien and not t.khoa and t.cong_khai is not null then t.cong_khai else '{"an": true}'::jsonb end
  from public.trang t
  where case when coalesce(ten, '') = '' then t.quan_ly else t.duong_dan = lower(ten) end;
$$;

-- 5. Vào lớp: tài khoản mới phải có mã mời thì mới có trang.
create or replace function public.dung_ma_lop(ma text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lop l
    where l.mo and l.ma = upper(regexp_replace(coalesce(dung_ma_lop.ma, ''), '[^a-zA-Z0-9]', '', 'g'))
  );
$$;

-- Đăng ký kèm đúng mã mời thì khỏi bấm thư xác nhận: thư mặc định của Supabase chỉ tới được người trong nhóm quản trị dự án.
create or replace function public.nhan_dang_ky()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ? 'ma_lop' then
    if not public.dung_ma_lop(new.raw_user_meta_data ->> 'ma_lop') then
      raise exception 'Ma moi khong dung';
    end if;
    new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  end if;
  return new;
end;
$$;
drop trigger if exists portfolio_nhan_dang_ky on auth.users;
create trigger portfolio_nhan_dang_ky before insert on auth.users
  for each row execute function public.nhan_dang_ky();

create or replace function public.vao_lop(ma text, ten text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  nguoi  uuid := auth.uid();
  goc    text := trim(both '-' from left(regexp_replace(lower(coalesce(ten, '')), '[^a-z0-9]+', '-', 'g'), 34));
  thu    text;
  lan    integer := 1;
  chu    boolean;
begin
  if nguoi is null then
    raise exception using errcode = '42501', message = 'Chua dang nhap';
  end if;
  select t.duong_dan into thu from public.trang t where t.id = nguoi;
  if found then return thu; end if;

  -- Chưa có ai quản lý thì tài khoản lập đầu tiên là người quản lý, không cần mã.
  chu := not exists (select 1 from public.trang t where t.quan_ly)
     and nguoi = (select u.id from auth.users u order by u.created_at, u.id limit 1);
  if not chu and not public.dung_ma_lop(ma) then
    raise exception using errcode = 'P0001', message = 'sai-ma';
  end if;

  if length(goc) < 2 then goc := 'portfolio'; end if;
  thu := goc;
  loop
    begin
      insert into public.trang (id, duong_dan, quan_ly) values (nguoi, thu, chu);
      return thu;
    exception when unique_violation then
      if exists (select 1 from public.trang t where t.id = nguoi) then
        return (select t.duong_dan from public.trang t where t.id = nguoi);
      end if;
      lan := lan + 1;
      thu := goc || '-' || lan;
    end;
  end loop;
end;
$$;

create or replace function public.doi_duong_dan(moi text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trang t set duong_dan = lower(moi) where t.id = auth.uid() and not t.khoa;
  if not found then raise exception using errcode = '42501', message = 'Khong duoc sua'; end if;
  return lower(moi);
end;
$$;

-- 6. Kho tệp: ai có đường dẫn tệp thì mở được. Mỗi người chỉ thêm, xem danh sách và xóa trong thư mục của mình.
create or replace function public.dung_luong_cua_toi()
returns table (dang_dung bigint, han_muc bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
      where o.bucket_id = 'tep' and o.name like t.id::text || '/%'), 0)::bigint,
    (case when t.quan_ly then 300 else l.han_muc_mb end)::bigint * 1048576
  from public.trang t, public.lop l
  where t.id = auth.uid();
$$;

create or replace function public.duoc_tai_len()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.trang t where t.id = auth.uid() and not t.khoa)
     and exists (select 1 from public.dung_luong_cua_toi() d where d.dang_dung < d.han_muc);
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tep', 'tep', true, 52428800,
  array['image/*', 'video/*', 'audio/*', 'application/pdf', 'application/octet-stream', 'text/plain'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Ba quyền cũ cho chủ trang chạm vào mọi tệp trong kho. Phải bỏ, nếu không tệp của cả lớp sẽ bị coi là tệp thừa.
drop policy if exists "Chu trang xem danh sach tep" on storage.objects;
drop policy if exists "Chu trang tai tep len" on storage.objects;
drop policy if exists "Chu trang xoa tep" on storage.objects;

drop policy if exists "Portfolio xem danh sach tep" on storage.objects;
create policy "Portfolio xem danh sach tep" on storage.objects
  for select to authenticated
  using (bucket_id = 'tep' and split_part(name, '/', 1) = (select auth.uid())::text);

drop policy if exists "Portfolio tai tep len" on storage.objects;
create policy "Portfolio tai tep len" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tep' and split_part(name, '/', 1) = (select auth.uid())::text and (select public.duoc_tai_len()));

drop policy if exists "Portfolio xoa tep" on storage.objects;
create policy "Portfolio xoa tep" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tep' and split_part(name, '/', 1) = (select auth.uid())::text);

-- 7. Người quản lý: mời cả lớp, xem danh sách tài khoản, khóa trang, cấp lại mật khẩu.
--    Không có lệnh nào sửa được nội dung của người khác.
create or replace function public.la_quan_ly()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.trang t where t.id = auth.uid() and t.quan_ly);
$$;

create or replace function public.can_quan_ly()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.la_quan_ly() then
    raise exception using errcode = '42501', message = 'Chi nguoi quan ly dung duoc';
  end if;
end;
$$;

create or replace function public.xem_lop()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.can_quan_ly();
  return (
    select jsonb_build_object(
      'ma', l.ma, 'mo', l.mo, 'han_muc', l.han_muc_mb::bigint * 1048576,
      'tong', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o where o.bucket_id = 'tep'),
      'nguoi', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', t.id, 'email', u.email, 'duong_dan', t.duong_dan, 'quan_ly', t.quan_ly, 'khoa', t.khoa,
          'ten', coalesce(nullif(trim(t.cong_khai #>> '{profile,name}'), ''), nullif(trim(u.raw_user_meta_data ->> 'ten'), '')),
          'dang_hien', t.hien and not t.khoa and t.cong_khai is not null, 'luu_luc', t.cong_khai_luc, 'tao_luc', t.tao_luc
        ) order by t.quan_ly desc, t.tao_luc), '[]'::jsonb)
        from public.trang t join auth.users u on u.id = t.id
      ))
    from public.lop l
  );
end;
$$;

create or replace function public.sua_lop(nhan_them boolean default null, doi_ma boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.can_quan_ly();
  update public.lop l
  set mo = coalesce(nhan_them, l.mo), ma = case when doi_ma then public.chu_ngau_nhien(8) else l.ma end
  where l.mot;
end;
$$;

create or replace function public.khoa_trang(nguoi uuid, dang_khoa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.can_quan_ly();
  update public.trang t set khoa = dang_khoa where t.id = nguoi and not t.quan_ly;
end;
$$;

-- Trả về mật khẩu mới một lần duy nhất và đăng xuất người đó khỏi mọi máy.
create or replace function public.cap_mat_khau(nguoi uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  moi text := public.chu_ngau_nhien(12);
begin
  perform public.can_quan_ly();
  if not exists (select 1 from public.trang t where t.id = nguoi and not t.quan_ly) then
    raise exception using errcode = 'P0001', message = 'khong-co-nguoi-nay';
  end if;
  update auth.users u
  set encrypted_password = extensions.crypt(moi, extensions.gen_salt('bf', 10)), updated_at = now()
  where u.id = nguoi;
  delete from auth.sessions s where s.user_id = nguoi;
  return moi;
end;
$$;

-- 8. Ai được gọi hàm nào. Mặc định Postgres cho mọi người gọi, nên thu lại hết rồi mới cấp.
revoke all on function
  public.xem_trang(text), public.dung_ma_lop(text), public.nhan_dang_ky(), public.ghi_gio_luu(),
  public.vao_lop(text, text), public.doi_duong_dan(text), public.dung_luong_cua_toi(), public.duoc_tai_len(),
  public.la_quan_ly(), public.can_quan_ly(), public.xem_lop(), public.sua_lop(boolean, boolean),
  public.khoa_trang(uuid, boolean), public.cap_mat_khau(uuid)
from public, anon, authenticated;
grant execute on function public.xem_trang(text), public.dung_ma_lop(text) to anon, authenticated;
grant execute on function
  public.vao_lop(text, text), public.doi_duong_dan(text), public.dung_luong_cua_toi(), public.duoc_tai_len(),
  public.xem_lop(), public.sua_lop(boolean, boolean), public.khoa_trang(uuid, boolean), public.cap_mat_khau(uuid)
to authenticated;

-- 9. Nâng cấp từ bản một tài khoản: chép nội dung sang trang của tài khoản đầu tiên, tài khoản đó thành người quản lý.
--    Bảng cũ "portfolio" giữ nguyên để phòng hờ, chỉ thôi cho sửa.
do $$
begin
  if to_regclass('public.portfolio') is null then return; end if;
  execute $sql$
    insert into public.trang (id, duong_dan, quan_ly, nhap, rev, nhap_luc, cong_khai, cong_khai_luc)
    select u.id, 'luong-hoang-phuc', true, n.data, coalesce(n.rev, 0), n.updated_at,
           case when c.data ? 'off' then null else c.data end, c.updated_at
    from (select id from auth.users order by created_at, id limit 1) u
    left join public.portfolio n on n.id = 'nhap'
    left join public.portfolio c on c.id = 'cong-khai'
    where not exists (select 1 from public.trang)
  $sql$;
  revoke insert, update on public.portfolio from authenticated;
end;
$$;

-- 10. Báo cho API biết vừa có bảng và hàm mới.
notify pgrst, 'reload schema';

-- Kết quả: người quản lý và mã mời của lớp.
select u.email as nguoi_quan_ly, t.duong_dan, l.ma as ma_moi, l.mo as dang_nhan_them
from public.lop l
left join public.trang t on t.quan_ly
left join auth.users u on u.id = t.id;
