// Khung xem kế bên: trang xem thật nằm trong một khung nhỏ, nhận bản đang soạn và đổi ngay khi gõ.
import { h, icon, sheet, debounce, $ } from './chung.js';
import { iconButton } from './bieu-mau.js';
import { pageUrl } from './kho.js';

const SIZES = { dt: ['Điện thoại', 'dienThoai', 390], lap: ['Laptop', 'manHinh', 1240] };
const KEY = 'cv-portfolio:khung-xem';

let size = 'dt';
try { if (localStorage.getItem(KEY) === 'lap') size = 'lap'; } catch { /* bỏ qua */ }
export const previewSize = () => size;

/** `actual`: hiện đúng bề ngang màn hình đang dùng, dành cho điện thoại thật. */
export function createPreview(app, { actual = false } = {}) {
  const frame = h('iframe', { src: 'xem.html?xemthu', title: 'Trang xem, bản đang soạn' });
  const device = h('div', { class: 'may' }, frame);
  const stage = h('div', { class: `thu ${actual ? 'thu-that' : ''}` }, device);
  let ready = false;
  let look = null;

  const post = (message) => { if (ready) frame.contentWindow?.postMessage({ type: 'xem-thu', ...message }, location.origin); };
  const send = () => post({ data: app.draft.data, site: pageUrl(app.store.me.manager ? '' : app.store.me.slug) });
  const listen = (event) => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.type !== 'xem-thu-san-sang') return;
    ready = true;
    send();
    if (look) post({ look });
  };
  window.addEventListener('message', listen);
  const soon = debounce(send, 120);
  const stop = app.draft.subscribe((event) => { if (event.type === 'sua' || event.type === 'thay') soon(); });

  /** Thu nhỏ khung cho vừa cột mà trang bên trong vẫn có bề ngang thật của điện thoại hoặc laptop. */
  const fit = () => {
    if (actual || !stage.clientWidth) return;
    device.classList.toggle('may-lap', size === 'lap');
    const width = SIZES[size][2];
    const box = getComputedStyle(stage);
    const room = stage.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
    const height = stage.clientHeight - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom);
    const scale = Math.min(1, room / width);
    device.style.width = `${width * scale}px`;
    device.style.height = `${size === 'dt' ? Math.min(height, 844 * scale) : height}px`;
    Object.assign(frame.style, { width: `${width}px`, height: `${device.offsetHeight / scale}px`, transform: `scale(${scale})` });
  };
  const watch = new ResizeObserver(fit);
  watch.observe(stage);

  return {
    stage, fit,
    /** Chỉ chỗ đang soạn cho khung xem: { part, section, item, full }. */
    look(next) {
      if (JSON.stringify(next) === JSON.stringify(look)) return;
      look = next;
      soon.cancel();
      post({ look, data: app.draft.data });
    },
    /** Đang mở toàn văn hay hình phóng to trong khung thì đóng thứ đó. Trả về false khi không có gì để đóng. */
    back() {
      const inner = [...(frame.contentDocument?.querySelectorAll('dialog[open]:not(.tam-im)') || [])].at(-1);
      inner?.dispatchEvent(new Event('cancel', { cancelable: true }));
      return Boolean(inner);
    },
    stop() { stop(); soon.cancel(); watch.disconnect(); window.removeEventListener('message', listen); },
  };
}

/** Nút chọn Điện thoại / Laptop, nhớ lựa chọn cho lần sau. */
export function sizeSwitch(onChange) {
  const group = `co-${Math.random()}`;
  return h('div', { class: 'chon-man', role: 'radiogroup', 'aria-label': 'Cỡ màn hình xem thử' },
    Object.entries(SIZES).map(([id, [name, symbol]]) => h('label', {},
      h('input', { type: 'radio', name: group, checked: size === id, onchange: () => {
        size = id;
        try { localStorage.setItem(KEY, id); } catch { /* bỏ qua */ }
        onChange();
      } }),
      h('span', {}, icon(symbol), name))));
}

/** Xem thử cả màn hình: trên điện thoại là cách xem duy nhất, trên laptop là bản phóng lớn của khung kế bên. */
export function openPreview(app, { actual, onClose }) {
  const preview = createPreview(app, { actual });
  const layer = sheet({
    title: 'Xem thử', wide: true, className: 'tam-thu', body: preview.stage, onBack: preview.back,
    onClose: () => { preview.stop(); onClose?.(); },
  });
  if (!actual) $('.tam-dau .nut-tron', layer.dialog).before(sizeSwitch(preview.fit));
  preview.look(app.lookingAt());
  return layer;
}

export const enlargeButton = (onclick) => iconButton('noRong', 'Phóng lớn khung xem', onclick);
