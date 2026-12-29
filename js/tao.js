// Trang tạo portfolio: khung trang, danh sách mục, đường đi giữa các màn hình, lưu, hoàn tác, thực đơn.
import { $, h, icon, sheet, closeLayer, topLayer, confirmBox, toast, debounce, saveBlob, slug, prettyUrl, formatSize } from './chung.js';
import { openStore, isConfigured, pageUrl } from './kho.js';
import { Draft } from './ban-nhap.js';
import { Uploads } from './tai-len.js';
import { PROFILE_PARTS, guideOf, newSection, normalize, publicCopy, palette, tint, contrast, countSentences, itemHasContent } from './du-lieu.js';
import { field, iconButton, button, pickFiles, redraw, sortable, reorder, whenNotTyping } from './bieu-mau.js';
import { sectionPane, itemPane, addFiles, addLinks, addText, parseLinks, findSection, findItem } from './soan-muc.js';
import { PANES, setAvatar } from './soan-dau.js';
import { isImage } from './nap.js';
import { htmlToText } from './van-ban.js';
import { mark } from './bieu-tuong.js';
import { createPreview, sizeSwitch, previewSize, enlargeButton, openPreview } from './xem-thu.js';
import { plain, showDoor, showJoin, askWhoseAccount, loginAgain, askNewPassword, inviteCode } from './cua.js';
import { openClass, openUpgrade, copyText } from './lop.js';
import { exportBackup, importBackup } from './sao-luu.js';

const root = $('#trang');
const narrow = matchMedia('(max-width: 899px)');
history.scrollRestoration = 'manual';

let store;
let ui = null;
let preview = null; // khung xem kế bên, chỉ có trên màn hình rộng
let at = { pane: '', item: '' }; // màn hình đang mở; pane trống là đang ở danh sách mục (điện thoại)
const places = new Map(); // màn hình -> chỗ đang cuộn tới, để quay lại đúng chỗ

const app = {
  store: null, draft: null, uploads: new Uploads(), takeImage: null,
  drawPane, up, undo, redo, onStoreError, lookingAt,
  openItem: (id) => go(findItem(app.draft.data, id).section.id, id),
  moved(pane, item) { history.replaceState(history.state, '', `#${pane}/${item}`); show(); },
  scroller: () => (narrow.matches ? document.scrollingElement : ui.pane),
  importBackup: (file) => importBackup(app, file),
};

const siteUrl = () => pageUrl(store.me.manager ? '' : store.me.slug);

// --- Khởi động -----------------------------------------------------------------------------

async function start() {
  if (window.top !== window) { plain('Không mở được ở đây', 'Mở trang tạo trong một tab riêng của trình duyệt.'); return; }
  if (!isConfigured) { plain('Chưa nối kho dữ liệu', 'Điền địa chỉ và khóa công khai của Supabase vào tệp cau-hinh.js.'); return; }
  try {
    store = await openStore();
    app.store = store;
    store.onAuth((event) => { if (event === 'PASSWORD_RECOVERY') askNewPassword(store); });
    const session = await store.session();
    if (!session) showDoor(store, enter);
    else if (inviteCode()) askWhoseAccount(store, session.user.email, enter);
    else await enter();
  } catch (error) {
    console.error(error);
    plain('Chưa mở được trang tạo', error.message, button('Thử lại', () => location.reload()));
  }
}

const signOutButton = () => button('Đăng xuất', async () => { await store.signOut(); showDoor(store, enter); }, { className: 'nut-vien' });

