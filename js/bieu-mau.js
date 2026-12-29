// Các ô nhập và thao tác dùng chung của trang tạo.
import { h, icon, uid } from './chung.js';

/** Ô chữ có nhãn. `key` giữ con trỏ đứng yên khi khung soạn được vẽ lại. */
export function field({ label, value = '', key, onInput, hint, type = 'text', placeholder, rows, max, list, autocomplete = 'off', inputmode, className = '' }) {
  const id = `o-${uid()}`;
  const note = hint && h('p', { class: 'o-goi-y', id: `${id}-g` }, hint);
  const counter = max && h('span', { class: 'o-dem' });
  const control = h(rows ? 'textarea' : 'input', {
    id, class: 'o', value, placeholder, rows, autocomplete, inputmode, list,
    type: rows ? undefined : type, dataset: { khoa: key || '' },
    lang: 'vi', spellcheck: type === 'text' ? 'true' : 'false', 'aria-describedby': note ? `${id}-g` : undefined,
  });
  const count = () => {
    if (!counter) return;
    const length = control.value.trim().length;
    counter.textContent = `${length}/${max}`;
    counter.classList.toggle('qua', length > max);
  };
  const grow = () => { if (rows) autoGrow(control); };
  control.addEventListener('input', () => { count(); grow(); onInput(control.value.normalize('NFC')); });
  count();
  const box = h('div', { class: `o-khung ${className}` },
    h('label', { for: id }, h('span', {}, label), counter), control, note);
  box.control = control;
  if (rows) { control.style.setProperty('--dong', rows); queueMicrotask(grow); }
  return box;
}

/** Danh sách thả. `options` là các cặp [giá trị, chữ hiện ra]. */
export function selectField({ label, value = '', key, options, onInput }) {
  const id = `o-${uid()}`;
  const control = h('select', { id, class: 'o', value, dataset: { khoa: key || '' }, onchange: () => onInput(control.value) },
    options.map(([option, text]) => h('option', { value: option }, text)));
  const box = h('div', { class: 'o-khung' }, h('label', { for: id }, h('span', {}, label)), control);
  box.control = control;
  return box;
}

// Trình duyệt mới tự giãn ô theo chữ (field-sizing trong tao.css); trình duyệt cũ thì tính ở đây.
const SELF_GROWING = window.CSS?.supports?.('field-sizing', 'content');

