// Trang tạo portfolio: đăng nhập, soạn, xem thử, kiểm tra rồi đăng.
import { $, h, icon, sheet, openLayer, closeLayer, topLayer, confirmBox, toast, debounce, saveBlob, safeUrl, prettyUrl, formatSize } from './chung.js';
import { openStore, isConfigured, fileUrl } from './kho.js';
import { Draft } from './ban-nhap.js';
import { Uploads } from './tai-len.js';
import {
  PROFILE_PARTS, THEMES, newFact, newLink, newSection, normalize, publicCopy, checklist, setCheck, reminders, contrast, usedPaths, countSentences,
} from './du-lieu.js';
import { field, iconButton, button, pickFiles, redraw, sortable, reorder, whenNotTyping } from './bieu-mau.js';
import { sectionPane, openItem, addFiles, addLinks, addText, parseLinks, findSection, findItem, jobRow, pasteRich } from './soan-muc.js';
import { isImage, storeImage, storeFile } from './nap.js';
import { htmlToText } from './van-ban.js';

const root = $('#trang');
const siteUrl = new URL('./', location.href).href;
const narrow = matchMedia('(max-width: 899px)');
const roomy = matchMedia('(min-width: 1340px)');
const plain = (title, text, ...actions) => root.replaceChildren(h('main', { class: 'cua' }, h('div', { class: 'cua-khung' }, h('h1', {}, title), h('p', {}, text), actions)));

let store;
let current = ''; // mục đang mở; bỏ trống là đang ở danh sách (điện thoại)
let paneLayer = null;
let ui = null;

const app = {
  store: null, draft: null, uploads: new Uploads(), openItemId: null,
  drawItem() {}, drawPane, goHome, goTo, undo, redo, importBackup,
  scroller: () => (narrow.matches ? document.scrollingElement : ui.pane),
  /** Dòng trạng thái lưu, bấm vào để lưu ngay. */
  statusLine: () => h('button', { class: `luu ${app.draft.status === 'loi' ? 'luu-loi' : ''}`, type: 'button', onclick: () => app.draft.save() }, app.draft.statusText),
};

// --- Đăng nhập ---------------------------------------------------------------------------

function loginForm({ email = '', onDone }) {
  const problem = h('p', { class: 'loi', role: 'alert' });
  const mail = field({ label: 'Email', type: 'email', value: email, inputmode: 'email', autocomplete: 'username', onInput: () => {} });
  const pass = passwordField('Mật khẩu', 'current-password');
  const go = button('Đăng nhập', undefined, { type: 'submit' });
  const forgot = h('button', { type: 'button', class: 'nut-chu', onclick: async () => {
    const address = mail.control.value.trim();
    if (!address) { problem.textContent = 'Điền email rồi bấm lại.'; mail.control.focus(); return; }
    try {
      await store.sendReset(address);
      toast('Đã gửi thư đặt lại mật khẩu. Mở thư và bấm link trong đó.', { time: 9000 });
    } catch (error) { problem.textContent = error.message; }
  } }, 'Quên mật khẩu');
  return h('form', { class: 'dang-nhap', onsubmit: async (event) => {
    event.preventDefault();
    problem.textContent = '';
    go.disabled = true;
    try {
      await store.signIn(mail.control.value.trim(), pass.control.value);
      await onDone();
    } catch (error) {
      problem.textContent = error.message;
    }
    go.disabled = false;
  } }, mail, pass, problem, h('div', { class: 'dang-nhap-nut' }, go, forgot));
}

function passwordField(label, autocomplete) {
  const box = field({ label, type: 'password', autocomplete, onInput: () => {} });
  const eye = h('button', { type: 'button', class: 'nut-tron mat-khau-mat', 'aria-label': 'Hiện mật khẩu', onclick: () => {
    const show = box.control.type === 'password';
    box.control.type = show ? 'text' : 'password';
    eye.setAttribute('aria-label', show ? 'Giấu mật khẩu' : 'Hiện mật khẩu');
    eye.replaceChildren(icon(show ? 'matTat' : 'mat'));
  } }, icon('mat'));
  box.classList.add('mat-khau');
  box.append(eye);
  return box;
}

function showLogin() {
  root.replaceChildren(h('main', { class: 'cua' }, h('div', { class: 'cua-khung' },
    h('h1', {}, 'Trang tạo portfolio'),
    h('p', {}, 'Đăng nhập để soạn và đăng. Người xem không cần đăng nhập.'),
    loginForm({ onDone: enter }),
    h('a', { class: 'cua-xem', href: './' }, 'Mở trang xem', icon('ngoai')))));
}

/** Phiên hết hạn giữa chừng: đăng nhập lại ngay trên trang, nội dung đang soạn vẫn còn. */
function loginAgain() {
  if (loginAgain.layer) return;
  loginAgain.layer = sheet({
    title: 'Đăng nhập lại', className: 'tam-nho',
    body: [h('p', { class: 'goi-y' }, 'Phiên đăng nhập đã hết hạn. Nội dung đang soạn vẫn còn trên máy này.'),
      loginForm({ email: app.email, onDone: async () => { await closeLayer(loginAgain.layer); app.draft.save(); } })],
    onClose: () => { loginAgain.layer = null; },
  });
  $('input[type=password]', loginAgain.layer.dialog).focus();
}

function askNewPassword() {
  const pass = passwordField('Mật khẩu mới', 'new-password');
  const problem = h('p', { class: 'loi', role: 'alert' });
  const layer = sheet({
    title: 'Đặt mật khẩu mới', className: 'tam-nho',
    body: h('form', { class: 'dang-nhap', onsubmit: async (event) => {
      event.preventDefault();
      problem.textContent = '';
      if (pass.control.value.length < 8) { problem.textContent = 'Dùng ít nhất 8 ký tự.'; return; }
      try {
        await store.setPassword(pass.control.value);
        await closeLayer(layer);
        toast('Đã đổi mật khẩu.');
      } catch (error) { problem.textContent = error.message; }
    } }, pass, problem, button('Lưu mật khẩu', undefined, { type: 'submit' })),
  });
}

// --- Khởi động -----------------------------------------------------------------------------

async function start() {
  if (window.top !== window) { plain('Không mở được ở đây', 'Mở trang tạo trong một tab riêng của trình duyệt.'); return; }
  if (!isConfigured) { plain('Chưa nối kho dữ liệu', 'Điền địa chỉ và khóa công khai của Supabase vào tệp cau-hinh.js.'); return; }
  try {
    store = await openStore();
    app.store = store;
    store.onAuth((event) => { if (event === 'PASSWORD_RECOVERY') askNewPassword(); });
    if (await store.session()) await enter();
    else showLogin();
  } catch (error) {
    console.error(error);
    plain('Chưa mở được trang tạo', error.message, button('Thử lại', () => location.reload()));
  }
}