async function enter() {
  let opened;
  let name = '';
  try {
    const { user } = await store.session();
    name = user.user_metadata?.ten || '';
    opened = await store.open();
    if (!opened) {
      // Vừa đăng ký bằng link mời: mã nằm sẵn trong hồ sơ. Tài khoản đầu tiên của dự án thì không cần mã.
      await store.join(user.user_metadata?.ma_lop || '', slug(name || user.email.split('@')[0]));
      opened = await store.open();
    }
  } catch (error) {
    if (error.code === 'sai-ma') showJoin(store, enter);
    else if (error.code === 'het-phien') { await store.signOut(); showDoor(store, enter); } else {
      plain('Chưa mở được portfolio', error.message, button('Thử lại', () => location.reload()), signOutButton());
    }
    return;
  }
  if (store.me.locked) {
    plain('Trang của bạn đang bị khóa', 'Người quản lý lớp đang khóa trang này. Nhắn họ mở lại, nội dung vẫn còn nguyên.', button('Thử lại', () => location.reload()), signOutButton());
    return;
  }
  if (inviteCode()) history.replaceState(null, '', location.pathname);

  const draft = new Draft(store, opened);
  if (!opened.draft && !opened.published) draft.data.profile.name = name;
  app.draft = draft;
  buildShell();
  draft.subscribe(onDraftEvent);
  app.uploads.subscribe(() => whenNotTyping(drawPane));
  app.uploads.onError = onStoreError;
  show();
  restoreLeftover(opened);
}

function restoreLeftover(server) {
  const { draft } = app;
  const saved = draft.leftover();
  if (!saved) return;
  if (saved.rev === draft.rev) {
    draft.replace('Lấy lại phần chưa lưu', saved.data);
    toast('Đã lấy lại phần đang soạn dở lần trước.', { action: 'Bỏ', onAction: undo });
  } else {
    askConflict(server, () => draft.replace('Lấy bản trên máy này', saved.data), () => {
      draft.pushStep({ label: 'Bỏ bản trên máy này', text: JSON.stringify(normalize(saved.data)) });
      draft.clearBackup();
      drawBar();
    });
  }
}

function askConflict(server, keepMine, takeServer) {
  if (askConflict.layer) return;
  const time = server.draft?.time ? new Date(server.draft.time).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '';
  let choice = null;
  const pick = (fn) => () => { choice = fn; closeLayer(askConflict.layer); };
  askConflict.layer = sheet({
    title: 'Portfolio đã được sửa ở nơi khác', className: 'tam-nho',
    body: h('p', {}, `Tài khoản này đang mở ở một cửa sổ hoặc máy khác, vừa sửa${time ? ` lúc ${time}` : ''}. Chọn bản muốn giữ. Bản kia vẫn lấy lại được bằng nút Hoàn tác.`),
    footer: [button('Lấy bản mới hơn', pick(takeServer), { className: 'nut-vien' }), button('Giữ bản đang soạn', pick(keepMine))],
    onClose: () => { askConflict.layer = null; choice?.(); },
  });
}

/** Lỗi cần người dùng làm gì đó, không riêng của ô nào. Trả về true khi đã xử lý. */
function onStoreError(error) {
  if (error.code === 'het-phien') { loginAgain(app); return true; }
  if (error.code === 'da-nang-cap') { app.draft.backup(); location.reload(); return true; }
  return false;
}

function onDraftEvent(event) {
  const { draft } = app;
  if (event.type === 'thay') show({ redraw: true });
  if (event.type === 'loi-luu' && !onStoreError(event.error)) {
    const { code, message } = event.error;
    if (code === 'xung-dot') {
      const { server } = draft;
      if (server) askConflict(server, () => { draft.pushStep({ label: 'Ghi đè bản ở nơi khác', text: JSON.stringify(normalize(server.draft?.data)) }); draft.keepMine(server); }, () => draft.takeServer(server));
    } else if (code === 'mang') {
      if (!app.offline || event.show) toast('Mất mạng. Phần đang soạn vẫn giữ trên máy này và tự gửi khi có mạng lại.', { tone: 'loi' });
      app.offline = true;
      retrySoon();
    } else toast(message, { tone: 'loi' });
  }
  if (draft.status !== 'loi') app.offline = false;
  drawBar();
  if (event.type !== 'trang-thai') refreshSoon();
}

