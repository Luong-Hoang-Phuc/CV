// Đổi biểu tượng của một mục, một nội dung hoặc một link: chọn hình có sẵn, hoặc tải SVG, ICO, ảnh lên.
import { h, icon, sheet, closeLayer } from './chung.js';
import { button, pickFiles } from './bieu-mau.js';
import { SYMBOLS, mark } from './bieu-tuong.js';
import { isImage, storeIcon } from './nap.js';

const TYPES = '.svg,.ico,.png,.jpg,.jpeg,.webp,.gif,image/svg+xml,image/x-icon,image/png,image/jpeg,image/webp';

/**
 * Nút hiện biểu tượng đang dùng, bấm vào để đổi.
 * `fallback`: biểu tượng mặc định; bỏ trống là chỗ này được phép không có biểu tượng.
 * `set(icon, label)`: nhận biểu tượng mới, null là về mặc định.
 */
export function iconSlot(app, { ref, fallback = '', name, set, className = '' }) {
  const empty = !ref && !fallback;
  return h('button', {
    class: `bt-nut ${empty ? 'bt-trong' : ''} ${className}`, type: 'button', title: empty ? 'Thêm icon' : 'Đổi icon', 'aria-label': `${empty ? 'Thêm icon cho' : 'Đổi icon của'} ${name}`,
    onclick: () => openIconSheet(app, { ref, fallback, set }),
  }, empty ? icon('cong') : mark(ref, fallback), !empty && h('span', { class: 'bt-but' }, icon('but')));
}

/** Ô tên có nút icon đứng trước, dùng cho mục và nội dung. */
export const titleWithIcon = (app, slot, titleField) => h('div', { class: 'ten-bt' },
  h('div', { class: 'bt-o' }, h('span', { 'aria-hidden': 'true' }, 'Icon'), iconSlot(app, slot)), titleField);

function openIconSheet(app, { ref, fallback, set }) {
  const problem = h('p', { class: 'loi', role: 'alert' });
  const upload = button('Tải icon lên từ máy', async () => {
    const [file] = await pickFiles({ accept: TYPES });
    if (file) take(file);
  }, { name: 'taiLen' });
  const finish = (value, label) => closeLayer(layer).then(() => set(value, label));

  async function take(file) {
    problem.textContent = '';
    if (!isImage(file)) { problem.textContent = 'Chỉ nhận SVG, ICO, PNG, JPG hoặc WebP.'; return; }
    upload.disabled = true;
    upload.lastChild.data = 'Đang tải lên…';
    try {
      await finish(await storeIcon(app.store, file), 'Đổi icon');
    } catch (error) {
      problem.textContent = error.message;
      upload.disabled = false;
      upload.lastChild.data = 'Tải icon lên từ máy';
    }
  }

  const layer = sheet({
    title: 'Đổi icon', className: 'tam-nho',
    body: [
      h('div', { class: 'bt-tai' }, upload, h('p', { class: 'goi-y' }, 'SVG, ICO, PNG, JPG hoặc WebP. Đẹp nhất là SVG, hoặc PNG nền trong suốt khổ vuông.'), problem),
      h('h3', { class: 'bt-san' }, 'Hoặc chọn hình có sẵn'),
      h('div', { class: 'bt-luoi' }, Object.entries(SYMBOLS).map(([name, label]) => h('button', {
        type: 'button', title: label, 'aria-label': label, 'aria-pressed': String((ref ? ref.ten : fallback) === name),
        onclick: () => finish(name === fallback ? null : { ten: name }, 'Đổi icon'),
      }, icon(name)))),
    ],
    footer: ref && button(fallback ? 'Dùng icon mặc định' : 'Bỏ icon', () => finish(null, 'Bỏ icon'), { className: 'nut-vien' }),
    onClose: () => { app.takeImage = null; },
  });
  app.takeImage = take; // kéo thả hoặc dán hình thẳng vào khung này
}