async function enter() {
  let rows;
  try {
    if (!await store.isOwner()) {
      plain('Tài khoản này không sửa được', 'Chỉ tài khoản được tạo đầu tiên trong Supabase mới là chủ trang.',
        button('Dùng tài khoản khác', async () => { await store.signOut(); showLogin(); }));
      return;
    }
    rows = await store.load();
    app.email = (await store.session())?.user.email;
  } catch (error) {
    if (error.code === 'het-phien') { await store.signOut(); showLogin(); return; }
    plain('Chưa mở được bản nháp', error.message, button('Thử lại', () => location.reload()),
      button('Đăng xuất', async () => { await store.signOut(); showLogin(); }, { className: 'nut-vien' }));
    return;
  }
  const draft = new Draft(store, rows);
  app.draft = draft;
  buildShell();
  draft.subscribe(onDraftEvent);
  app.uploads.subscribe((target) => { if (target === 'anh' || target === 'cv' || !app.openItemId) whenNotTyping(drawPane); });
  app.uploads.onError = (error) => { if (error.code === 'het-phien') loginAgain(); };
  const wanted = location.hash.slice(1);
  current = paneExists(wanted) ? wanted : narrow.matches ? '' : 'anh';
  if (current && narrow.matches) { const id = current; current = ''; history.replaceState(null, '', location.pathname); goTo(id); } else show();
  restoreLeftover(rows.draft);
}

function restoreLeftover(server) {
  const { draft } = app;
  const saved = draft.leftover();
  if (!saved) return;
  if (saved.rev === draft.rev) {
    draft.replace('Lấy lại phần chưa lưu', saved.data);
    toast('Đã lấy lại phần chưa kịp lưu lần trước.', { action: 'Bỏ', onAction: undo });
  } else {
    askConflict(server, () => draft.replace('Lấy bản trên máy này', saved.data), () => {
      draft.pushStep({ label: 'Bỏ bản chưa lưu', text: JSON.stringify(normalize(saved.data)) });
      draft.clearBackup();
      drawBar();
    });
  }
}

function askConflict(server, keepMine, takeServer) {
  if (askConflict.layer) return;
  const time = server?.updated_at ? new Date(server.updated_at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '';
  let choice = null;
  const pick = (fn) => () => { choice = fn; closeLayer(askConflict.layer); };
  askConflict.layer = sheet({
    title: 'Bản nháp đã được sửa ở nơi khác', className: 'tam-nho',
    body: h('p', {}, `Một cửa sổ hoặc máy khác vừa lưu bản nháp${time ? ` lúc ${time}` : ''}. Chọn bản muốn giữ. Bản kia vẫn lấy lại được bằng nút Hoàn tác.`),
    footer: [button('Lấy bản mới lưu', pick(takeServer), { className: 'nut-vien' }), button('Giữ bản đang soạn', pick(keepMine))],
    onClose: () => { askConflict.layer = null; choice?.(); },
  });
}

function onDraftEvent(event) {
  const { draft } = app;
  if (event.type === 'thay') {
    if (current && !paneExists(current)) goHome();
    drawPane();
  }
  if (event.type === 'loi-luu') {
    const { code, message } = event.error;
    if (code === 'het-phien') loginAgain();
    else if (code === 'xung-dot') {
      const server = draft.serverDraft;
      askConflict(server, () => { draft.pushStep({ label: 'Ghi đè bản ở nơi khác', text: JSON.stringify(normalize(server?.data)) }); draft.keepMine(server); }, () => draft.takeServer(server));
    } else if (code === 'mang') {
      if (!app.offline) toast('Mất mạng. Phần đang soạn vẫn giữ trên máy này và tự lưu khi có mạng lại.', { tone: 'loi' });
      app.offline = true;
      retrySoon();
    } else toast(message, { tone: 'loi' });
  }
  if (draft.status === 'da-luu') app.offline = false;
  drawBar();
  if (event.type !== 'trang-thai') refreshSoon();
}

/** Danh sách mục và chấm "có thay đổi chưa đăng": gõ phím nào cũng tính lại thì phí, nên gom lại. */
const refreshSoon = debounce(() => { drawNav(); drawDot(); }, 200);
const drawDot = () => root.classList.toggle('co-moi', app.draft.unpublished);

const retrySoon = debounce(() => { if (app.draft.unsaved) app.draft.save(); }, 12000);
window.addEventListener('online', () => { if (app.draft?.unsaved) app.draft.save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && app.draft?.unsaved) { app.draft.backup(); app.draft.save(); } });
window.addEventListener('beforeunload', (event) => {
  if (!app.draft) return;
  if (app.draft.unsaved) app.draft.backup();
  if (app.draft.unsaved || app.uploads.busy) event.preventDefault();
});

// --- Khung trang ------------------------------------------------------------------------------

function buildShell() {
  const status = app.statusLine();
  ui = {
    back: iconButton('trai', 'Về danh sách mục', goHome, { className: 'nut-ve' }),
    title: h('p', { class: 'thanh-ten' }),
    status,
    undo: iconButton('hoanTac', 'Hoàn tác (Ctrl+Z)', undo),
    redo: iconButton('lamLai', 'Làm lại (Ctrl+Y)', redo),
    dot: h('i', { class: 'cham', hidden: true }),
    nav: h('nav', { class: 'danh-muc', 'aria-label': 'Các mục của portfolio' }),
    pane: h('main', { class: 'ban-soan', tabindex: '-1' }),
    side: h('aside', { class: 'ben', 'aria-label': 'Xem thử' }),
  };
  const actions = () => [
    button('Xem thử', openPreview, { name: 'mat', className: 'nut-vien nut-xem-thu' }),
    h('button', { class: 'nut nut-dang', type: 'button', onclick: openPublish }, 'Đăng', h('i', { class: 'cham' })),
  ];
  root.replaceChildren(
    h('header', { class: 'thanh' },
      ui.back,
      h('div', { class: 'thanh-chu' }, ui.title, status),
      ui.undo, ui.redo,
      h('div', { class: 'thanh-nut' }, actions()),
      iconButton('thucDon', 'Thêm lựa chọn', openMenu)),
    h('div', { class: 'ban' }, ui.nav, ui.pane, ui.side),
    h('div', { class: 'thanh-duoi' }, actions()));
  drawBar();
  drawNav();
  drawDot();
  syncSide();
}

function drawBar() {
  if (!ui) return;
  const { draft } = app;
  ui.undo.disabled = !draft.undoSteps.length;
  ui.redo.disabled = !draft.redoSteps.length;
  document.querySelectorAll('.luu').forEach((el) => {
    el.textContent = draft.statusText;
    el.classList.toggle('luu-loi', draft.status === 'loi');
  });
  ui.title.textContent = current && narrow.matches ? paneTitle(current) : 'Trang tạo portfolio';
}