/** Danh sách mục, trạng thái lưu và màu bàn làm việc: gõ phím nào cũng tính lại thì phí, nên gom lại. */
const refreshSoon = debounce(() => { drawNav(); drawSaved(); drawDesk(); }, 200);
const retrySoon = debounce(() => { if (app.draft.unkept) app.draft.save(); }, 12000);
window.addEventListener('online', () => { if (app.draft?.unkept) app.draft.save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && app.draft?.unkept) { app.draft.backup(); app.draft.save(); } });
window.addEventListener('beforeunload', (event) => {
  if (!app.draft) return;
  if (app.draft.unkept) app.draft.backup();
  if (app.draft.unkept || app.uploads.busy) event.preventDefault();
});

// --- Lưu -----------------------------------------------------------------------------------

/** Nút Lưu: trang xem đổi theo ngay, không hỏi gì thêm. Còn tệp đang tải lên thì đợi xong rồi lưu. */
async function saveNow() {
  if (saveNow.running) return;
  saveNow.running = true;
  const buttons = document.querySelectorAll('.nut-luu');
  const say = (text, busy) => buttons.forEach((el) => { el.querySelector('span').textContent = text; el.disabled = busy; });
  const { draft, uploads } = app;
  try {
    if (uploads.busy) { say('Đợi tệp tải xong…', true); await uploads.finish(); }
    say('Đang lưu…', true);
    const first = !draft.published;
    if (!await draft.save(true)) return;
    if (!store.me.visible) toast('Đã lưu. Trang xem đang ẩn nên người khác chưa thấy.', { action: 'Hiện lại', onAction: () => setVisible(true) });
    else if (first) toast('Đã lưu. Trang xem đã mở được, gửi link hoặc mã QR cho người khác.', { action: 'Lấy link', onAction: openShare, time: 12000 });
    else toast('Đã lưu, trang xem đã đổi theo.', { time: 2500 });
    cleanOldFiles();
  } finally {
    saveNow.running = false;
    say('Lưu', false);
  }
}

async function setVisible(on) {
  try {
    await store.setVisible(on);
    if (on && store.me.old) await app.draft.save(true);
    toast(on ? 'Trang xem đã hiện lại.' : 'Đã tạm ẩn trang xem. Người mở link thấy lời báo đang cập nhật.');
  } catch (error) { if (!onStoreError(error)) toast(error.message, { tone: 'loi' }); }
}

function statusText() {
  const { draft } = app;
  if (draft.status === 'loi') return `${draft.error?.code === 'mang' ? 'Mất mạng, chưa gửi được' : 'Chưa lưu được'}. Bấm để thử lại`;
  if (draft.status === 'dang-luu') return 'Đang lưu…';
  if (draft.dirty) return draft.savedAt ? 'Có thay đổi chưa lưu' : 'Chưa lưu lần nào';
  if (!draft.savedAt) return 'Đã lưu';
  const today = draft.savedAt.toDateString() === new Date().toDateString();
  return `Đã lưu lúc ${draft.savedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}${today ? '' : ` ngày ${draft.savedAt.toLocaleDateString('vi-VN')}`}`;
}

function drawSaved() {
  ui.status.textContent = statusText();
  ui.status.classList.toggle('luu-loi', app.draft.status === 'loi');
  root.classList.toggle('co-moi', app.draft.dirty);
}

// --- Khung trang ------------------------------------------------------------------------------

