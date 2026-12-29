# Portfolio ngành In

| Trang | Địa chỉ | Dành cho |
|---|---|---|
| Trang xem | <https://luong-hoang-phuc.github.io/CV/> | Mọi người, không cần đăng nhập. Mã QR của Lương Hoàng Phúc mở trang này. |
| Trang xem của từng người trong lớp | `https://luong-hoang-phuc.github.io/CV/xem?ten-nguoi-do` | Mọi người có link, không cần đăng nhập. |
| Trang tạo | <https://luong-hoang-phuc.github.io/CV/tao.html> | Ai có tài khoản. Mỗi tài khoản chỉ sửa được portfolio của mình. |

Các trang nằm trên GitHub Pages. Chữ, hình, tệp và tài khoản nằm trong Supabase, nên sửa nội dung thì không phải động vào kho này.

## Dùng hằng ngày

1. Mở trang tạo, đăng nhập, chọn mục. Các mục xếp theo Bảng 6.1 của Sổ tay.
2. Thêm nội dung bằng hình, tệp, link hoặc chữ. Khung bên cạnh đổi theo ngay, chọn được cỡ điện thoại hoặc laptop.
3. Bấm **Lưu** (hoặc Ctrl+S) thì trang xem đổi theo. Phần chưa bấm Lưu vẫn được giữ cho lần sau, nhưng người xem chưa thấy.

Dòng chữ có `[Điền …]` là lời nhắc cho người viết, không bao giờ hiện ở trang xem.

Nên tải một bản sao lưu sau mỗi lần sửa lớn: nút ba gạch, **Tải bản sao lưu**. Tệp này có đủ chữ, hình, tệp đính kèm và nạp lại được bằng **Nạp từ tệp**.

## Tài khoản cho lớp

Tài khoản đầu tiên của dự án là người quản lý. Trong trang tạo, bấm nút ba gạch rồi **Lớp**:

- **Link mời**: gửi cho lớp, ai mở cũng tự tạo được tài khoản bằng email và mật khẩu của họ. Đủ người thì tắt "Nhận thêm người".
- **Quên mật khẩu**: bấm hình chìa khóa cạnh tên để cấp mật khẩu mới. Thư đặt lại mật khẩu của Supabase bản miễn phí chỉ tới được email của người quản trị dự án.
- **Khóa trang**: trang xem của người đó ẩn đi và họ không sửa được nữa, nội dung vẫn còn.
- **Xóa hẳn một tài khoản**: xóa thư mục của người đó trong [Storage](https://supabase.com/dashboard/project/afrmunwqgamxwpfdskdc/storage/buckets/tep), rồi xóa tài khoản trong [Users](https://supabase.com/dashboard/project/afrmunwqgamxwpfdskdc/auth/users). Không lấy lại được.

Mỗi người có 30 MB cho hình và tệp, cả dự án có 1 GB. Muốn đổi mức này thì chạy trong SQL Editor: `update public.lop set han_muc_mb = 20;`

Cả lớp đăng ký cùng lúc bằng một mạng Wi-Fi có thể bị chặn, vì Supabase chỉ nhận khoảng 30 lượt trong 5 phút từ cùng một mạng. Đợi 5 phút, dùng 4G, hoặc tăng mức này ở [Rate Limits](https://supabase.com/dashboard/project/afrmunwqgamxwpfdskdc/auth/rate-limits).

## Khi trang xem báo chưa mở được

Gói miễn phí của Supabase tạm dừng dự án nếu cả tuần gần như không có ai truy cập. Để tránh việc đó, [một việc tự động](.github/workflows/giu-supabase.yml) mở trang hai lần mỗi ngày.

- Supabase gửi thư báo dự án bị tạm dừng: mở [dự án](https://supabase.com/dashboard/project/afrmunwqgamxwpfdskdc), bấm Resume project. Dữ liệu vẫn còn, phục hồi được trong vòng một năm.
- GitHub gửi thư báo sắp tắt việc tự động (khi kho không có thay đổi trong 60 ngày): mở [thẻ Actions](https://github.com/Luong-Hoang-Phuc/CV/actions/workflows/giu-supabase.yml), bấm Enable workflow.

## Cài lại từ đầu

1. Tạo dự án Supabase, mở SQL Editor, dán toàn bộ [supabase/cai-dat.sql](supabase/cai-dat.sql) rồi chạy. Nâng cấp từ bản cũ cũng chạy đúng tệp này, nội dung được giữ nguyên.
2. Tạo tài khoản của người quản lý trong Authentication, mục Users, có bật Auto Confirm.
3. Để bật "Allow new users to sign up" ở [phần đăng nhập](https://supabase.com/dashboard/project/_/auth/providers) thì link mời mới dùng được. Người không có mã mời đăng ký được cũng không có trang nào để sửa.
4. Thêm địa chỉ trang tạo vào Redirect URLs ở [URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration), để thư "Quên mật khẩu" của người quản lý mở đúng trang.
5. Điền địa chỉ dự án và khóa công khai (publishable) vào [cau-hinh.js](cau-hinh.js). Không đưa khóa secret, service_role hay mật khẩu cơ sở dữ liệu vào kho này.

## Trong kho có gì

- `index.html`, `xem.html`, `js/xem.js`, `css/xem.css`: trang xem.
- `tao.html`, `js/tao.js`, `css/tao.css`: khung của trang tạo. Các phần của nó: `js/cua.js` (đăng nhập, đăng ký), `js/soan-dau.js` và `js/soan-muc.js` (các màn hình soạn), `js/xem-thu.js` (khung xem kế bên), `js/lop.js` (quản lý lớp), `js/ban-nhap.js` (hoàn tác, lưu), `js/sao-luu.js`.
- `js/du-lieu.js`: cấu trúc nội dung, các mục của Bảng 6.1, năm mức thành thạo, phần lọc trước khi đưa ra trang xem.
- `js/pdf.js`: xuất PDF theo từng mục.
- `js/kho.js`: đọc và ghi Supabase. Quyền của từng tài khoản nằm trong `supabase/cai-dat.sql`.
- `thu-vien`, `chu`: thư viện và phông chữ mã nguồn mở, giấy phép ghi trong `thu-vien/GHI-CHU.md`.
- `ban-cu`: trang cũ, giữ để xem lại.