function paneTitle(id) {
  return PROFILE_PARTS.find((p) => p.id === id)?.title || { mau: 'Màu trang', 'kiem-tra': 'Danh mục kiểm tra' }[id] || findSection(app.draft.data, id)?.title || '';
}
const paneExists = (id) => Boolean(id && (PROFILE_PARTS.some((p) => p.id === id) || id === 'mau' || id === 'kiem-tra' || findSection(app.draft.data, id)));

function goTo(id) {
  current = id;
  if (narrow.matches && !paneLayer) {
    paneLayer = openLayer({ hash: id, onClose: () => { paneLayer = null; if (narrow.matches) { current = ''; show(); } } });
  } else if (location.hash.slice(1) !== id) history.pushState(history.state, '', `#${id}`);
  show();
  ui.preview?.show(id);
  if (narrow.matches) window.scrollTo({ top: 0, behavior: 'instant' });
  else ui.pane.scrollTop = 0;
}

function goHome() {
  if (paneLayer) return closeLayer(paneLayer);
  current = narrow.matches ? '' : 'anh';
  history.replaceState(history.state, '', location.pathname);
  show();
  return Promise.resolve();
}

function show() {
  root.classList.toggle('dang-soan', Boolean(current));
  drawBar();
  drawNav();
  drawPane();
}

function drawPane() {
  if (!ui) return;
  if (!current) { ui.pane.replaceChildren(); return; }
  const parts = { anh: portraitPane, 'gioi-thieu': introPane, 'lien-he': contactPane, mau: themePane, 'kiem-tra': checkPane };
  const content = parts[current] ? parts[current]() : findSection(app.draft.data, current) ? sectionPane(app, current) : [];
  redraw(ui.pane, () => ui.pane.replaceChildren(h('div', { class: 'to' }, content)));
  drawNav();
}

// Máy tính: nút Back của trình duyệt quay về mục vừa mở trước đó.
window.addEventListener('popstate', () => {
  const id = location.hash.slice(1);
  if (!ui || narrow.matches || id === current || !paneExists(id)) return;
  current = id;
  show();
});

narrow.addEventListener('change', () => { if (ui) { if (!narrow.matches && !current) current = 'anh'; show(); } });
roomy.addEventListener('change', () => { if (ui) syncSide(); });

/** Cột xem thử bên phải, chỉ có trên màn hình rộng. */
function syncSide() {
  if (roomy.matches && !ui.preview) {
    ui.preview = createPreview();
    ui.side.replaceChildren(ui.preview.frame);
  } else if (!roomy.matches && ui.preview) {
    ui.preview.stop();
    ui.preview = null;
    ui.side.replaceChildren();
  }
}

// --- Danh sách mục, đúng thứ tự Bảng 6.1 -------------------------------------------------------

function partState(id) {
  const { profile } = app.draft.data;
  if (id === 'anh') {
    const missing = [!profile.avatar && 'ảnh', !profile.name.trim() && 'họ tên', !profile.headline.trim() && 'tiêu đề nghề'].filter(Boolean);
    return missing.length ? { text: `Thiếu ${missing.join(', ')}` } : { text: 'Đủ', ok: true };
  }
  if (id === 'gioi-thieu') {
    const count = countSentences(profile.intro);
    return count ? { text: `${count} câu`, ok: count >= 2 } : { text: 'Chưa viết' };
  }
  const missing = [!profile.email.trim() && 'email', !profile.phone.trim() && 'điện thoại', !profile.cv && 'tệp CV'].filter(Boolean);
  return missing.length ? { text: `Thiếu ${missing.join(', ')}` } : { text: 'Đủ', ok: true };
}

function navRow({ id, title, text, ok, number, movable }) {
  return h('div', { class: 'dm-hang', dataset: { id } },
    h('button', { class: 'dm-mo', type: 'button', 'aria-current': current === id ? 'true' : undefined, onclick: () => goTo(id) },
      h('span', { class: `dm-so ${ok ? 'du' : ''}` }, ok ? icon('dung') : number),
      h('span', { class: 'dm-chu' }, h('b', {}, title || 'Mục chưa đặt tên'), h('small', {}, text))),
    movable && iconButton('nam', `Kéo để đổi thứ tự mục ${title}`, () => {}, { className: 'tay-nam' }));
}

function drawNav() {
  if (!ui) return;
  const { data } = app.draft;
  const movable = h('div', { class: 'dm-nhom' }, data.sections.map((section, i) => {
    const count = section.items.filter((it) => it.on).length;
    return navRow({
      id: section.id, title: section.title, number: String(i + 4), movable: true, ok: section.on && count > 0,
      text: !section.on ? 'Đang ẩn' : count ? `${count} nội dung` : 'Chưa có nội dung',
    });
  }));
  sortable(movable, {
    handle: '.tay-nam', scroller: () => (narrow.matches ? document.scrollingElement : ui.nav),
    onDrop: (ids) => app.draft.change('Đổi thứ tự mục', (d) => reorder(d.sections, ids)),
  });
  const rows = checklist(data);
  const done = rows.filter((r) => r.ok).length;
  const empty = !data.profile.name.trim() && !data.sections.some((s) => s.items.length);
  redraw(ui.nav, () => ui.nav.replaceChildren(...[
    empty && h('div', { class: 'bat-dau' },
      h('p', {}, 'Có sẵn bản nháp trong tệp thì nạp vào, hoặc điền từng mục bên dưới.'),
      button('Nạp bản nháp từ tệp', pickBackup, { name: 'taiLen' })),
    h('div', { class: 'dm-nhom' }, PROFILE_PARTS.map((part, i) => navRow({ id: part.id, title: part.title, number: String(i + 1), ...partState(part.id) }))),
    movable,
    button('Thêm mục', addSection, { name: 'cong', className: 'nut-vien nut-them' }),
    h('div', { class: 'dm-nhom dm-duoi' },
      h('div', { class: 'dm-hang' }, h('button', { class: 'dm-mo', type: 'button', 'aria-current': current === 'kiem-tra' ? 'true' : undefined, onclick: () => goTo('kiem-tra') },
        h('span', { class: `dm-so ${done === rows.length ? 'du' : ''}` }, icon('dung')),
        h('span', { class: 'dm-chu' }, h('b', {}, 'Danh mục kiểm tra'), h('small', {}, `Đạt ${done}/${rows.length} dòng của mục 6.6`)))),
      h('div', { class: 'dm-hang' }, h('button', { class: 'dm-mo', type: 'button', 'aria-current': current === 'mau' ? 'true' : undefined, onclick: () => goTo('mau') },
        h('span', { class: 'dm-so', style: { background: data.theme.bg, color: data.theme.text } }, icon('mau')),
        h('span', { class: 'dm-chu' }, h('b', {}, 'Màu trang'), h('small', {}, 'Màu nền, nút và chữ'))))),
  ].filter(Boolean)));
}