function buildShell() {
  const saveButton = () => h('button', { class: 'nut nut-luu', type: 'button', title: 'Lưu và cập nhật trang xem (Ctrl+S)', onclick: saveNow }, icon('luu'), h('span', {}, 'Lưu'), h('i', { class: 'cham' }));
  ui = {
    back: iconButton('trai', 'Quay lại', up, { className: 'nut-ve' }),
    title: h('p', { class: 'thanh-ten' }),
    status: h('button', { class: 'luu', type: 'button', 'aria-live': 'polite', onclick: () => { if (app.draft.status === 'loi') app.draft.save(); } }),
    undo: iconButton('hoanTac', 'Hoàn tác (Ctrl+Z)', undo),
    redo: iconButton('lamLai', 'Làm lại (Ctrl+Y)', redo),
    nav: h('nav', { class: 'danh-muc', 'aria-label': 'Các mục của portfolio' }),
    pane: h('main', { class: 'ban-soan', tabindex: '-1' }),
    side: h('aside', { class: 'ben', 'aria-label': 'Khung xem' }),
  };
  root.replaceChildren(
    h('header', { class: 'thanh' },
      ui.back,
      h('div', { class: 'thanh-chu' }, ui.title, ui.status),
      ui.undo, ui.redo,
      h('div', { class: 'thanh-nut' }, saveButton()),
      iconButton('thucDon', 'Thêm lựa chọn', openMenu)),
    h('div', { class: 'ban' }, ui.nav, ui.pane, ui.side),
    h('div', { class: 'thanh-duoi' }, button('Xem thử', () => openPreview(app, { actual: true }), { name: 'mat', className: 'nut-vien' }), saveButton()));
  // Đang sửa phần nằm sau con mắt thì khung xem mở toàn văn, sửa phần trên thẻ thì hiện thẻ.
  const aim = (event) => {
    const group = event.target.closest?.('[data-xem]');
    if (!at.item || !group) return;
    ui.full = group.dataset.xem === 'toan-van';
    preview?.look(lookingAt());
  };
  ui.pane.addEventListener('focusin', aim);
  ui.pane.addEventListener('pointerdown', aim);
  drawDesk();
  syncSide();
  drawSaved();
}

/** Khung xem kế bên có từ bề ngang 900 px; hẹp hơn thì dùng nút Xem thử. */
function syncSide() {
  if (narrow.matches) {
    preview?.stop();
    preview = null;
    ui.side.replaceChildren();
    return;
  }
  if (preview) return;
  const applySize = () => { root.classList.toggle('xem-lap', previewSize() === 'lap'); preview.fit(); };
  preview = createPreview(app);
  ui.side.replaceChildren(
    h('div', { class: 'ben-dau' }, sizeSwitch(applySize), enlargeButton(() => openPreview(app, { onClose: () => { syncSwitch(); applySize(); } }))),
    preview.stage);
  const syncSwitch = () => ui.side.querySelectorAll('.chon-man input').forEach((input, i) => { input.checked = (previewSize() === 'lap') === (i === 1); });
  applySize();
  preview.look(lookingAt());
}

/** Bàn làm việc lấy sắc của màu nền đã chọn, pha nhạt để chữ đen luôn đọc rõ. */
function drawDesk() {
  const { bg } = app.draft.data.theme;
  let amount = 0.2;
  while (contrast(tint(bg, amount), '#111111') < 13.5 && amount < 1) amount += 0.04;
  const desk = tint(bg, amount);
  document.documentElement.style.setProperty('--ban', contrast(desk, '#ffffff') < 1.14 ? '#eceeeb' : desk);
}

function drawBar() {
  if (!ui) return;
  const { draft } = app;
  ui.undo.disabled = !draft.undoSteps.length;
  ui.redo.disabled = !draft.redoSteps.length;
  if (draft.status !== ui.shown) { ui.shown = draft.status; drawSaved(); }
  ui.title.textContent = !narrow.matches || !at.pane ? 'Trang tạo portfolio' : at.item ? `Sửa ${guideOf(at.pane).add}` : paneTitle(at.pane);
}

const paneTitle = (id) => PROFILE_PARTS.find((p) => p.id === id)?.title || (id === 'mau' ? 'Màu nền' : findSection(app.draft.data, id)?.title || '');
const paneExists = (id) => Boolean(PANES[id] || findSection(app.draft.data, id));

// --- Đường đi giữa các màn hình: #muc hoặc #muc/noi-dung ----------------------------------------
// Mỗi màn hình là một bước trong lịch sử, nên nút Back của điện thoại và trình duyệt đi đúng thứ tự.

const parse = () => { const [pane = '', item = ''] = location.hash.slice(1).split('/'); return { pane, item }; };
const keyOf = ({ pane, item }) => `${pane}/${item}`;

