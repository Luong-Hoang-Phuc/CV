// Những thứ hai trang dùng chung: tạo phần tử, biểu tượng, lớp nổi, thông báo.

export const $ = (selector, root = document) => root.querySelector(selector);

export const uid = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
};

/** Tạo phần tử. Chữ luôn được đưa vào dạng text nên nội dung nhập vào không thể thành mã HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style') for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') continue;
    else if (key === 'checked') el.checked = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  append(el, children);
  if (props?.value !== undefined && props.value !== null) el.value = props.value; // sau khi có <option>
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child);
  }
}

const ICONS = {
  mat: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  matTat: '<path d="M4 4l16 16M9.9 5.8A10.6 10.6 0 0 1 12 5.5c6.400 0 10 6.500 10 6.500a17 17 0 0 1-3.200 3.900M6.300 7.600A16.800 16.800 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4.200-.900M9.900 9.900a3 3 0 0 0 4.200 4.200"/>',
  dong: '<path d="M6 6l12 12M18 6L6 18"/>',
  phongTo: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M10.500 8v5M8 10.500h5"/>',
  cong: '<path d="M12 5v14M5 12h14"/>',
  tru: '<path d="M5 12h14"/>',
  trai: '<path d="M15 5l-7 7 7 7"/>',
  phai: '<path d="M9 5l7 7-7 7"/>',
  len: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  xuong: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  tai: '<path d="M12 4v11M7 10.500l5 5 5-5M4 20h16"/>',
  taiLen: '<path d="M12 16V5M7 9.500l5-5 5 5M4 20h16"/>',
  tep: '<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 .400l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.400l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>',
  hinh: '<rect x="3" y="4.500" width="18" height="15" rx="1.500"/><circle cx="8.500" cy="9.500" r="1.700"/><path d="M4 18l5.500-5.500 3.500 3.500 3-3 4.500 4.500"/>',
  chu: '<path d="M5 6V4.500h14V6M12 4.500V19.500M9 19.500h6"/>',
  phim: '<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="M10 9.200v5.600l4.800-2.800z" fill="currentColor"/>',
  goi: '<path d="M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200Z"/>',
  thu: '<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="M3.500 6.500L12 13l8.500-6.500"/>',
  viTri: '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
  hoanTac: '<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>',
  lamLai: '<path d="M16 5l4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h3"/>',
  xoa: '<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10 11v5M14 11v5"/>',
  nam: '<path d="M9 6h.010M9 12h.010M9 18h.010M15 6h.010M15 12h.010M15 18h.010" stroke-width="3"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM19 14h1v2M14 19v1h2M19 19h1v1h-1z"/>',
  them: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  ngoai: '<path d="M13.500 4H20v6.500M20 4l-9 9M17.500 13.500V20H4V6.500h6.500"/>',
  dung: '<path d="M4.500 12.500l5 5 10-11"/>',
  luuY: '<path d="M12 4L2.500 20h19zM12 10v4.500M12 17.300v.200"/>',
  dangXuat: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
  mau: '<path d="M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3Z"/>',
  chiaSe: '<path d="M12 15V4M8 7.500L12 3.500l4 4M6 11H4.500v9.500h15V11H18"/>',
  thucDon: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  but: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500"/>',
  luu: '<path d="M4 4h12.500L20 7.500V20H4zM8 4v5h7V4M7.500 20v-6.500h9V20"/>',
  dienThoai: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  manHinh: '<path d="M4 5h16v11H4zM2 19.500h20"/>',
  noRong: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  lop: '<circle cx="9" cy="8.500" r="3.200"/><path d="M2.800 19.500c.500-3.700 2.900-5.500 6.200-5.500s5.700 1.800 6.200 5.500M15.500 5.600a3.200 3.200 0 0 1 0 5.900M17.500 14.300c2.200.700 3.400 2.500 3.700 5.200"/>',
  khoa: '<path d="M5 10.500h14V20H5zM8 10.500V8a4 4 0 0 1 8 0v2.500M12 14.500v2"/>',
  chiaKhoa: '<circle cx="8" cy="15.500" r="4.300"/><path d="M11.200 12.300L19.500 4M16 7.500l3 3"/>',
  // Biểu tượng của các mục, đổi được ở trang tạo
  nguoi: '<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20.500c.700-4.300 3.700-6.500 7.500-6.500s6.800 2.200 7.500 6.500"/>',
  doan: '<path d="M4 6h16M4 10.500h16M4 15h16M4 19.500h9"/>',
  kyNang: '<path d="M3.500 7h9M18.500 7h2M3.500 17h2M11.500 17h9"/><circle cx="15.500" cy="7" r="2.800"/><circle cx="8.500" cy="17" r="2.800"/>',
  huyChuong: '<circle cx="12" cy="9" r="5.500"/><path d="M8.300 13.300L7 21l5-2.600L17 21l-1.300-7.700"/>',
  nhaMay: '<path d="M3 20.500V10l6 4v-4l6 4V3.500h5.500v17zM7.500 17h.010M12 17h.010M16.500 17h.010"/>',
  hop: '<path d="M12 3l8 4.400v9.200L12 21l-8-4.400V7.400zM4 7.400l8 4.600 8-4.600M12 12v9"/>',
  lich: '<path d="M4 5.500h16v15H4zM4 10h16M8.500 3v4.500M15.500 3v4.500"/>',
  bieuDo: '<path d="M3.500 20.500h17M7 20v-6M12 20V9M17 20V4.500"/>',
  loiNoi: '<path d="M4 4.500h16v12h-8L7 20.500v-4H4zM8 8.500h8M8 12.500h5"/>',
  thuMuc: '<path d="M3 5h6.500l2 2.500H21v12H3z"/>',
  giay: '<path d="M5 3.500h14v17H5zM9 8h6M9 12h6M9 16h4"/>',
  mayIn: '<path d="M7 8V3.500h10V8M7 17H3.500V8h17v9H17M7 13.500h10v7H7z"/>',
  thuoc: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2"/>',
  mayTinh: '<path d="M3 4.500h18v12H3zM8.500 20.500h7M12 16.500v4"/>',
  totNghiep: '<path d="M12 4.500L2 9l10 4.500L22 9zM6 11v5.500c3 2.600 9 2.600 12 0V11"/>',
  diaCau: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.300 3.300 3.300 14.700 0 18M12 3c-3.300 3.300-3.300 14.700 0 18"/>',
  maVach: '<path d="M4 5v14M7.500 5v14M10.500 5v14M13.500 5v14M17 5v14M20 5v14"/>',
  sao: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900-4.300-4.100 5.900-.800z"/>',
};

export const iconPaths = (name) => ICONS[name] || '';

const iconCache = new Map();
export function icon(name) {
  if (!iconCache.has(name)) {
    const template = document.createElement('template');
    template.innerHTML = `<svg class="bt" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
    iconCache.set(name, template.content.firstChild);
  }
  return iconCache.get(name).cloneNode(true);
}

export function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
}

/** Chỉ nhận địa chỉ mở được an toàn; "abc.com" được hiểu là https://abc.com. */
export function safeUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return `mailto:${text}`;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return '';
    if (url.protocol.startsWith('http') && !/\.|^localhost$/.test(url.hostname)) return '';
    return url.href;
  } catch {
    return '';
  }
}