function addSection() {
  const name = field({ label: 'Tên mục', placeholder: 'Ví dụ: Đồ án trong trường', onInput: (v) => { go.disabled = !v.trim(); } });
  const submit = () => {
    const title = name.control.value.trim();
    if (!title) return;
    const section = newSection(title);
    closeLayer(layer).then(() => { app.draft.change(`Thêm mục ${title}`, (d) => d.sections.push(section)); goTo(section.id); });
  };
  const go = button('Thêm mục', submit, { disabled: true });
  name.control.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
  const layer = sheet({ title: 'Thêm mục', className: 'tam-nho', body: name, footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), go] });
  name.control.focus();
}

// --- Dòng 1 đến 3 của Bảng 6.1 ---------------------------------------------------------------------

const editProfile = (label, fn, key) => app.draft.change(label, (d) => fn(d.profile), { key });
const paneHead = (id) => {
  const part = PROFILE_PARTS.find((p) => p.id === id);
  return h('header', { class: 'o-dau' }, h('h2', {}, part.title), h('p', { class: 'goi-y' }, part.hint));
};
const profileField = (key, options) => field({ value: app.draft.data.profile[key], key, onInput: (v) => editProfile(`Sửa ${options.label.toLowerCase()}`, (p) => { p[key] = v; }, key), ...options });

function setAvatar(file) {
  app.uploads.add({
    target: 'anh', kind: 'hinh', name: file.name, preview: URL.createObjectURL(file),
    run: (onProgress) => storeImage(store, file, onProgress),
    done: (image) => { editProfile('Đổi ảnh chân dung', (p) => { p.avatar = image; }); drawPane(); },
  });
}

function portraitPane() {
  const { profile } = app.draft.data;
  const jobs = app.uploads.of('anh');
  const pick = async () => { const [file] = await pickFiles({ accept: 'image/*' }); if (file) setAvatar(file); };
  return [
    paneHead('anh'),
    h('div', { class: 'anh-khung' },
      h('button', { class: 'anh-o', type: 'button', 'aria-label': 'Chọn ảnh chân dung', onclick: pick },
        profile.avatar ? h('img', { src: fileUrl(profile.avatar, { thumb: true }), alt: 'Ảnh chân dung' }) : [icon('hinh'), 'Chọn ảnh']),
      h('div', { class: 'anh-chu' },
        h('p', {}, 'Ảnh dọc, thấy rõ mặt, nền gọn. Ảnh nằm ở mặt trước của hộp trên trang xem.'),
        h('div', { class: 'hang-nut' }, button(profile.avatar ? 'Đổi ảnh' : 'Chọn ảnh', pick, { className: 'nut-vien nut-nho' }),
          profile.avatar && button('Bỏ ảnh', () => { editProfile('Bỏ ảnh chân dung', (p) => { p.avatar = null; }); drawPane(); }, { className: 'nut-vien nut-nho' })),
        jobs.map((job) => jobRow(app, job)))),
    profileField('name', { label: 'Họ tên', autocomplete: 'name' }),
    profileField('headline', { label: 'Tiêu đề nghề', placeholder: 'Ví dụ: Kỹ thuật viên Trước in — Quản lý màu', max: 70 }),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'Thông tin thêm'),
        button('Thêm dòng', () => { editProfile('Thêm dòng thông tin', (p) => p.facts.push(newFact())); drawPane(); }, { name: 'cong', className: 'nut-vien nut-nho' })),
      profile.facts.map((fact) => {
        const change = (name, value) => editProfile('Sửa thông tin', (p) => { const f = p.facts.find((x) => x.id === fact.id); if (f) f[name] = value; }, `${fact.id}-${name}`);
        return h('div', { class: `tt-hang ${fact.on ? '' : 'hang-an'}` },
          h('input', { class: 'o tt-nhan', value: fact.label, placeholder: 'Tên dòng', 'aria-label': 'Tên dòng', lang: 'vi', dataset: { khoa: `${fact.id}-l` }, oninput: (e) => change('label', e.target.value.normalize('NFC')) }),
          h('input', { class: 'o', value: fact.value, placeholder: 'Nội dung', 'aria-label': fact.label || 'Nội dung', lang: 'vi', dataset: { khoa: `${fact.id}-v` }, oninput: (e) => change('value', e.target.value.normalize('NFC')) }),
          iconButton(fact.on ? 'mat' : 'matTat', fact.on ? 'Đang hiện, bấm để ẩn' : 'Đang ẩn, bấm để hiện', () => { editProfile(fact.on ? 'Ẩn dòng' : 'Hiện dòng', (p) => { const f = p.facts.find((x) => x.id === fact.id); f.on = !f.on; }); drawPane(); }, { pressed: fact.on }),
          iconButton('xoa', 'Xóa dòng này', () => { editProfile('Xóa dòng thông tin', (p) => { p.facts = p.facts.filter((f) => f.id !== fact.id); }); drawPane(); }));
      }),
      h('p', { class: 'o-goi-y' }, 'Mã số sinh viên nên để ẩn, nhà tuyển dụng không cần.')),
  ];
}

function introPane() {
  const count = h('p', { class: 'o-goi-y', 'aria-live': 'polite' });
  const update = (text) => { const n = countSentences(text); count.textContent = n ? `Đang có ${n} câu.` : ''; };
  update(app.draft.data.profile.intro);
  const area = field({
    label: 'Giới thiệu', value: app.draft.data.profile.intro, key: 'intro', rows: 7,
    placeholder: 'Định hướng nghề là gì, làm tốt việc gì (nêu máy, phần mềm, con số), mục tiêu gần nhất.',
    onInput: (v) => { editProfile('Sửa giới thiệu', (p) => { p.intro = v; }, 'intro'); update(v); },
  });
  pasteRich(area.control);
  return [paneHead('gioi-thieu'), area, count];
}