function go(pane, item = '') {
  const hash = `#${pane}${item ? `/${item}` : ''}`;
  if (hash === location.hash) { show(); return; }
  // Chuyển giữa hai nội dung cùng mục thì không chồng thêm bước.
  if (at.item && item && at.pane === pane) history.replaceState(history.state, '', hash);
  else history.pushState({ tu: location.hash }, '', hash);
  show();
}

/** Lên một cấp: từ nội dung về mục, từ mục về danh sách. */
function up() {
  const parent = at.item ? `#${at.pane}` : '';
  if (history.state?.tu === parent) { history.back(); return; }
  history.replaceState(null, '', parent || location.pathname);
  show({ back: true });
}

function show({ back = false, redraw: again = false } = {}) {
  const { data } = app.draft;
  const next = parse();
  if (next.pane && !paneExists(next.pane)) { history.replaceState(null, '', location.pathname); next.pane = ''; next.item = ''; }
  if (next.item && !findSection(data, next.pane)?.items.some((it) => it.id === next.item)) { history.replaceState(null, '', `#${next.pane}`); next.item = ''; }
  if (!next.pane && !narrow.matches) next.pane = 'anh';
  const moved = keyOf(next) !== keyOf(at);
  if (moved) {
    places.set(keyOf(at), app.scroller().scrollTop);
    const left = at.item;
    at = next;
    if (left && left !== next.item) dropIfEmpty(left);
    if (left !== next.item) ui.full = false;
  } else if (!again && ui.drawn) return;
  ui.drawn = true;
  root.classList.toggle('dang-soan', Boolean(at.pane));
  drawBar();
  drawNav();
  drawPane();
  preview?.look(lookingAt());
  if (moved) app.scroller().scrollTo({ top: back ? places.get(keyOf(at)) || 0 : 0, behavior: 'instant' });
}

/** Nội dung mới mở ra mà không điền gì thì bỏ đi khi rời màn hình. */
function dropIfEmpty(id) {
  const { draft, uploads } = app;
  const found = findItem(draft.data, id);
  if (!found || itemHasContent(found.item) || found.item.when.trim() || found.item.icon || uploads.of(id).length) return;
  draft.change('Bỏ nội dung trống', (data) => { const f = findItem(data, id); f.section.items.splice(f.index, 1); });
  draft.dropCancelled();
}

function lookingAt() {
  if (at.item) return { section: at.pane, item: at.item, full: Boolean(ui.full) };
  return findSection(app.draft.data, at.pane) ? { section: at.pane } : { part: at.pane };
}

window.addEventListener('popstate', () => { if (ui) show({ back: true }); });
narrow.addEventListener('change', () => { if (ui) { syncSide(); show({ redraw: true }); } });

function drawPane() {
  if (!ui) return;
  if (!at.pane) { ui.pane.replaceChildren(); return; }
  const content = at.item ? itemPane(app, at.item) : PANES[at.pane] ? PANES[at.pane](app) : sectionPane(app, at.pane);
  redraw(ui.pane, () => ui.pane.replaceChildren(h('div', { class: 'to' }, content)));
}

// --- Danh sách mục, đúng thứ tự Bảng 6.1 -------------------------------------------------------