export const hostOf = (url) => {
  try {
    const u = new URL(url);
    return u.protocol.startsWith('http') ? u.hostname.replace(/^www\./, '') : u.pathname;
  } catch {
    return url;
  }
};

export const prettyUrl = (url) => {
  const text = url.replace(/^(https?:\/\/(www\.)?|mailto:|tel:)/, '').replace(/\/$/, '');
  try { return decodeURI(text); } catch { return text; }
};

// ---------------------------------------------------------------------------
// Lớp nổi (khung chi tiết, hình phóng to, hộp thoại).
// Mỗi lớp mở ra thêm một bước vào lịch sử, nên nút Back của điện thoại đóng lớp trên cùng
// thay vì thoát khỏi trang.
// ---------------------------------------------------------------------------

const layers = [];
// Trong khung xem thử của trang tạo thì không ghi lịch sử, để nút Back vẫn thuộc về trang tạo.
const framed = window.parent !== window;

export const topLayer = () => layers[layers.length - 1];

/** Khóa cuộn phần nền khi có khung nổi; bù bề rộng thanh cuộn để trang không nhảy ngang. */
function syncScrollLock() {
  const root = document.documentElement;
  const lock = layers.length > 0;
  if (lock === root.classList.contains('khoa-cuon')) return;
  if (lock) root.style.setProperty('--thanh-cuon', `${window.innerWidth - root.clientWidth}px`);
  root.classList.toggle('khoa-cuon', lock);
}

/**
 * Mở một lớp. `quiet`: hiện ra mà không giành con trỏ, dùng khi trang tạo mở hộ trong khung xem kế bên.
 * `onBack`: trả về true khi nút Back còn thứ khác để đóng trước, lúc đó lớp này ở lại.
 */
