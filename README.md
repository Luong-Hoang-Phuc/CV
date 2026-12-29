# Portfolio ngành In

| Trang | Địa chỉ | Dành cho |
|---|---|---|
| Trang xem | <https://luong-hoang-phuc.github.io/CV/> | Mọi người, không cần đăng nhập. Mã QR mở trang này. |
| Trang tạo | <https://luong-hoang-phuc.github.io/CV/tao.html> | Chủ trang, đăng nhập bằng email và mật khẩu tạo trong Supabase. |

Hai trang nằm trên GitHub Pages. Chữ, hình, tệp và tài khoản nằm trong Supabase, nên sửa nội dung thì không phải động vào kho này.

## Dùng hằng ngày

1. Mở trang tạo, đăng nhập, chọn mục. Các mục xếp theo Bảng 6.1 của Sổ tay.
2. Thêm nội dung bằng hình, tệp, link hoặc chữ. Trang tự lưu nháp, bấm Hoàn tác nếu làm nhầm.
3. Bấm **Xem thử**, rồi **Đăng**. Chín dòng kiểm tra của mục 6.6 hiện ra ở bước này. Người xem chỉ thấy bản đã đăng.

Dòng chữ có `[Điền …]` là lời nhắc cho người viết, không bao giờ hiện ở trang xem.

Nên tải một bản sao lưu sau mỗi lần sửa lớn: nút ba gạch, **Tải bản sao lưu**. Tệp này có đủ chữ, hình, tệp đính kèm và nạp lại được bằng **Nạp bản nháp từ tệp**.

## Khi trang xem báo chưa mở được

Gói miễn phí của Supabase tạm dừng dự án nếu cả tuần gần như không có ai truy cập. Để tránh việc đó, [một việc tự động](.github/workflows/giu-supabase.yml) đọc trang hai lần mỗi ngày.

- Supabase gửi thư báo dự án bị tạm dừng: mở [dự án](https://supabase.com/dashboard/project/afrmunwqgamxwpfdskdc), bấm Resume project. Dữ liệu vẫn còn, phục hồi được trong vòng một năm.
- GitHub gửi thư báo sắp tắt việc tự động (khi kho không có thay đổi trong 60 ngày): mở [thẻ Actions](https://github.com/Luong-Hoang-Phuc/CV/actions/workflows/giu-supabase.yml), bấm Enable workflow.

## Cài lại từ đầu

1. Tạo dự án Supabase, mở SQL Editor, dán toàn bộ [supabase/cai-dat.sql](supabase/cai-dat.sql) rồi chạy.
2. Tạo một tài khoản trong Authentication, mục Users, có bật Auto Confirm. Tài khoản đầu tiên là chủ trang, tài khoản tạo sau không sửa được gì.
3. Tắt "Allow new users to sign up" ở [phần đăng nhập](https://supabase.com/dashboard/project/_/auth/providers).
4. Thêm địa chỉ trang tạo vào Redirect URLs ở [URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration), để thư "Quên mật khẩu" mở đúng trang.
5. Điền địa chỉ dự án và khóa công khai (publishable) vào [cau-hinh.js](cau-hinh.js). Không đưa khóa secret, service_role hay mật khẩu cơ sở dữ liệu vào kho này.

## Trong kho có gì

- `index.html`, `js/xem.js`, `css/xem.css`: trang xem.
- `tao.html`, `js/tao.js`, `js/soan-muc.js`, `js/ban-nhap.js`, `css/tao.css`: trang tạo.
- `js/du-lieu.js`: cấu trúc nội dung, 11 dòng của Bảng 6.1, 9 dòng kiểm tra, phần lọc trước khi đăng.
- `js/pdf.js`: xuất PDF theo từng mục.
- `js/kho.js`: đọc và ghi Supabase.
- `thu-vien`, `chu`: thư viện và phông chữ mã nguồn mở, giấy phép ghi trong `thu-vien/GHI-CHU.md`.
- `ban-cu`: trang cũ, giữ để xem lại.