function partText(id) {
  const { profile } = app.draft.data;
  if (id === 'anh') return profile.name.trim() || 'Chưa điền họ tên';
  if (id === 'gioi-thieu') { const count = countSentences(profile.intro); return count ? `${count} câu` : 'Chưa viết'; }
  return [profile.email.trim() && 'email', profile.phone.trim() && 'điện thoại', profile.cv && 'tệp CV', profile.links.length && `${profile.links.length} link`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'Chưa điền';
}

function navRow({ id, title, text, symbol, movable }) {
  return h('div', { class: 'dm-hang', dataset: { id } },
    h('button', { class: 'dm-mo', type: 'button', title, 'aria-current': at.pane === id ? 'true' : undefined, onclick: () => go(id) },
      h('span', { class: 'dm-bt' }, symbol),
      h('span', { class: 'dm-chu' }, h('b', {}, title || 'Mục chưa đặt tên'), h('small', {}, text))),
    movable && iconButton('nam', `Kéo để đổi thứ tự mục ${title}`, () => {}, { className: 'tay-nam' }));
}

function drawNav() {
  if (!ui) return;
  const { data } = app.draft;
  const movable = h('div', { class: 'dm-nhom' }, data.sections.map((section) => {
    const count = section.items.filter((it) => it.on).length;
    return navRow({
      id: section.id, title: section.title, movable: true, symbol: mark(section.icon, guideOf(section.id).icon),
      text: !section.on ? 'Đang ẩn' : count ? `${count} nội dung` : 'Chưa có nội dung',
    });
  }));
  sortable(movable, {
    handle: '.tay-nam', scroller: () => (narrow.matches ? document.scrollingElement : ui.nav),
    onDrop: (ids) => app.draft.change('Đổi thứ tự mục', (d) => reorder(d.sections, ids)),
  });
  const colors = palette(data.theme);
  const empty = !data.sections.some((s) => s.items.length) && !data.profile.intro.trim();
  redraw(ui.nav, () => ui.nav.replaceChildren(...[
    store.me.old && h('div', { class: 'bat-dau' },
      h('p', {}, h('b', {}, 'Còn một bước để mở tài khoản cho lớp.'), ' Chạy mã cài đặt mới trên Supabase, khoảng một phút.'),
      button('Xem cách làm', () => openUpgrade(app), { name: 'lop', className: 'nut-nho' })),
    empty && h('div', { class: 'bat-dau' },
      h('p', {}, 'Điền từng mục bên dưới, hoặc nạp từ tệp sao lưu nếu đã có.'),
      button('Nạp từ tệp', pickBackup, { name: 'taiLen', className: 'nut-vien nut-nho' })),
    h('div', { class: 'dm-nhom' }, PROFILE_PARTS.map((part) => navRow({ id: part.id, title: part.title, symbol: icon(part.icon), text: partText(part.id) }))),
    movable,
    button('Thêm mục', addSection, { name: 'cong', className: 'nut-vien nut-them' }),
    h('div', { class: 'dm-nhom dm-duoi' }, navRow({ id: 'mau', title: 'Màu nền', text: 'Nền và nút của trang', symbol: h('i', { class: 'dm-mau', style: { background: colors.bg, 'border-color': colors.btn } }) })),
  ].filter(Boolean)));
}

function addSection() {
  const name = field({ label: 'Tên mục', placeholder: 'Ví dụ: Đồ án trong trường', onInput: (v) => { save.disabled = !v.trim(); } });
  const submit = () => {
    const title = name.control.value.trim();
    if (!title) return;
    const section = newSection(title);
    closeLayer(layer).then(() => { app.draft.change(`Thêm mục ${title}`, (d) => d.sections.push(section)); go(section.id); });
  };
  const save = button('Thêm mục', submit, { disabled: true });
  name.control.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
  const layer = sheet({ title: 'Thêm mục', className: 'tam-nho', body: name, footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), save] });
  name.control.focus();
}

// --- Mã QR và link ------------------------------------------------------------------------------------------

async function openShare() {
  const { qrElement, qrPng, qrSvgText } = await import('./ma-qr.js');
  const url = siteUrl();
  sheet({
    title: 'Link và mã QR',
    body: h('div', { class: 'chia-se' }, h('div', { class: 'qr' }, qrElement(url)),
      h('div', {},
        h('p', { class: 'qr-link' }, h('a', { href: url, target: '_blank', rel: 'noopener' }, prettyUrl(url))),
        h('div', { class: 'hang-nut' },
          button('Chép link', () => copyText(url, 'Đã chép link.'), { name: 'link', className: 'nut-vien nut-nho' }),
          button('Tải PNG', async () => saveBlob(await qrPng(url), 'ma-qr-portfolio.png'), { name: 'tai', className: 'nut-vien nut-nho' }),
          button('Tải SVG', () => saveBlob(new Blob([qrSvgText(url)], { type: 'image/svg+xml' }), 'ma-qr-portfolio.svg'), { name: 'tai', className: 'nut-vien nut-nho' })),
        h('p', { class: 'goi-y' }, 'SVG là hình vector, dùng khi in lên CV, danh thiếp hay bìa báo cáo. In mã đen trên nền trắng, cạnh từ 2 cm trở lên, chừa viền trắng quanh mã.'))),
  });
}