function contactPane() {
  const { profile } = app.draft.data;
  const jobs = app.uploads.of('cv');
  const pick = async () => {
    const [file] = await pickFiles({ accept: '.pdf,.doc,.docx' });
    if (!file) return;
    app.uploads.add({
      target: 'cv', kind: 'tep', name: file.name, run: (onProgress) => storeFile(store, file, onProgress),
      done: (ref) => { editProfile('Đổi tệp CV', (p) => { p.cv = ref; }); drawPane(); },
    });
  };
  return [
    paneHead('lien-he'),
    profileField('email', { label: 'Email', type: 'email', inputmode: 'email', placeholder: 'Nên dùng email có họ tên' }),
    profileField('phone', { label: 'Số điện thoại', type: 'tel', inputmode: 'tel' }),
    profileField('place', { label: 'Khu vực làm việc', placeholder: 'Ví dụ: TP. Hồ Chí Minh' }),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'Tệp CV'), button(profile.cv ? 'Đổi tệp' : 'Chọn tệp', pick, { name: 'tep', className: 'nut-vien nut-nho' })),
      profile.cv ? h('div', { class: 'tep-hang' }, icon('tep'),
        h('div', { class: 'tep-o' }, h('b', {}, profile.cv.name), h('div', { class: 'tep-nut' }, h('small', {}, formatSize(profile.cv.size)), h('a', { href: fileUrl(profile.cv), target: '_blank', rel: 'noopener' }, 'Mở'))),
        iconButton('xoa', 'Bỏ tệp CV', () => { editProfile('Bỏ tệp CV', (p) => { p.cv = null; }); drawPane(); }))
        : !jobs.length && h('p', { class: 'trong' }, 'Nên dùng PDF. Trang xem sẽ có nút Tải CV.'),
      jobs.map((job) => jobRow(app, job))),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'LinkedIn, Zalo, mạng xã hội'),
        button('Thêm link', () => { editProfile('Thêm link liên hệ', (p) => p.links.push(newLink())); drawPane(); }, { name: 'link', className: 'nut-vien nut-nho' })),
      profile.links.map((link) => {
        const change = (name, value) => editProfile('Sửa link liên hệ', (p) => { const l = p.links.find((x) => x.id === link.id); if (l) l[name] = value; }, `${link.id}-${name}`);
        const note = h('small', { class: 'o-goi-y' });
        const check = (raw) => { note.textContent = raw.trim() && !safeUrl(raw) ? 'Link chưa đúng nên sẽ không hiện ở trang xem.' : ''; };
        check(link.url);
        return h('div', { class: 'link-hang' }, h('div', { class: 'link-o' },
          h('input', { class: 'o', value: link.label, placeholder: 'Tên nút, ví dụ: LinkedIn', 'aria-label': 'Tên nút', lang: 'vi', dataset: { khoa: `${link.id}-l` }, oninput: (e) => change('label', e.target.value.normalize('NFC')) }),
          h('input', { class: 'o', type: 'url', inputmode: 'url', value: link.url, placeholder: 'https://', 'aria-label': 'Địa chỉ link', dataset: { khoa: `${link.id}-u` }, oninput: (e) => { change('url', e.target.value); check(e.target.value); } }), note),
        iconButton('xoa', 'Bỏ link này', () => { editProfile('Bỏ link liên hệ', (p) => { p.links = p.links.filter((l) => l.id !== link.id); }); drawPane(); }));
      })),
  ];
}

// --- Màu trang ----------------------------------------------------------------------------------------

function themePane() {
  const { theme } = app.draft.data;
  const change = (values, label) => app.draft.change(label, (d) => Object.assign(d.theme, values), { key: 'mau' });
  const weak = [contrast(theme.bg, theme.text) < 4.5 && 'chữ trên nền', contrast(theme.btn, theme.btnText) < 4.5 && 'chữ trên nút'].filter(Boolean);
  const picker = (key, label) => h('label', { class: 'mau-o' }, h('input', { type: 'color', value: theme[key], onchange: (e) => { change({ [key]: e.target.value }, `Đổi màu ${label.toLowerCase()}`); drawPane(); } }), h('span', {}, label));
  return [
    h('header', { class: 'o-dau' }, h('h2', {}, 'Màu trang'), h('p', { class: 'goi-y' }, 'Chọn một bộ có sẵn hoặc chỉnh từng màu.')),
    h('div', { class: 'bo-mau' }, THEMES.map(({ name, ...colors }) => h('button', {
      type: 'button', 'aria-pressed': String(Object.entries(colors).every(([k, v]) => theme[k] === v)),
      onclick: () => { change(colors, `Chọn màu ${name}`); drawPane(); },
    }, h('span', { style: { background: colors.bg, color: colors.text } }, 'Aa', h('i', { style: { background: colors.btn } })), name))),
    h('div', { class: 'mau-luoi' }, picker('bg', 'Nền'), picker('text', 'Chữ'), picker('btn', 'Nút'), picker('btnText', 'Chữ trên nút')),
    weak.length > 0 && h('p', { class: 'loi-nhan' }, `Khó đọc: ${weak.join(' và ')} chưa đủ tương phản.`),
  ];
}

// --- Danh mục kiểm tra 6.6 và đăng ----------------------------------------------------------------------

function checkList({ leave = () => Promise.resolve() } = {}) {
  const { draft } = app;
  const fix = (row) => leave().then(() => { goTo(row.pane); if (row.item) openItem(app, row.item); });
  const helpers = {
    qr: () => button('Mã QR', openQr, { className: 'nut-vien nut-nho' }),
    thu: () => [button('Xem thử', openPreview, { className: 'nut-vien nut-nho' }), button('PDF', testPdf, { className: 'nut-vien nut-nho' })],
  };
  const list = h('ol', { class: 'kt' }, checklist(draft.data).map((row) => {
    const tick = row.tick && h('input', { type: 'checkbox', checked: row.ok, 'aria-label': `Đã kiểm tra: ${row.text}`, onchange: (e) => app.draft.change(e.target.checked ? 'Đánh dấu đã kiểm tra' : 'Bỏ dấu kiểm tra', (d) => setCheck(d, row.id, e.target.checked)) });
    const text = [h('span', {}, row.text), row.note && h('small', {}, row.note)];
    return h('li', { class: row.ok ? 'dat' : 'chua', dataset: { dong: row.id } },
      row.tick ? h('label', { class: 'kt-chu' }, tick, h('span', {}, text)) : h('div', { class: 'kt-chu' }, h('i', { 'aria-hidden': 'true' }, icon(row.ok ? 'dung' : 'luuY')), h('span', {}, text)),
      h('div', { class: 'kt-nut' }, row.action ? helpers[row.action]() : row.pane && !row.ok && button('Sửa', () => fix(row), { className: 'nut-vien nut-nho' })));
  }));
  const waiting = reminders(draft.data);
  const pub = publicCopy(draft.data);
  const skipped = draft.data.sections.filter((s) => !pub.sections.some((p) => p.id === s.id)).map((s) => s.title);
  return [
    list,
    waiting.length > 0 && h('div', { class: 'loi-nhan' }, h('p', {}, `Còn ${waiting.length} nội dung có chỗ [Điền …]. Những dòng đó sẽ không hiện ở trang xem:`),
      h('ul', {}, waiting.map(({ section, item }) => h('li', {}, h('button', { type: 'button', class: 'nut-chu', onclick: () => leave().then(() => { goTo(section.id); openItem(app, item.id); }) }, item.title || section.title))))),
    skipped.length > 0 && h('p', { class: 'goi-y' }, `Không hiện ở trang xem vì đang ẩn hoặc chưa có nội dung: ${skipped.join(', ')}.`),
  ];
}

