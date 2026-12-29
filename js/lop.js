// Dành cho người quản lý lớp: mở tài khoản cho lớp, link mời, danh sách tài khoản.
import { h, icon, sheet, confirmBox, toast, formatSize, prettyUrl } from './chung.js';
import { button, iconButton, toggle, redraw } from './bieu-mau.js';
import { dashboardUrl, pageUrl } from './kho.js';

export const inviteUrl = (code) => new URL(`tao.html#lop=${code}`, location.href.split(/[?#]/)[0]).href;

export async function copyText(text, done = 'Đã chép.') {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Trình duyệt không cho chép. Bôi đen rồi chép tay.', { tone: 'loi' }); }
}

const when = (time) => (time ? `Lưu lần cuối ${new Date(time).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}` : 'Chưa bấm Lưu lần nào');

/** Các bước chạy mã cài đặt mới trên Supabase. Chỉ hiện khi dự án còn ở bản một tài khoản. */
export function openUpgrade(app) {
  const copy = button('Chép mã cài đặt', async () => {
    try {
      const response = await fetch('supabase/cai-dat.sql', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      await copyText(await response.text(), 'Đã chép mã cài đặt.');
    } catch { toast('Chưa tải được mã cài đặt. Kiểm tra mạng rồi thử lại.', { tone: 'loi' }); }
  }, { name: 'giay', className: 'nut-vien nut-nho' });
  const done = button('Đã chạy xong', async () => {
    done.disabled = true;
    try {
      await app.draft.save();
      await app.store.open();
      if (app.store.me.old) toast('Chưa thấy bảng mới. Kiểm tra lại đã bấm Run chưa, chờ vài giây rồi bấm lại.', { tone: 'loi' });
      else { location.reload(); return; }
    } catch (error) { toast(error.message, { tone: 'loi' }); }
    done.disabled = false;
  });
  sheet({
    title: 'Mở tài khoản cho lớp', className: 'tam-nho',
    body: [
      h('p', {}, 'Làm một lần. Sau đó mỗi người có một portfolio, một kho tệp và một link xem riêng, không ai sửa được của ai.'),
      h('ol', { class: 'cac-buoc' },
        h('li', {}, copy),
        h('li', {}, h('a', { class: 'nut nut-vien nut-nho', href: dashboardUrl('sql/new'), target: '_blank', rel: 'noopener' }, 'Mở SQL Editor của Supabase', icon('ngoai'))),
        h('li', {}, 'Dán vào ô trống (Ctrl+V) rồi bấm Run. Supabase cảnh báo có lệnh xóa thì vẫn cho chạy: mã chỉ bỏ quyền cũ để thay bằng quyền mới, nội dung của bạn được chép sang.'),
        h('li', {}, 'Quay lại đây bấm nút bên dưới.')),
    ],
    footer: done,
  });
}

export async function openClass(app) {
  let info;
  let open = true;
  const load = async () => { [info, open] = await Promise.all([app.store.classroom(), app.store.signUpOpen()]); };
  try { await load(); } catch (error) { toast(error.message, { tone: 'loi' }); return; }
  const layer = sheet({ title: 'Lớp', className: 'tam-lop', body: '' });

  const act = async (work, message) => {
    try { await work(); await load(); draw(); if (message) toast(message); } catch (error) { toast(error.message, { tone: 'loi' }); }
  };

  const person = (one) => h('li', { class: one.khoa ? 'nguoi nguoi-khoa' : 'nguoi' },
    h('div', { class: 'nguoi-chu' },
      h('b', {}, one.ten || 'Chưa điền họ tên', one.quan_ly && h('span', { class: 'nhan-nho' }, 'Quản lý'), one.khoa && h('span', { class: 'nhan-nho' }, 'Đang khóa')),
      h('small', {}, one.email), h('small', {}, when(one.luu_luc))),
    one.dang_hien && h('a', { class: 'nut-tron', href: pageUrl(one.quan_ly ? '' : one.duong_dan), target: '_blank', rel: 'noopener', title: 'Mở trang xem', 'aria-label': `Mở trang xem của ${one.ten || one.email}` }, icon('ngoai')),
    !one.quan_ly && iconButton('chiaKhoa', `Cấp mật khẩu mới cho ${one.ten || one.email}`, () => givePassword(one)),
    !one.quan_ly && iconButton('khoa', one.khoa ? 'Mở khóa trang này' : 'Khóa trang này', () => lock(one), { pressed: one.khoa }));

  async function givePassword(one) {
    const ok = await confirmBox({ title: 'Cấp mật khẩu mới?', message: `Mật khẩu cũ của ${one.ten || one.email} hết dùng được ngay và người đó bị đăng xuất. Bạn gửi mật khẩu mới cho họ.`, ok: 'Cấp mật khẩu mới' });
    if (!ok) return;
    try {
      const password = await app.store.newPassword(one.id);
      sheet({
        title: 'Mật khẩu mới', className: 'tam-nho',
        body: [h('p', {}, `Gửi cho ${one.ten || one.email}. Mật khẩu này chỉ hiện một lần. Vào được rồi thì họ nên tự đổi ở nút ba gạch, Đổi mật khẩu.`), h('p', { class: 'mat-khau-moi' }, password)],
        footer: button('Chép mật khẩu', () => copyText(password, 'Đã chép mật khẩu.'), { name: 'giay' }),
      });
    } catch (error) { toast(error.message, { tone: 'loi' }); }
  }

  async function lock(one) {
    if (!one.khoa && !await confirmBox({ title: 'Khóa trang này?', message: `Trang xem của ${one.ten || one.email} sẽ ẩn và người đó không sửa được nữa. Nội dung vẫn còn, mở khóa lúc nào cũng được.`, ok: 'Khóa' })) return;
    act(() => app.store.lock(one.id, !one.khoa), one.khoa ? 'Đã mở khóa.' : 'Đã khóa.');
  }

  const draw = () => {
    const link = inviteUrl(info.ma);
    redraw(layer.body, () => layer.body.replaceChildren(...[
      h('section', { class: 'moi' },
        h('h3', {}, 'Link mời'),
        h('p', { class: 'goi-y' }, 'Gửi link này cho lớp. Ai mở link cũng tạo được một portfolio riêng, bằng email và mật khẩu của họ.'),
        info.mo ? [
          h('p', { class: 'moi-link' }, prettyUrl(link)),
          h('div', { class: 'hang-nut' },
            button('Chép link mời', () => copyText(link, 'Đã chép link mời.'), { name: 'link' }),
            button('Mã QR', async () => {
              const { qrElement } = await import('./ma-qr.js');
              sheet({ title: 'Quét để vào lớp', className: 'tam-nho', body: h('div', { class: 'qr qr-lon' }, qrElement(link, 'Mã QR của link mời')) });
            }, { name: 'qr', className: 'nut-vien' }),
            button('Đổi mã mới', async () => {
              if (await confirmBox({ title: 'Đổi mã mời?', message: 'Link mời cũ sẽ hết dùng. Người đã có tài khoản không bị ảnh hưởng.', ok: 'Đổi mã' })) act(() => app.store.setClass({ newCode: true }), 'Đã đổi. Gửi lại link mời mới.');
            }, { className: 'nut-vien' })),
        ] : h('p', { class: 'loi-nhan' }, 'Đang ngừng nhận nên link mời chưa dùng được.'),
        toggle({ label: 'Nhận thêm người', checked: info.mo, onChange: (on) => act(() => app.store.setClass({ open: on }), on ? 'Link mời dùng được trở lại.' : 'Đã ngừng nhận thêm người.') })),
      !open && h('p', { class: 'loi-nhan' }, 'Supabase đang tắt đăng ký nên chưa ai tạo được tài khoản. Mở trang này, bật “Allow new users to sign up” rồi bấm Save.',
        h('a', { class: 'nut nut-vien nut-nho', href: dashboardUrl('auth/providers'), target: '_blank', rel: 'noopener' }, 'Mở cài đặt đăng ký', icon('ngoai'))),
      h('section', {},
        h('h3', {}, `${info.nguoi.length} tài khoản`),
        h('ul', { class: 'ds-nguoi' }, info.nguoi.map(person)),
        info.nguoi.length === 1 && h('p', { class: 'trong' }, 'Chưa ai vào lớp.')),
      h('section', {},
        h('h3', {}, 'Dung lượng chung'),
        h('progress', { max: '1', value: String(Math.min(1, info.tong / 1024 ** 3)) }),
        h('p', { class: 'goi-y' }, `Cả lớp đang dùng ${formatSize(info.tong) || '0 KB'} trong 1 GB của gói Supabase miễn phí. Mỗi người được ${formatSize(info.han_muc)}.`)),
    ].filter(Boolean)));
  };
  draw();
}