/** Đổi phần tên ở cuối link xem. Người quản lý dùng địa chỉ gốc nên không có mục này. */
function openRename() {
  const now = store.me.slug;
  const problem = h('p', { class: 'loi', role: 'alert' });
  const result = h('p', { class: 'o-goi-y' });
  const clean = (v) => slug(v).toLowerCase().slice(0, 40).replace(/-+$/, '');
  const preview_ = (v) => { result.textContent = v.trim() ? prettyUrl(pageUrl(clean(v))) : ''; problem.textContent = ''; };
  const name = field({ label: 'Tên trong link', value: now, onInput: preview_ });
  preview_(now);
  const save = button('Đổi link', async () => {
    try {
      await store.rename(clean(name.control.value));
      await closeLayer(layer);
      toast('Đã đổi link trang xem.', { action: 'Lấy link mới', onAction: openShare });
    } catch (error) { if (!onStoreError(error)) problem.textContent = error.message; }
  });
  const layer = sheet({
    title: 'Đổi link trang xem', className: 'tam-nho',
    body: [name, result, h('p', { class: 'goi-y' }, 'Link và mã QR cũ sẽ hết dùng. Đã in mã lên CV hay danh thiếp thì đừng đổi.'), problem],
    footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), save],
  });
}

// --- Dung lượng ----------------------------------------------------------------------------------------------------

const DAY = 86400000;

async function pickBackup() {
  const [file] = await pickFiles({ accept: '.json,application/json' });
  if (file) importBackup(app, file);
}

/** Sau khi lưu: xóa tệp cũ hơn một ngày trong thư mục của mình mà không chỗ nào còn dùng, kể cả các bước hoàn tác. */
async function cleanOldFiles() {
  try {
    const files = await store.listFiles();
    const used = app.draft.pathsInUse();
    const old = files.filter((f) => !used.has(f.path) && Date.now() - f.created > DAY);
    if (old.length) await store.removeFiles(old.map((f) => f.path));
  } catch (error) { console.error(error); }
}