function checkPane() {
  return [
    h('header', { class: 'o-dau' }, h('h2', {}, 'Danh mục kiểm tra'), h('p', { class: 'goi-y' }, 'Chín dòng của mục 6.6 trong Sổ tay. Dòng có ô vuông là việc phải tự xem rồi đánh dấu.')),
    checkList(),
    button('Đăng', openPublish, { className: 'nut-dang' }),
  ];
}

async function testPdf() {
  try {
    (await import('./pdf.js')).openPdfDialog(publicCopy(app.draft.data));
  } catch (error) { toast(error.message, { tone: 'loi' }); }
}

function openPublish() {
  const { draft } = app;
  const go = button('Đăng lên trang xem', publish, { className: 'nut-dang' });
  const later = button('Để sau', () => closeLayer(layer), { className: 'nut-vien' });
  const required = () => checklist(draft.data).find((row) => row.required && !row.ok);
  const draw = () => redraw(layer.body, () => layer.body.replaceChildren(...[
    h('p', { class: 'goi-y' }, `Kiểm tra theo mục 6.6 của Sổ tay, rồi ${draft.published ? 'cập nhật trang xem' : 'đăng lần đầu'}. Dòng 4 bắt buộc, các dòng khác nên đủ.`),
    checkList({ leave: () => closeLayer(layer) }),
  ].flat().filter(Boolean)));
  const stops = [draft.subscribe((e) => { if (e.type !== 'trang-thai') draw(); })];
  const layer = sheet({ title: 'Kiểm tra trước khi đăng', body: '', className: 'tam-dang', footer: [later, go], onClose: () => { stops.forEach((s) => s()); drawPane(); } });
  draw();

  async function publish() {
    if (app.uploads.busy) { toast('Đang tải tệp lên. Đợi xong rồi bấm lại.'); return; }
    const row = required();
    if (row) {
      const line = $(`[data-dong="${row.id}"]`, layer.body);
      line.classList.add('can-xem');
      $('small', line).textContent = 'Xem lại từng hình, tệp, link rồi đánh dấu ô này, sau đó bấm Đăng.';
      line.scrollIntoView({ block: 'center', behavior: 'smooth' });
      $('input', line).focus({ preventScroll: true });
      return;
    }
    go.disabled = true;
    go.textContent = 'Đang đăng…';
    try {
      await draft.publish();
    } catch (error) {
      if (error?.code === 'het-phien') loginAgain();
      toast(error?.message || 'Chưa đăng được.', { tone: 'loi' });
      go.disabled = false;
      go.textContent = 'Đăng lên trang xem';
      return;
    }
    stops.forEach((s) => s());
    stops.length = 0;
    $('.tam-dau h2', layer.dialog).textContent = 'Đã đăng';
    layer.body.replaceChildren(h('p', {}, 'Người xem mở link hoặc quét mã là thấy bản mới, không cần đăng nhập.'), ...await shareView());
    layer.body.scrollTop = 0;
    go.replaceWith(button('Xong', () => closeLayer(layer)));
    later.replaceWith(h('a', { class: 'nut nut-vien', href: siteUrl, target: '_blank', rel: 'noopener' }, 'Mở trang xem', icon('ngoai')));
    cleanOldFiles();
  }
}

// --- Xem thử ----------------------------------------------------------------------------------------------

function createPreview() {
  const frame = h('iframe', { src: 'index.html?xemthu', title: 'Trang xem, bản nháp' });
  let ready = false;
  let target = findSection(app.draft.data, current) ? current : undefined;
  const post = (message) => { if (ready) frame.contentWindow?.postMessage({ type: 'xem-thu', ...message }, location.origin); };
  const send = () => { post({ data: app.draft.data, toi: target }); target = undefined; };
  const listen = (event) => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.type !== 'xem-thu-san-sang') return;
    ready = true;
    send();
  };
  window.addEventListener('message', listen);
  const soon = debounce(send, 400);
  const stop = app.draft.subscribe((event) => { if (event.type !== 'trang-thai') soon(); });
  /** Cuộn trang xem thử tới mục đang soạn. */
  const show = (id) => { soon.cancel(); target = findSection(app.draft.data, id) ? id : ''; send(); };
  return { frame, show, stop: () => { stop(); soon.cancel(); window.removeEventListener('message', listen); } };
}

function openPreview() {
  const preview = createPreview();
  const holder = h('div', { class: 'thu' }, preview.frame);
  const fit = () => {
    const wide = holder.classList.contains('thu-rong');
    const scale = wide ? Math.min(1, holder.clientWidth / 1280) : 1;
    preview.frame.style.cssText = wide ? `width:1280px;height:${holder.clientHeight / scale}px;transform:scale(${scale})` : '';
  };
  const choose = (wide) => { holder.classList.toggle('thu-rong', wide); fit(); };
  const switcher = h('div', { class: 'chon-man chi-may-tinh', role: 'radiogroup', 'aria-label': 'Cỡ màn hình' },
    ['Điện thoại', 'Máy tính'].map((name, i) => h('label', {}, h('input', { type: 'radio', name: 'man', checked: i === 0, onchange: () => choose(i === 1) }), h('span', {}, name))));
  window.addEventListener('resize', fit);
  const layer = sheet({
    title: 'Xem thử bản nháp', wide: true, className: 'tam-thu', body: holder,
    onClose: () => { preview.stop(); window.removeEventListener('resize', fit); },
  });
  $('.tam-dau .nut-tron', layer.dialog).before(switcher);
}

// --- Mã QR và link ------------------------------------------------------------------------------------------