export function autoGrow(area) {
  if (SELF_GROWING || !area.isConnected) return;
  // Thu ô lại để đo có thể làm khung cuộn nhảy lên, nên nhớ chỗ rồi trả lại.
  const places = [area.closest('.tam-than'), area.closest('.ban-soan'), document.scrollingElement].filter(Boolean).map((el) => [el, el.scrollTop]);
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight + 3}px`;
  places.forEach(([el, top]) => { if (el.scrollTop !== top) el.scrollTop = top; });
}

// Đang gõ dở một chữ (bộ gõ tiếng Việt trên điện thoại) mà vẽ lại ô thì mất chữ: đợi gõ xong mới vẽ.
let composing = false;
const waiting = new Set();
const flush = () => { composing = false; const jobs = [...waiting]; waiting.clear(); setTimeout(() => jobs.forEach((job) => job())); };
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', flush);
document.addEventListener('focusout', flush);

export function whenNotTyping(job) {
  if (composing && document.activeElement?.matches('input, textarea')) waiting.add(job);
  else job();
}

/** Công tắc bật tắt. */
export function toggle({ label, checked, onChange, className = '' }) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked, onchange: () => onChange(input.checked) });
  return h('label', { class: `cong-tac ${className}` }, input, h('i', { 'aria-hidden': 'true' }), h('span', {}, label));
}

export const iconButton = (name, label, onclick, { className = '', disabled = false, pressed } = {}) => h('button', {
  class: `nut-tron ${className}`, type: 'button', 'aria-label': label, title: label, disabled, 'aria-pressed': pressed === undefined ? undefined : String(pressed), onclick,
}, icon(name));

export const button = (label, onclick, { name, className = '', disabled = false, type = 'button' } = {}) => h('button', {
  class: `nut ${className}`, type, disabled, onclick,
}, name && icon(name), label);

/** Mở hộp chọn tệp của máy. */
export function pickFiles({ accept = '', multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: accept || undefined, multiple, hidden: true });
    const done = (files) => { input.remove(); resolve(files); };
    input.addEventListener('change', () => done([...input.files]));
    input.addEventListener('cancel', () => done([]));
    document.body.append(input);
    input.click();
  });
}

/** Vẽ lại một vùng mà không làm mất chỗ đang gõ hay vị trí cuộn. */
export function redraw(root, render) {
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.dataset?.khoa;
  const range = key && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  const top = root.scrollTop;
  render();
  root.querySelectorAll('textarea').forEach(autoGrow);
  root.scrollTop = top;
  if (!key) return;
  const next = root.querySelector(`[data-khoa="${CSS.escape(key)}"]`);
  next?.focus({ preventScroll: true });
  try { if (next && range) next.setSelectionRange(...range); } catch { /* ô không có con trỏ */ }
}

/**
 * Kéo tay nắm để đổi thứ tự, dùng được cả chuột lẫn ngón tay.
 * Phần tử đang kéo đứng yên trong trang, các phần tử khác được chuyển qua hai bên nó.
 */
export function sortable(list, { handle, scroller, onDrop }) {
  list.addEventListener('pointerdown', (down) => {
    const grip = down.target.closest(handle);
    const row = grip?.closest('[data-id]');
    if (!row || row.parentElement !== list || down.button) return;
    down.preventDefault();
    const before = order(list).join();
    let pointerY = down.clientY;
    let frame = 0;
    const offset = down.clientY - row.getBoundingClientRect().top;
    row.classList.add('dang-keo');
    document.documentElement.classList.add('dang-keo-tha');

    const place = () => {
      const box = row.getBoundingClientRect();
      const top = pointerY - offset;
      const next = row.nextElementSibling;
      const prev = row.previousElementSibling;
      if (next?.dataset.id && top + box.height > next.getBoundingClientRect().top + next.offsetHeight / 2) list.insertBefore(next, row);
      else if (prev?.dataset.id && top < prev.getBoundingClientRect().top + prev.offsetHeight / 2) list.insertBefore(prev, row.nextSibling);
      row.style.transform = '';
      row.style.transform = `translateY(${pointerY - offset - row.getBoundingClientRect().top}px)`;
    };
    const tick = () => {
      const area = scroller();
      const box = area === document.scrollingElement ? { top: 64, bottom: window.innerHeight } : area.getBoundingClientRect();
      const speed = pointerY < box.top + 60 ? -11 : pointerY > box.bottom - 60 ? 11 : 0;
      if (speed) area.scrollBy(0, speed);
      place();
      frame = requestAnimationFrame(tick);
    };
    const move = (event) => { if (event.pointerId === down.pointerId) pointerY = event.clientY; };
    const end = (event) => {
      if (event.pointerId !== undefined && event.pointerId !== down.pointerId) return;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      row.classList.remove('dang-keo');
      row.style.transform = '';
      document.documentElement.classList.remove('dang-keo-tha');
      const after = order(list);
      if (after.join() !== before) onDrop(after);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    frame = requestAnimationFrame(tick);
  });
}

const order = (list) => [...list.children].map((el) => el.dataset.id).filter(Boolean);

/** Xếp mảng theo danh sách id mới. */
export function reorder(array, ids) {
  const rank = new Map(ids.map((id, i) => [id, i]));
  array.sort((a, b) => (rank.get(a.id) ?? 1e6) - (rank.get(b.id) ?? 1e6));
}

export function move(array, index, step) {
  const to = index + step;
  if (to < 0 || to >= array.length) return;
  array.splice(to, 0, ...array.splice(index, 1));
}

// --- Ô toàn văn có thanh định dạng ------------------------------------------------------

function surround(area, mark, fallback) {
  const { selectionStart: from, selectionEnd: to, value } = area;
  const chosen = value.slice(from, to) || fallback;
  const inside = chosen.trim();
  const lead = chosen.slice(0, chosen.indexOf(inside));
  const tail = chosen.slice(lead.length + inside.length);
  area.setRangeText(`${lead}${mark}${inside}${mark}${tail}`, from, to, 'select');
  area.setSelectionRange(from + lead.length + mark.length, from + lead.length + mark.length + inside.length);
}

/** Thêm hoặc bỏ dấu đầu dòng cho mọi dòng đang chọn. */
function prefixLines(area, make, pattern) {
  const { value } = area;
  const from = value.lastIndexOf('\n', area.selectionStart - 1) + 1;
  const end = value.indexOf('\n', area.selectionEnd);
  const to = end < 0 ? value.length : end;
  const lines = value.slice(from, to).split('\n');
  const all = lines.every((line) => !line.trim() || pattern.test(line)) && lines.some((l) => pattern.test(l));
  let n = 0;
  const next = lines.map((line) => {
    const bare = line.replace(/^\s*(#{1,4}\s+|[-•]\s+|\d+[.)]\s+)/, '');
    if (all || (!bare.trim() && lines.length > 1)) return bare;
    return make(n++) + bare;
  }).join('\n');
  area.setRangeText(next, from, to, 'end');
}

export function richArea({ value, key, onInput, placeholder, onLink, tools = [] }) {
  const area = h('textarea', { class: 'o o-van-ban', rows: 8, value, placeholder, lang: 'vi', spellcheck: 'true', 'aria-label': 'Toàn văn', dataset: { khoa: key } });
  const changed = () => { autoGrow(area); onInput(area.value.normalize('NFC')); };
  const act = (fn) => () => { area.focus({ preventScroll: true }); fn(); changed(); };
  area.addEventListener('input', changed);
  area.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return;
    // Xuống dòng trong danh sách thì tự thêm dấu đầu dòng; dòng trống thì thoát danh sách.
    const start = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1;
    const mark = area.value.slice(start, area.selectionStart).match(/^(\s*)(?:([-•])|(\d+)([.)]))\s+/);
    if (!mark) return;
    event.preventDefault();
    const rest = area.value.slice(start + mark[0].length, area.selectionStart);
    if (!rest.trim()) area.setRangeText('', start, area.selectionStart, 'end');
    else area.setRangeText(`\n${mark[1]}${mark[2] || `${Number(mark[3]) + 1}${mark[4]}`} `, area.selectionStart, area.selectionEnd, 'end');
    changed();
  });
  // Chạm vào chỗ [Điền ...] thì chọn cả cụm, gõ là thay luôn.
  area.addEventListener('click', () => {
    if (area.selectionStart !== area.selectionEnd) return;
    const at = area.selectionStart;
    const from = area.value.lastIndexOf('[', at - 1);
    const to = area.value.indexOf(']', at) + 1;
    if (from < 0 || !to || !/^\[\s*điền\b[^\]\n]*\]$/iu.test(area.value.slice(from, to))) return;
    area.setSelectionRange(from, to);
  });
  const tool = (label, title, fn, className = '') => h('button', { type: 'button', class: `cc ${className}`, title, 'aria-label': title, onmousedown: (e) => e.preventDefault(), onclick: act(fn) }, label);
  const bar = h('div', { class: 'cc-thanh', role: 'toolbar', 'aria-label': 'Định dạng' },
    tool('B', 'Chữ đậm', () => surround(area, '**', 'chữ đậm'), 'cc-dam'),
    tool('I', 'Chữ nghiêng', () => surround(area, '*', 'chữ nghiêng'), 'cc-nghieng'),
    tool('Tiêu đề', 'Tiêu đề nhỏ', () => prefixLines(area, () => '## ', /^\s*#{1,4}\s/)),
    tool('• Gạch', 'Gạch đầu dòng', () => prefixLines(area, () => '- ', /^\s*[-•]\s/)),
    tool('1. Số', 'Đánh số', () => prefixLines(area, (n) => `${n + 1}. `, /^\s*\d+[.)]\s/)),
    h('button', {
      type: 'button', class: 'cc', title: 'Gắn link vào chữ', 'aria-label': 'Gắn link vào chữ', onmousedown: (e) => e.preventDefault(),
      onclick: async () => {
        const [from, to] = [area.selectionStart, area.selectionEnd];
        const link = await onLink(area.value.slice(from, to));
        if (!link) return;
        area.focus({ preventScroll: true });
        area.setRangeText(link.label ? `[${link.label.replace(/[[\]]/g, '')}](${link.url})` : link.url, from, to, 'end');
        changed();
      },
    }, 'Link'),
    tools);
  const box = h('div', { class: 'van-ban-khung' }, bar, area);
  box.control = area;
  box.insert = (text, { append = true } = {}) => {
    const now = area.value.trimEnd();
    area.value = append && now ? `${now}\n\n${text}` : text;
    changed();
  };
  area.style.setProperty('--dong', 8);
  queueMicrotask(() => autoGrow(area));
  return box;
}