async function openStorage() {
  let files;
  let space;
  try { [files, space] = await Promise.all([store.listFiles(), store.usage()]); } catch (error) { if (!onStoreError(error)) toast(error.message, { tone: 'loi' }); return; }
  const used = app.draft.pathsInUse({ steps: false });
  const spare = files.filter((f) => !used.has(f.path));
  const spareSize = formatSize(spare.reduce((n, f) => n + f.size, 0));
  const layer = sheet({
    title: 'Dung lượng', className: 'tam-nho',
    body: [
      h('p', {}, `Hình và tệp đang chiếm ${formatSize(space.used) || '0 KB'} trong ${formatSize(space.limit)}.`),
      h('progress', { max: '1', value: String(Math.min(1, space.used / space.limit)) }),
      h('p', { class: 'goi-y' }, spare.length ? `${spare.length} tệp (${spareSize}) không còn dùng ở đâu. Tệp cũ hơn một ngày tự xóa sau mỗi lần bấm Lưu.` : 'Không có tệp thừa.'),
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

async function openPdf() {
  try {
    (await import('./pdf.js')).openPdfDialog(publicCopy(app.draft.data), { site: siteUrl() });
  } catch (error) { toast(error.message, { tone: 'loi' }); }
}

function openMenu() {
  const { draft } = app;
  const { me } = store;
  const row = (name, label, note, run) => h('button', { type: 'button', class: 'menu-hang', onclick: () => closeLayer(layer).then(run) }, icon(name), h('span', {}, label, note && h('small', {}, note)));
  const layer = sheet({
    title: 'Thêm lựa chọn', className: 'tam-nho tam-menu',
    body: [
      me.manager && (me.old ? row('lop', 'Mở tài khoản cho lớp', 'Còn một bước trên Supabase', () => openUpgrade(app)) : row('lop', 'Lớp', 'Link mời, danh sách tài khoản', () => openClass(app))),
      row('ngoai', 'Mở trang xem', prettyUrl(siteUrl()), () => window.open(siteUrl(), '_blank', 'noopener')),
      row('qr', 'Link và mã QR', 'Để in lên CV, danh thiếp, bìa báo cáo', openShare),
      !me.manager && row('link', 'Đổi link trang xem', 'Phần tên ở cuối link', openRename),
      row('tai', 'Tải PDF', 'Chọn mục, kèm link và hình', openPdf),
      draft.published && draft.dirty && row('hoanTac', 'Quay về bản đang hiện ở trang xem', 'Bỏ các thay đổi chưa lưu, hoàn tác được', () => {
        draft.replace('Quay về bản đang hiện', draft.published);
        toast('Đã lấy lại bản đang hiện ở trang xem.', { action: 'Hoàn tác', onAction: undo });
      }),
      (draft.published || !me.visible) && (me.visible
        ? row('matTat', 'Tạm ẩn trang xem', 'Người mở link chỉ thấy lời báo đang cập nhật', () => setVisible(false))
        : row('mat', 'Hiện lại trang xem', 'Trang đang ẩn', () => setVisible(true))),
      row('taiLen', 'Nạp từ tệp', 'Bản sao lưu, hoặc dữ liệu của trang cũ', pickBackup),
      row('thuMuc', 'Tải bản sao lưu', 'Một tệp có đủ chữ, hình và tệp đính kèm', () => exportBackup(app)),
      row('bieuDo', 'Dung lượng', 'Hình và tệp đang chiếm bao nhiêu', openStorage),
      row('chiaKhoa', 'Đổi mật khẩu', '', () => askNewPassword(store)),
      row('dangXuat', 'Đăng xuất', me.email, async () => {
        if (draft.unkept && !await draft.save() && !await confirmBox({ title: 'Chưa gửi xong', message: 'Phần vừa sửa chưa lên được máy chủ. Đăng xuất bây giờ sẽ mất phần đó.', ok: 'Vẫn đăng xuất', danger: true })) return;
        draft.keptVersion = draft.version;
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
  if (key === 's') { event.preventDefault(); saveNow(); return; }
  // Ô chữ trong hộp hỏi nhỏ (chưa nằm trong portfolio) thì để trình duyệt tự hoàn tác.
  const loose = event.target.matches?.('input, textarea') && !event.target.dataset.khoa;
  if (loose || topLayer()) return;
  if (key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
  if (key === 'y') { event.preventDefault(); redo(); }
});

// Hình và nút trong trang không kéo đi được, tránh vô ý thả thành hình mới.
document.addEventListener('dragstart', (event) => { if (event.target.closest?.('img, a, button')) event.preventDefault(); });

/** Hình, tệp, link, chữ thả hoặc dán vào thì vào nội dung hoặc mục đang mở. */
function receive(files, text, html) {
  if (app.takeImage) { if (files.length) app.takeImage(files[0]); return; }
  const place = topLayer() ? null : at.item ? { itemId: at.item } : findSection(app.draft.data, at.pane) ? { sectionId: at.pane } : null;
  if (files.length) {
    const backup = files.find((f) => /\.json$/i.test(f.name));
    if (backup) importBackup(app, backup);
    else if (place) addFiles(app, place, files);
    else if (at.pane === 'anh' && isImage(files[0]) && !topLayer()) setAvatar(app, files[0]);
    else toast('Mở một mục rồi thả hoặc dán vào đó.');
    return;
  }
  if (!place) return;
  const links = parseLinks(text);
  if (links) addLinks(app, place, links);
  else addText(app, place, (html && htmlToText(html)) || text);
  drawPane();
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