async function shareView() {
  const { qrElement, qrPng, qrSvgText } = await import('./ma-qr.js');
  return [h('div', { class: 'chia-se' }, h('div', { class: 'qr' }, qrElement(siteUrl)),
    h('div', {},
      h('p', { class: 'qr-link' }, h('a', { href: siteUrl, target: '_blank', rel: 'noopener' }, prettyUrl(siteUrl))),
      h('div', { class: 'hang-nut' },
        button('Chép link', async () => {
          try { await navigator.clipboard.writeText(siteUrl); toast('Đã chép link.'); } catch { toast('Trình duyệt không cho chép. Giữ vào link để chép tay.', { tone: 'loi' }); }
        }, { name: 'link', className: 'nut-vien nut-nho' }),
        button('Tải PNG', async () => saveBlob(await qrPng(siteUrl), 'ma-qr-portfolio.png'), { name: 'tai', className: 'nut-vien nut-nho' }),
        button('Tải SVG', () => saveBlob(new Blob([qrSvgText(siteUrl)], { type: 'image/svg+xml' }), 'ma-qr-portfolio.svg'), { name: 'tai', className: 'nut-vien nut-nho' })),
      h('p', { class: 'goi-y' }, 'SVG là hình vector, dùng khi in lên CV, danh thiếp hay bìa báo cáo. In mã đen trên nền trắng, cạnh từ 2 cm trở lên, chừa viền trắng quanh mã.')))];
}

async function openQr() { sheet({ title: 'Mã QR của trang xem', body: await shareView() }); }

// --- Sao lưu, nạp tệp ------------------------------------------------------------------------------------------

