// Trước khi vào trang tạo: đăng nhập, tạo tài khoản bằng link mời, nhập mã lớp, đặt lại mật khẩu.
import { $, h, icon, sheet, closeLayer, toast, slug } from './chung.js';
import { field, button } from './bieu-mau.js';

const root = $('#trang');
const PASSWORD = 8;

/** Khung nhỏ giữa màn hình. */
export const card = (title, ...content) => root.replaceChildren(h('main', { class: 'cua' }, h('div', { class: 'cua-khung' }, h('h1', {}, title), content)));
export const plain = (title, text, ...actions) => card(title, h('p', {}, text), h('div', { class: 'hang-nut' }, actions));

/** Mã mời trong link người quản lý gửi: tao.html#lop=MA */
export const inviteCode = () => location.hash.match(/^#lop=([\w-]+)/)?.[1] || '';

const textField = (label, options) => field({ label, onInput: () => {}, ...options });
const mailField = (value = '') => textField('Email', { type: 'email', value, inputmode: 'email', autocomplete: 'username' });

function passwordField(label, autocomplete, hint) {
  const box = textField(label, { type: 'password', autocomplete, hint });
  const eye = h('button', { type: 'button', class: 'nut-tron mat-khau-mat', 'aria-label': 'Hiện mật khẩu', onclick: () => {
    const show = box.control.type === 'password';
    box.control.type = show ? 'text' : 'password';
    eye.setAttribute('aria-label', show ? 'Giấu mật khẩu' : 'Hiện mật khẩu');
    eye.replaceChildren(icon(show ? 'matTat' : 'mat'));
  } }, icon('mat'));
  const holder = h('div', { class: 'mat-khau' });
  box.control.replaceWith(holder);
  holder.append(box.control, eye);
  return box;
}

/** Biểu mẫu có nút gửi và chỗ báo lỗi. `run` ném lỗi thì lỗi hiện ngay dưới các ô. */
function form(fields, { label, run, extra }) {
  const problem = h('p', { class: 'loi', role: 'alert' });
  const go = button(label, undefined, { type: 'submit' });
  const fail = (error) => {
    problem.textContent = error.message;
    error.at?.control.focus();
  };
  return h('form', { class: 'dang-nhap', novalidate: true, onsubmit: async (event) => {
    event.preventDefault();
    problem.textContent = '';
    go.disabled = true;
    try { await run(); } catch (error) { fail(error); }
    go.disabled = false;
  } }, fields, problem, h('div', { class: 'dang-nhap-nut' }, go, extra?.(fail)));
}

/** Báo thiếu và đưa con trỏ tới đúng ô. */
const need = (box, ok, message) => { if (!ok(box.control.value.trim())) throw Object.assign(new Error(message), { at: box }); return box.control.value.trim(); };
const readMail = (box) => need(box, (v) => /^\S+@\S+\.\S+$/.test(v), 'Điền đúng địa chỉ email.');
const readPassword = (box) => { need(box, (v) => v.length >= PASSWORD, `Mật khẩu cần ít nhất ${PASSWORD} ký tự.`); return box.control.value; };

function loginForm({ store, email = '', onDone }) {
  const mail = mailField(email);
  const pass = passwordField('Mật khẩu', 'current-password');
  return form([mail, pass], {
    label: 'Đăng nhập',
    run: async () => {
      await store.signIn(readMail(mail), pass.control.value);
      await onDone();
    },
    extra: (fail) => h('button', { type: 'button', class: 'nut-chu', onclick: async () => {
      try {
        await store.sendReset(readMail(mail));
        toast('Nếu là tài khoản quản lý, thư đặt lại mật khẩu đang tới. Tài khoản khác thì nhắn người quản lý lớp cấp mật khẩu mới.', { time: 12000 });
      } catch (error) {
        fail(error.at || error.code === 'mang' || error.code === 'over_email_send_rate_limit' ? error : new Error('Nhắn người quản lý lớp cấp mật khẩu mới cho bạn.'));
      }
    } }, 'Quên mật khẩu'),
  });
}

function signUpForm({ store, code, onDone }) {
  const name = textField('Họ tên', { autocomplete: 'name' });
  const mail = mailField();
  const pass = passwordField('Mật khẩu', 'new-password', `Tự đặt, ít nhất ${PASSWORD} ký tự. Nhớ kỹ để lần sau vào sửa tiếp.`);
  const invite = textField('Mã lớp', { value: code, hint: code ? '' : 'Nằm trong link mời người quản lý lớp gửi.' });
  return [
    form([name, mail, pass, invite], {
      label: 'Tạo tài khoản',
      run: async () => {
        await store.signUp({
          name: need(name, Boolean, 'Điền họ tên.').normalize('NFC'), email: readMail(mail), password: readPassword(pass),
          code: need(invite, Boolean, 'Điền mã lớp.'),
        });
        await onDone();
      },
    }),
    h('p', { class: 'goi-y cua-chu' }, 'Người quản lý lớp thấy họ tên và email của bạn, cấp được mật khẩu mới khi bạn quên và khóa được trang khi cần.'),
  ];
}

/** Màn hình đầu tiên. `tab`: 'vao' (đăng nhập) hoặc 'tao' (tạo tài khoản). */
export function showDoor(store, onDone, tab = inviteCode() ? 'tao' : 'vao') {
  const content = tab === 'vao' ? loginForm({ store, onDone }) : signUpForm({ store, code: inviteCode(), onDone });
  const choose = (id, label) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => showDoor(store, onDone, id) }, label);
  card(tab === 'vao' ? 'Trang tạo portfolio' : 'Tạo portfolio của bạn',
    h('p', {}, tab === 'vao' ? 'Đăng nhập để soạn. Người xem không cần đăng nhập.' : 'Mỗi tài khoản là một portfolio riêng, chỉ bạn sửa được.'),
    h('div', { class: 'cua-the', role: 'tablist' }, choose('vao', 'Đăng nhập'), choose('tao', 'Tạo tài khoản')),
    content);
  if (matchMedia('(hover: hover)').matches) $('input', root)?.focus();
}

