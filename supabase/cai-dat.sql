-- Cài đặt Supabase cho portfolio. Dán toàn bộ vào SQL Editor rồi bấm Run.
-- Chạy lại nhiều lần cũng không mất dữ liệu.

-- 1. Bảng giữ nội dung: một dòng bản nháp, một dòng bản công khai.
create table if not exists public.portfolio (
  id          text primary key check (id in ('nhap', 'cong-khai')),
  data        jsonb       not null,
  rev         integer     not null default 1,
  updated_at  timestamptz not null default now()
);

-- 2. Chủ trang là tài khoản được tạo đầu tiên trong mục Authentication.
--    Tài khoản tạo sau đó có đăng nhập cũng không sửa được gì.
create or replace function public.la_chu_trang()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and auth.uid() = (select u.id from auth.users u order by u.created_at, u.id limit 1);
$$;

revoke all on function public.la_chu_trang() from public;
grant execute on function public.la_chu_trang() to anon, authenticated;

-- 3. Quyền trên bảng: người xem chỉ đọc được bản công khai.
alter table public.portfolio enable row level security;

revoke all on public.portfolio from anon, authenticated;
grant select on public.portfolio to anon;
grant select, insert, update on public.portfolio to authenticated;

drop policy if exists "Ai cung xem duoc ban cong khai" on public.portfolio;
create policy "Ai cung xem duoc ban cong khai" on public.portfolio
  for select to anon, authenticated
  using (id = 'cong-khai');

drop policy if exists "Chu trang xem ban nhap" on public.portfolio;
create policy "Chu trang xem ban nhap" on public.portfolio
  for select to authenticated
  using ((select public.la_chu_trang()));

drop policy if exists "Chu trang them" on public.portfolio;
create policy "Chu trang them" on public.portfolio
  for insert to authenticated
  with check ((select public.la_chu_trang()));

drop policy if exists "Chu trang sua" on public.portfolio;
create policy "Chu trang sua" on public.portfolio
  for update to authenticated
  using ((select public.la_chu_trang()))
  with check ((select public.la_chu_trang()));

-- 4. Kho hình và tệp: ai có đường dẫn thì mở được, chỉ chủ trang được thêm và xóa.
insert into storage.buckets (id, name, public, file_size_limit)
values ('tep', 'tep', true, 52428800)
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "Chu trang xem danh sach tep" on storage.objects;
create policy "Chu trang xem danh sach tep" on storage.objects
  for select to authenticated
  using (bucket_id = 'tep' and (select public.la_chu_trang()));

drop policy if exists "Chu trang tai tep len" on storage.objects;
create policy "Chu trang tai tep len" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tep' and (select public.la_chu_trang()));

drop policy if exists "Chu trang xoa tep" on storage.objects;
create policy "Chu trang xoa tep" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tep' and (select public.la_chu_trang()));

-- 5. Báo cho API biết vừa có bảng mới.
notify pgrst, 'reload schema';