function progressSheet(title) {
  const bar = h('progress', { max: '1', value: '0' });
  const text = h('p', { class: 'goi-y', 'aria-live': 'polite' }, 'Đang chuẩn bị…');
  const layer = sheet({ title, className: 'tam-nho', body: [text, bar] });
  return { set: (done, all) => { bar.value = all ? done / all : 0; text.textContent = `${done}/${all} tệp`; }, close: () => closeLayer(layer) };
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Bản sao lưu đủ cả hình và tệp, nạp lại được ngay cả khi kho Supabase mất. */
async function exportBackup() {
  const { data } = app.draft;
  const paths = [...usedPaths(data)];
  const progress = progressSheet('Tải bản sao lưu');
  const parts = [`{"loai":"cv-portfolio","v":1,"luc":${JSON.stringify(new Date().toISOString())},"data":${JSON.stringify(data)},"tep":{`];
  let missing = 0;
  let saved = 0;
  for (const [i, path] of paths.entries()) {
    progress.set(i, paths.length);
    try {
      const response = await fetch(fileUrl({ path }));
      if (!response.ok) throw new Error(String(response.status));
      parts.push(`${saved++ ? ',' : ''}${JSON.stringify(path)}:${JSON.stringify(await toDataUrl(await response.blob()))}`);
    } catch { missing++; }
  }
  parts.push('}}');
  await progress.close();
  saveBlob(new Blob(parts, { type: 'application/json' }), `portfolio-sao-luu-${new Date().toISOString().slice(0, 10)}.json`);
  toast(missing ? `Đã tải bản sao lưu, thiếu ${missing} tệp không mở được.` : 'Đã tải bản sao lưu về máy.', missing ? { tone: 'loi' } : {});
}

async function pickBackup() {
  const [file] = await pickFiles({ accept: '.json,application/json' });
  if (file) importBackup(file);
}

/** Nạp bản sao lưu của trang này, hoặc dữ liệu xuất từ trang cũ (Firebase). */
async function importBackup(file) {
  let raw;
  try { raw = JSON.parse(await file.text()); } catch { raw = null; }
  const content = raw?.portfolioData || (raw?.loai === 'cv-portfolio' ? raw.data : raw);
  if (!content || typeof content !== 'object' || !(content.profile || content.personal || content.sections)) {
    toast('Tệp này không phải bản nháp hay bản sao lưu portfolio.', { tone: 'loi' });
    return;
  }
  const data = normalize(content);
  const count = data.sections.reduce((n, s) => n + s.items.length, 0);
  const ok = await confirmBox({
    title: 'Nạp tệp này?',
    message: `Bản nháp đang soạn sẽ được thay bằng nội dung trong tệp (${count} nội dung). Hoàn tác được. Trang xem chưa đổi cho đến khi bấm Đăng.`,
    ok: 'Nạp vào bản nháp',
  });
  if (!ok) return;
  let failed = 0;
  try {
    const needed = usedPaths(data);
    const files = Object.entries(raw.tep || {}).filter(([path]) => needed.has(path));
    if (files.length) {
      const progress = progressSheet('Đang nạp hình và tệp');
      const existing = new Set((await store.listFiles()).map((f) => f.path));
      for (const [i, [path, url]] of files.entries()) {
        progress.set(i, files.length);
        if (existing.has(path)) continue;
        try {
          if (!/^data:/.test(url)) throw new Error('Không phải dữ liệu tệp');
          const blob = await (await fetch(url)).blob();
          const safe = /^(image\/(webp|jpeg|png|gif|avif)|application\/pdf|video\/|audio\/)/.test(blob.type);
          await store.upload(path, safe ? blob : new Blob([blob], { type: 'application/octet-stream' }));
        } catch (error) {
          if (error.code === 'het-phien' || error.code === 'mang') { await progress.close(); throw error; }
          console.error(error);
          failed++;
        }
      }
      await progress.close();
    }
  } catch (error) {
    if (error.code === 'het-phien') loginAgain();
    toast(`${error.message} Chưa nạp gì vào bản nháp.`, { tone: 'loi' });
    return;
  }
  app.draft.replace('Nạp từ tệp', data);
  if (failed) toast(`Đã nạp, nhưng ${failed} hình hoặc tệp bị lỗi.`, { tone: 'loi' });
  else toast('Đã nạp vào bản nháp.', { action: 'Hoàn tác', onAction: undo });
}

// --- Dung lượng ----------------------------------------------------------------------------------------------------

const DAY = 86400000;

/** Sau khi đăng: xóa tệp cũ hơn một ngày mà không bản nào còn dùng, kể cả các bước hoàn tác. */
async function cleanOldFiles() {
  try {
    const used = app.draft.pathsInUse();
    const old = (await store.listFiles()).filter((f) => !used.has(f.path) && Date.now() - f.created > DAY);
    if (old.length) await store.removeFiles(old.map((f) => f.path));
  } catch (error) { console.error(error); }
}

async function openStorage() {
  let files;
  try { files = await store.listFiles(); } catch (error) { toast(error.message, { tone: 'loi' }); return; }
  const used = app.draft.pathsInUse({ steps: false });
  const sum = (list) => list.reduce((n, f) => n + f.size, 0);
  const spare = files.filter((f) => !used.has(f.path));
  const layer = sheet({
    title: 'Dung lượng', className: 'tam-nho',
    body: [
      h('p', {}, `Hình và tệp đang chiếm ${formatSize(sum(files)) || '0 KB'}. Gói miễn phí của Supabase cho 1 GB.`),
      h('progress', { max: '1', value: String(Math.min(1, sum(files) / 1024 ** 3)) }),
      h('p', { class: 'goi-y' }, spare.length ? `${spare.length} tệp (${formatSize(sum(spare))}) không còn dùng ở bản nháp lẫn trang xem. Tệp cũ hơn một ngày sẽ tự xóa sau mỗi lần đăng.` : 'Không có tệp thừa.'),
    ],
    footer: spare.length > 0 && button('Xóa tệp thừa ngay', async () => {
      if (!await confirmBox({ title: `Xóa ${spare.length} tệp?`, message: 'Xóa hẳn, không lấy lại được. Các bước hoàn tác trước đó cũng mất.', ok: 'Xóa', danger: true })) return;
      try {
        await store.removeFiles(spare.map((f) => f.path));
        app.draft.forgetSteps();
        await closeLayer(layer);
        toast('Đã xóa tệp thừa.');
      } catch (error) { toast(error.message, { tone: 'loi' }); }
    }, { className: 'nut-vien' }),
  });
}

// --- Thực đơn --------------------------------------------------------------------------------------------------------

function openMenu() {
  const { draft } = app;
  const row = (name, label, note, run) => h('button', { type: 'button', class: 'menu-hang', onclick: () => closeLayer(layer).then(run) }, icon(name), h('span', {}, label, note && h('small', {}, note)));
  const layer = sheet({
    title: 'Thêm lựa chọn', className: 'tam-nho tam-menu',
    body: [
      row('ngoai', 'Mở trang xem', prettyUrl(siteUrl), () => window.open(siteUrl, '_blank', 'noopener')),
      row('qr', 'Mã QR và link', 'Để in lên CV, danh thiếp, bìa báo cáo', openQr),
      row('taiLen', 'Nạp bản nháp từ tệp', 'Bản sao lưu, hoặc dữ liệu của trang cũ', pickBackup),
      row('tai', 'Tải bản sao lưu', 'Một tệp có đủ chữ, hình và tệp đính kèm', exportBackup),
      draft.published && draft.unpublished && row('hoanTac', 'Quay về bản đang đăng', 'Bỏ các thay đổi chưa đăng, hoàn tác được', () => {
        draft.replace('Quay về bản đang đăng', { ...draft.published, checks: draft.data.checks });
        toast('Đã lấy lại bản đang đăng.', { action: 'Hoàn tác', onAction: undo });
      }),
      row('phim', 'Dung lượng', 'Hình và tệp đang chiếm bao nhiêu', openStorage),
      draft.published && row('matTat', 'Tạm gỡ trang xem', 'Người xem chỉ thấy lời báo đang cập nhật', async () => {
        if (!await confirmBox({ title: 'Tạm gỡ trang xem?', message: 'Người quét mã sẽ thấy lời báo đang cập nhật. Bản nháp vẫn còn, bấm Đăng là hiện lại.', ok: 'Tạm gỡ' })) return;
        try { await draft.unpublish(); toast('Đã gỡ trang xem.'); } catch (error) { toast(error.message, { tone: 'loi' }); }
      }),
      row('mau', 'Đổi mật khẩu', '', askNewPassword),
      row('dangXuat', 'Đăng xuất', '', async () => {
        if (draft.unsaved && !await draft.save() && !await confirmBox({ title: 'Chưa lưu xong', message: 'Phần vừa sửa chưa lưu được lên máy chủ. Đăng xuất bây giờ sẽ mất phần đó.', ok: 'Vẫn đăng xuất', danger: true })) return;
        draft.savedVersion = draft.version;
        draft.clearBackup();
        await store.signOut();
        location.replace(location.pathname);
      }),
    ],
  });
}

// --- Hoàn tác, phím tắt, kéo thả, dán ---------------------------------------------------------------------------------

function undo() {
  const label = app.draft.undo();
  if (label) toast(`Đã hoàn tác: ${label}`, { time: 2200 });
}
function redo() {
  const label = app.draft.redo();
  if (label) toast(`Đã làm lại: ${label}`, { time: 2200 });
}

document.addEventListener('keydown', (event) => {
  if (!app.draft || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 's') { event.preventDefault(); app.draft.save(); return; }
  // Ô chữ trong hộp hỏi nhỏ (chưa nằm trong bản nháp) thì để trình duyệt tự hoàn tác.
  const loose = event.target.matches?.('input, textarea') && !event.target.dataset.khoa;
  if (loose || topLayer()?.dialog?.matches('.pt, .tam-thu')) return;
  if (key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
  if (key === 'y') { event.preventDefault(); redo(); }
});

// Hình và nút trong trang không kéo đi được, tránh vô ý thả thành hình mới.
document.addEventListener('dragstart', (event) => { if (event.target.closest?.('img, a, button')) event.preventDefault(); });

/** Hình, tệp, link, chữ thả hoặc dán vào sẽ đi đâu. */
function dropPlace() {
  if (app.openItemId) return { itemId: app.openItemId };
  if (topLayer()?.dialog) return null;
  if (findSection(app.draft.data, current)) return { sectionId: current };
  return null;
}

function receive(files, text, html) {
  const place = dropPlace();
  if (files.length) {
    const backup = files.find((f) => /\.json$/i.test(f.name));
    if (backup) importBackup(backup);
    else if (place) addFiles(app, place, files);
    else if (current === 'anh' && isImage(files[0]) && !topLayer()?.dialog) setAvatar(files[0]);
    else toast('Mở một mục rồi thả hoặc dán vào đó.');
    return;
  }
  if (!place) return;
  const links = parseLinks(text);
  if (links) { addLinks(app, place, links); app.drawItem(); } else {
    addText(app, place, (html && htmlToText(html)) || text);
    app.drawItem();
  }
}

document.addEventListener('dragover', (event) => {
  if (!app.draft || event.target.matches?.('input, textarea') && !event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  document.documentElement.classList.add('dang-tha');
});
document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) document.documentElement.classList.remove('dang-tha'); });
document.addEventListener('drop', (event) => {
  document.documentElement.classList.remove('dang-tha');
  if (!app.draft || event.target.matches?.('input, textarea') && !event.dataTransfer.files.length) return;
  event.preventDefault();
  const { dataTransfer: data } = event;
  receive([...data.files], data.getData('text/uri-list') || data.getData('text/plain'), data.getData('text/html'));
});
document.addEventListener('paste', (event) => {
  if (!app.draft || event.defaultPrevented) return;
  const { clipboardData: data } = event;
  const text = data.getData('text/plain');
  const typing = event.target.closest?.('input, textarea');
  // Chép từ Word hay Excel có kèm ảnh chụp của vùng chữ: khi đó vẫn lấy chữ.
  const files = text.trim() ? [] : [...data.files];
  if (typing && !files.length) return;
  if (!files.length && !text.trim()) return;
  event.preventDefault();
  receive(files, text, data.getData('text/html'));
});

start();