/** Đã đăng nhập nhưng tài khoản chưa có trang: cần mã lớp. */
export function showJoin(store, onDone) {
  const invite = textField('Mã lớp', { value: inviteCode() });
  card('Nhập mã lớp',
    h('p', {}, 'Tài khoản này chưa có portfolio. Mã lớp nằm trong link mời người quản lý lớp gửi.'),
    form([invite], {
      label: 'Vào lớp',
      run: async () => {
        const { user } = await store.session();
        await store.join(need(invite, Boolean, 'Điền mã lớp.'), slug(user.user_metadata?.ten || user.email.split('@')[0]));
        await onDone();
      },
      extra: () => h('button', { type: 'button', class: 'nut-chu', onclick: async () => { await store.signOut(); showDoor(store, onDone); } }, 'Đăng xuất'),
    }));
}

/** Mở link mời trên máy đang đăng nhập sẵn tài khoản khác, ví dụ máy dùng chung ở phòng máy. */
export function askWhoseAccount(store, email, onDone) {
  card('Máy này đang có người đăng nhập', h('p', {}, `Tài khoản đang mở là ${email}. Nếu không phải của bạn thì tạo tài khoản riêng.`),
    h('div', { class: 'cua-chon' },
      button('Tạo tài khoản của tôi', async () => { await store.signOut(); showDoor(store, onDone, 'tao'); }),
      button(`Vào bằng ${email}`, onDone, { className: 'nut-vien' })));
}

/** Phiên hết hạn giữa chừng: đăng nhập lại ngay trên trang, nội dung đang soạn vẫn còn. */
export function loginAgain(app) {
  if (loginAgain.layer) return;
  loginAgain.layer = sheet({
    title: 'Đăng nhập lại', className: 'tam-nho',
    body: [h('p', { class: 'goi-y' }, 'Phiên đăng nhập đã hết. Nội dung đang soạn vẫn còn trên máy này, đăng nhập lại là lưu tiếp.'),
      loginForm({ store: app.store, email: app.store.me.email, onDone: async () => { await closeLayer(loginAgain.layer); app.draft.save(); } })],
    onClose: () => { loginAgain.layer = null; },
  });
  $('input[type=password]', loginAgain.layer.dialog).focus();
}

export function askNewPassword(store) {
  const pass = passwordField('Mật khẩu mới', 'new-password', `Ít nhất ${PASSWORD} ký tự.`);
  const layer = sheet({
    title: 'Đặt mật khẩu mới', className: 'tam-nho',
    body: form([pass], {
      label: 'Lưu mật khẩu',
      run: async () => {
        await store.setPassword(readPassword(pass));
        await closeLayer(layer);
        toast('Đã đổi mật khẩu.');
      },
    }),
  });
  pass.control.focus();
}