export function openLayer({ dialog, hash = '', quiet = false, onClose, onBack }) {
  const layer = { id: uid(), dialog, onClose, onBack, waiting: [] };
  layers.push(layer);
  if (!framed) history.pushState({ lop: layers.map((l) => l.id) }, '', hash ? `#${hash}` : undefined);
  if (!dialog.isConnected) document.body.append(dialog);
  if (quiet) dialog.setAttribute('open', '');
  else dialog.showModal();
  dialog.classList.toggle('tam-im', quiet);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeLayer(layer);
  });
  dialog.addEventListener('close', () => {
    if (layers.includes(layer)) closeLayer(layer);
  });
  // Chỉ đóng khi cả nhấn lẫn thả đều ở ngoài khung: bôi đen chữ rồi thả tay ra ngoài thì không đóng.
  let outside = false;
  dialog.addEventListener('pointerdown', (event) => { outside = event.target === dialog; });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && outside) closeLayer(layer);
  });
  syncScrollLock();
  return layer;
}

/** Đóng một lớp (và mọi lớp nằm trên nó). Trả về lời hứa hoàn tất khi đã đóng xong. */
export function closeLayer(layer = topLayer()) {
  const index = layers.indexOf(layer);
  if (index < 0) return Promise.resolve();
  if (framed) {
    while (layers.includes(layer)) dismiss(topLayer());
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    layer.waiting.push(resolve);
    history.go(index - layers.length);
  });
}

function dismiss(layer) {
  layers.splice(layers.indexOf(layer), 1);
  if (layer.dialog.open) layer.dialog.close();
  layer.dialog.remove();
  syncScrollLock();
  layer.onClose?.();
  layer.waiting.forEach((resolve) => resolve());
}

window.addEventListener('popstate', (event) => {
  const alive = new Set(event.state?.lop || []);
  while (layers.length && !alive.has(topLayer().id)) {
    const layer = topLayer();
    if (!layer.waiting.length && layer.onBack?.()) { history.pushState({ lop: layers.map((l) => l.id) }, ''); return; }
    dismiss(layer);
  }
});

/** Hộp thoại có tiêu đề, nội dung và nút đóng. */
export function sheet({ title, body, footer, wide = false, className = '', hash, quiet, onClose, onBack }) {
  const titleId = `td-${uid()}`;
  const content = h('div', { class: 'tam-than' }, body);
  const dialog = h('dialog', { class: `tam ${wide ? 'tam-rong' : ''} ${className}`, 'aria-labelledby': titleId },
    h('div', { class: 'tam-khung' },
      h('header', { class: 'tam-dau' },
        h('h2', { id: titleId }, title),
        h('button', { class: 'nut-tron', type: 'button', 'aria-label': 'Đóng', onclick: () => closeLayer(layer) }, icon('dong'))),
      content,
      footer && h('footer', { class: 'tam-cuoi' }, footer)));
  const layer = openLayer({ dialog, hash, quiet, onClose, onBack });
  layer.body = content;
  return layer;
}

/** Hỏi một câu; trả về true khi bấm nút đồng ý. */
export function confirmBox({ title, message, ok = 'Đồng ý', cancel = 'Để sau', danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const layer = sheet({
      title,
      className: 'tam-nho',
      body: h('p', {}, message),
      footer: [
        h('button', { class: 'nut nut-vien', type: 'button', onclick: () => closeLayer(layer) }, cancel),
        h('button', { class: `nut ${danger ? 'nut-do' : ''}`, type: 'button', onclick: () => { answer = true; closeLayer(layer); } }, ok),
      ],
      onClose: () => resolve(answer),
    });
  });
}

let toastTimer;
/** Thông báo ngắn ở cuối màn hình, có thể kèm một nút (ví dụ Hoàn tác). */
export function toast(message, { action, onAction, tone = '', time } = {}) {
  document.querySelectorAll('.bao').forEach((el) => el.remove());
  clearTimeout(toastTimer);
  const el = h('div', { class: `bao ${tone && `bao-${tone}`}`, role: tone === 'loi' ? 'alert' : 'status' },
    h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { el.remove(); onAction(); } }, action));
  // Trong hộp thoại thì nằm ngay trên hàng nút, không che nút.
  const dialog = topLayer()?.dialog;
  (dialog?.querySelector('.tam-cuoi') || dialog || document.body).append(el);
  toastTimer = setTimeout(() => el.remove(), time || (action ? 8000 : tone === 'loi' ? 9000 : 3500));
}

export function debounce(fn, wait) {
  let timer;
  const run = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; fn(...args); }, wait);
  };
  run.cancel = () => { clearTimeout(timer); timer = undefined; };
  run.pending = () => timer !== undefined;
  return run;
}

export function loadScript(src) {
  loadScript.done ||= new Map();
  if (!loadScript.done.has(src)) {
    loadScript.done.set(src, new Promise((resolve, reject) => {
      const el = h('script', { src, onload: resolve, onerror: () => { loadScript.done.delete(src); el.remove(); reject(new Error(`Không tải được ${src}`)); } });
      document.head.append(el);
    }));
  }
  return loadScript.done.get(src);
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  return url;
}

/** Tên tệp không dấu, dùng khi lưu lên kho và khi tải về. */
export const slug = (text) => String(text || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tep';
