// Soạn một mục: danh sách nội dung, thêm từ hình, tệp, link, chữ, và khung sửa từng nội dung.
import { h, icon, uid, sheet, closeLayer, toast, safeUrl, formatSize, hostOf } from './chung.js';
import { field, toggle, iconButton, button, pickFiles, redraw, sortable, reorder, move, richArea } from './bieu-mau.js';
import { LAYOUTS, guideOf, newItem, newLink, carStatus, sortedByTime, hasReminder, itemHasContent } from './du-lieu.js';
import { renderText, htmlToText } from './van-ban.js';
import { fileUrl } from './kho.js';
import { describeLink } from './lien-ket.js';
import { isImage, isPdf, canReadText, baseName, storeImage, storeFile, pdfToImages, readText } from './nap.js';
import { openZoom } from './phong-to.js';

const PDF_PAGES = 20;

export const findSection = (data, id) => data.sections.find((s) => s.id === id);
export function findItem(data, id) {
  for (const section of data.sections) {
    const index = section.items.findIndex((it) => it.id === id);
    if (index >= 0) return { section, item: section.items[index], index };
  }
  return null;
}

const editSection = (app, id, label, fn, options) => app.draft.change(label, (data) => {
  const section = findSection(data, id);
  if (section) fn(section, data);
}, options);

const editItem = (app, id, label, fn, options) => app.draft.change(label, (data) => {
  const found = findItem(data, id);
  if (found) fn(found.item, found.section, data);
}, options);

export const hasUnfinished = (item) => [item.title, item.when, item.caption, item.body].some(hasReminder);

// --- Thêm nội dung ------------------------------------------------------------------

function createItem(app, sectionId, fields) {
  const item = newItem(fields);
  editSection(app, sectionId, `Thêm ${guideOf(sectionId).add}`, (section) => section.items.push(item));
  return item.id;
}

/** Tên tệp do máy ảnh hay điện thoại tự đặt thì không dùng làm tiêu đề. */
const niceName = (name) => {
  const base = baseName(name);
  return /^(img|dsc|dscn|image|photo|hinh|anh|screenshot|screen shot|ảnh chụp|z\d|received|fb_img|viber|zalo|scan|untitled|download)[\s_-]*\d*/i.test(base) || /^[\d\s()_-]+$/.test(base) ? '' : base;
};

const batches = new Map(); // id hình -> [lượt chọn, thứ tự], để hình tải xong trước không chen lên trước
function insertInOrder(list, image, batch, seq) {
  batches.set(image.id, [batch, seq]);
  const at = list.findIndex((other) => { const [b, n] = batches.get(other.id) || []; return b === batch && n > seq; });
  list.splice(at < 0 ? list.length : at, 0, image);
}

function addImages(app, itemId, files) {
  const batch = uid();
  files.forEach((file, seq) => app.uploads.add({
    target: itemId, kind: 'hinh', name: file.name, preview: URL.createObjectURL(file),
    run: (onProgress) => storeImage(app.store, file, onProgress),
    done: (image) => editItem(app, itemId, 'Thêm hình', (item) => insertInOrder(item.images, image, batch, seq)),
  }));
}

const appendText = (now, more) => (now.trim() ? `${now.trimEnd()}\n\n${more}` : more);

function readInto(app, itemId, name, getBlob) {
  app.uploads.add({
    target: itemId, kind: 'chu', name: `Đọc chữ từ ${name}`,
    run: async () => readText(await getBlob(), name),
    done: (text) => editItem(app, itemId, `Lấy chữ từ ${name}`, (item) => { item.body = appendText(item.body, text); }),
  });
}

function pagesInto(app, itemId, name, getBlob, from, to) {
  app.uploads.add({
    target: itemId, kind: 'hinh', name: `Trang của ${name}`,
    run: async (onProgress) => pdfToImages(app.store, await getBlob(), { from, to, onPage: (done, all) => onProgress(done / all) }),
    done: ({ images, pages }) => {
      editItem(app, itemId, 'Thêm trang PDF', (item) => item.images.push(...images));
      if (to > 1 && pages > to) toast(`Tệp có ${pages} trang, đã lấy ${to} trang đầu.`);
    },
  });
}

/** Hỏi dùng tệp vào việc gì. Trả về null khi bấm thoát. */
function askFileUse(files) {
  const pdf = files.some((f) => isPdf(f.name));
  const readable = files.some((f) => canReadText(f.name));
  const onlyText = files.every((f) => /\.(docx|txt|md)$/i.test(f.name));
  const choice = { attach: !onlyText, text: onlyText, cover: pdf, pages: false };
  return new Promise((resolve) => {
    let result = null;
    const go = button('Thêm', () => { result = choice; closeLayer(layer); });
    const option = (key, label, note) => h('label', { class: 'chon' },
      h('input', { type: 'checkbox', checked: choice[key], onchange: (e) => { choice[key] = e.target.checked; go.disabled = !Object.values(choice).some(Boolean); } }),
      h('span', {}, label, note && h('small', {}, note)));
    const layer = sheet({
      title: files.length === 1 ? files[0].name : `${files.length} tệp`,
      className: 'tam-nho',
      body: [
        h('fieldset', { class: 'chon-nhom' }, h('legend', {}, 'Dùng tệp này để'),
          readable && option('text', 'Lấy chữ đưa vào toàn văn'),
          pdf && option('cover', 'Lấy trang đầu làm hình'),
          pdf && option('pages', 'Lấy mọi trang thành hình', `Tối đa ${PDF_PAGES} trang, người xem đọc ngay trên trang`),
          option('attach', 'Cho người xem tải tệp gốc', 'Ai có link cũng mở được. Xóa thông tin khách hàng trước khi đưa lên.')),
      ],
      footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), go],
      onClose: () => resolve(result),
    });
  });
}

/** Thêm tệp vào một nội dung có sẵn (`itemId`) hoặc tạo nội dung mới trong mục (`sectionId`). */
export async function addFiles(app, { sectionId, itemId }, files) {
  const backup = files.find((f) => /\.json$/i.test(f.name));
  if (backup) { app.importBackup(backup); return; }
  const images = files.filter(isImage);
  const others = files.filter((f) => !isImage(f));
  const use = others.length ? await askFileUse(others) : {};
  if (!use || !files.length) return;
  const target = itemId || createItem(app, sectionId, { title: niceName((others[0] || images[0]).name) });
  if (images.length) addImages(app, target, images);
  for (const file of others) {
    const blob = async () => file;
    if (use.attach) {
      app.uploads.add({
        target, kind: 'tep', name: file.name,
        run: (onProgress) => storeFile(app.store, file, onProgress),
        done: (ref) => editItem(app, target, 'Thêm tệp', (item) => item.files.push(ref)),
      });
    }
    if (isPdf(file.name) && (use.cover || use.pages)) pagesInto(app, target, file.name, blob, 1, use.pages ? PDF_PAGES : 1);
    if (use.text && canReadText(file.name)) readInto(app, target, file.name, blob);
  }
  if (!itemId) openItem(app, target);
}

function putLinks(item, links) {
  for (const { label, url } of links) {
    const info = describeLink(url);
    if (info.kind === 'image') { item.images.push({ id: uid(), path: '', thumb: '', w: 0, h: 0, note: label, url: info.url }); continue; }
    item.links.push(newLink(label, info.url));
    if (info.cover && !item.images.length) item.images.push({ id: uid(), path: '', thumb: '', w: 480, h: 360, note: '', url: info.cover });
  }
}

export function addLinks(app, { sectionId, itemId }, links) {
  if (!links.length) return;
  if (itemId) { editItem(app, itemId, 'Thêm link', (item) => putLinks(item, links)); return; }
  const item = newItem({ title: links[0].label });
  putLinks(item, links);
  editSection(app, sectionId, 'Thêm link', (section) => section.items.push(item));
  openItem(app, item.id);
}

/** Tách chữ dán vào thành các link, mỗi dòng một link; dòng dạng "Tên: https://..." thì lấy cả tên. */
export function parseLinks(text) {
  const found = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const match = line.match(/^(.*?)[\s:|–-]*((?:https?:\/\/|www\.)\S+)$/i);
    const url = safeUrl(match ? match[2] : line);
    if (!url || (!match && /\s/.test(line))) return null;
    found.push({ label: match ? match[1].trim() : '', url });
  }
  return found.length ? found : null;
}

export function askLinks({ title = 'Thêm link', label = '', single = false } = {}) {
  return new Promise((resolve) => {
    let result = null;
    let links = null;
    const status = h('p', { class: 'o-goi-y', 'aria-live': 'polite' });
    const go = button('Thêm', () => submit(), { disabled: true });
    const name = field({ label: 'Chữ hiện ra (không bắt buộc)', value: label, onInput: () => {}, placeholder: 'Ví dụ: Video vận hành máy in' });
    const address = field({
      label: single ? 'Link' : 'Link, mỗi dòng một link', rows: single ? undefined : 2, type: 'url', inputmode: 'url', placeholder: 'https://',
      onInput: (value) => {
        links = parseLinks(value);
        go.disabled = !links;
        const kinds = { video: 'Video, phát ngay trên trang', media: 'Video, phát ngay trên trang', image: 'Hình, hiện ngay trên trang', link: 'Link mở ở trang mới' };
        status.textContent = !value.trim() ? '' : !links ? 'Link chưa đúng.' : links.length > 1 ? `${links.length} link` : kinds[describeLink(links[0].url).kind];
      },
    });
    const submit = () => {
      if (!links) return;
      if (links.length === 1) links[0].label = name.control.value.trim() || links[0].label;
      result = links;
      closeLayer(layer);
    };
    address.control.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (single || !e.shiftKey) && links) { e.preventDefault(); submit(); } });
    const layer = sheet({
      title, className: 'tam-nho', body: [address, status, name],
      footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), go],
      onClose: () => resolve(result),
    });
    address.control.focus();
  });
}

/** Dòng đầu làm tiêu đề, phần còn lại vào toàn văn. */
export function addText(app, { sectionId, itemId }, text) {
  const clean = text.trim();
  if (!clean) return;
  if (itemId) { editItem(app, itemId, 'Thêm chữ', (item) => { item.body = appendText(item.body, clean); }); return; }
  const [first, ...rest] = clean.split('\n');
  const title = first.replace(/^#{1,4}\s+|^[-•]\s+/, '').replace(/\*\*/g, '').trim();
  const short = title.length <= 120;
  openItem(app, createItem(app, sectionId, { title: short ? title : '', body: (short ? rest.join('\n') : clean).trim() }));
}

function askText() {
  return new Promise((resolve) => {
    let result = '';
    const area = field({ label: 'Gõ hoặc dán chữ', rows: 9, onInput: () => {}, hint: 'Dòng đầu là tiêu đề, phần còn lại vào toàn văn. Dán từ Word vẫn giữ tiêu đề, chữ đậm và gạch đầu dòng.' });
    pasteRich(area.control);
    const layer = sheet({
      title: 'Thêm chữ', body: area,
      footer: [button('Thôi', () => closeLayer(layer), { className: 'nut-vien' }), button('Thêm', () => { result = area.control.value; closeLayer(layer); })],
      onClose: () => resolve(result),
    });
    area.control.focus();
  });
}

/** Dán từ Word, Google Docs, trang web: đổi định dạng sang dạng chữ của trang này. */
export function pasteRich(area) {
  area.addEventListener('paste', (event) => {
    const html = event.clipboardData.getData('text/html');
    if (!html || !/<(b|strong|i|em|h[1-6]|li|a|table)\b|font-weight/i.test(html)) return;
    const text = htmlToText(html);
    if (!text) return;
    event.preventDefault();
    area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

// --- Màn hình một mục -----------------------------------------------------------------

const thumbOf = (item) => {
  const image = item.images[0];
  if (image) return h('img', { class: 'hang-hinh', src: fileUrl(image, { thumb: true }), alt: '', loading: 'lazy' });
  const kind = item.files.length ? 'tep' : item.links.length ? 'link' : 'chu';
  return h('span', { class: 'hang-hinh hang-khong' }, icon(kind));
};

function itemRow(app, item) {
  const busy = app.uploads.of(item.id).length;
  const flip = () => { editItem(app, item.id, item.on ? 'Ẩn nội dung' : 'Hiện nội dung', (it) => { it.on = !it.on; }); app.drawPane(); };
  const grip = iconButton('nam', 'Kéo để đổi thứ tự, hoặc bấm mũi tên lên xuống', () => {}, { className: 'tay-nam' });
  grip.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    editItem(app, item.id, 'Đổi thứ tự', (it, section) => move(section.items, section.items.indexOf(it), step));
    app.drawPane();
    document.querySelector(`[data-id="${item.id}"] .tay-nam`)?.focus();
  });
  return h('article', { class: `hang ${item.on ? '' : 'hang-an'}`, dataset: { id: item.id } },
    grip,
    h('button', { class: 'hang-mo', type: 'button', onclick: () => openItem(app, item.id) },
      thumbOf(item),
      h('span', { class: 'hang-chu' },
        h('b', {}, item.title || 'Chưa có tiêu đề'),
        (item.when || item.caption) && h('small', {}, [item.when, item.caption].filter(Boolean).join(' · ')),
        busy > 0 && h('small', { class: 'nhac' }, 'Đang tải lên…'),
        hasUnfinished(item) && h('small', { class: 'nhac' }, 'Còn chỗ [Điền …]'))),
    iconButton(item.on ? 'mat' : 'matTat', item.on ? 'Đang hiện, bấm để ẩn' : 'Đang ẩn, bấm để hiện', flip, { pressed: item.on }));
}

const LAYOUT_ICONS = {
  the: '<path d="M4 5h7v8H4zM13 5h7v8h-7zM4 16h7M13 16h7M4 19h5M13 19h5"/>',
  moc: '<path d="M6 4v16M6 6h.01M6 12h.01M6 18h.01" /><circle cx="6" cy="6" r="1.800"/><circle cx="6" cy="12" r="1.800"/><circle cx="6" cy="18" r="1.800"/><path d="M11 6h9M11 12h9M11 18h9"/>',
  ds: '<path d="M4 5h16v5H4zM4 14h16v5H4z"/>',
};
const layoutIcon = (name) => {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg class="bt" viewBox="0 0 24 24" aria-hidden="true">${LAYOUT_ICONS[name]}</svg>`;
  return holder.content.firstChild;
};

export function sectionPane(app, sectionId) {
  const { data } = app.draft;
  const section = findSection(data, sectionId);
  const guide = guideOf(sectionId);
  const place = { sectionId };
  const index = data.sections.indexOf(section);
  const inOrder = section.layout === 'moc' && sortedByTime(section.items);

  const shift = (step) => { app.draft.change('Đổi thứ tự mục', (d) => move(d.sections, d.sections.findIndex((s) => s.id === sectionId), step)); app.drawPane(); };
  const remove = () => {
    app.goHome();
    app.draft.change(`Xóa mục ${section.title}`, (d) => { d.sections = d.sections.filter((s) => s.id !== sectionId); });
    toast(`Đã xóa mục “${section.title}”.`, { action: 'Hoàn tác', onAction: () => app.undo() });
  };

  const list = h('div', { class: 'cac-hang' }, section.items.map((item) => itemRow(app, item)));
  sortable(list, {
    handle: '.tay-nam', scroller: app.scroller,
    onDrop: (ids) => { editSection(app, sectionId, 'Đổi thứ tự', (s) => reorder(s.items, ids)); app.drawPane(); },
  });

  const adders = [
    ['hinh', 'Hình', async () => addFiles(app, place, await pickFiles({ accept: 'image/*', multiple: true }))],
    ['tep', 'Tệp', async () => addFiles(app, place, await pickFiles({ multiple: true }))],
    ['link', 'Link', async () => addLinks(app, place, await askLinks() || [])],
    ['chu', 'Chữ', async () => addText(app, place, await askText())],
  ];

  return [
    h('header', { class: 'o-dau' },
      field({ label: 'Tên mục', value: section.title, key: 'ten-muc', className: 'o-lon', onInput: (v) => editSection(app, sectionId, 'Sửa tên mục', (s) => { s.title = v; }, { key: `ten-${sectionId}` }) }),
      h('p', { class: 'goi-y' }, guide.hint)),
    h('div', { class: 'tuy-chon' },
      toggle({ label: 'Hiện trên trang xem', checked: section.on, onChange: (on) => { editSection(app, sectionId, on ? 'Hiện mục' : 'Ẩn mục', (s) => { s.on = on; }); app.drawPane(); } }),
      h('fieldset', { class: 'kieu' }, h('legend', {}, 'Kiểu hiển thị'),
        Object.entries(LAYOUTS).map(([id, name]) => h('label', {},
          h('input', { type: 'radio', name: 'kieu', value: id, checked: section.layout === id, onchange: () => { editSection(app, sectionId, 'Đổi kiểu hiển thị', (s) => { s.layout = id; }); app.drawPane(); } }),
          h('span', {}, layoutIcon(id), name))))),
    h('section', { class: 'them', 'aria-label': `Thêm ${guide.add}` },
      h('h3', {}, `Thêm ${guide.add} từ`),
      h('div', { class: 'them-nut' }, adders.map(([name, label, run]) => h('button', { type: 'button', onclick: run }, icon(name), label))),
      h('p', { class: 'chi-may-tinh' }, 'Hoặc kéo thả, dán (Ctrl+V) hình, tệp, link, chữ thẳng vào trang này.')),
    inOrder && h('p', { class: 'loi-nhan' }, 'Các mốc chưa theo thứ tự thời gian.',
      button('Xếp lại', () => { editSection(app, sectionId, 'Xếp theo thời gian', (s) => reorder(s.items, inOrder.map((it) => it.id))); app.drawPane(); }, { className: 'nut-vien nut-nho' })),
    section.items.length ? list : h('p', { class: 'trong' }, 'Chưa có nội dung. Mục trống không hiện ở trang xem.'),
    button(`Thêm ${guide.add} trống`, () => openItem(app, createItem(app, sectionId, {})), { name: 'cong', className: 'nut-vien nut-them' }),
    h('div', { class: 'quan-ly' },
      button('Lên', () => shift(-1), { name: 'len', className: 'nut-phu', disabled: index === 0 }),
      button('Xuống', () => shift(1), { name: 'xuong', className: 'nut-phu', disabled: index === data.sections.length - 1 }),
      button('Xóa mục', remove, { name: 'xoa', className: 'nut-phu nut-xoa' })),
  ];
}

// --- Khung sửa một nội dung --------------------------------------------------------------

const block = (title, actions, ...content) => h('section', { class: 'khoi' },
  h('div', { class: 'khoi-dau' }, h('h3', {}, title), actions), content);

function jobRow(app, job) {
  const bar = h('progress', { max: '1', value: String(job.progress) });
  job.onProgress = (n) => { bar.value = n; };
  return h('div', { class: `viec ${job.error ? 'viec-hong' : ''}` },
    job.preview ? h('img', { src: job.preview, alt: '' }) : icon(job.kind === 'chu' ? 'chu' : job.kind === 'hinh' ? 'hinh' : 'tep'),
    h('div', {}, h('b', {}, job.name), job.error ? h('small', {}, job.error) : bar),
    job.error && button('Thử lại', () => app.uploads.retry(job), { className: 'nut-vien nut-nho' }),
    job.error && iconButton('dong', 'Bỏ', () => app.uploads.drop(job)));
}
export { jobRow };

function pictureTile(app, itemId, image, index, images) {
  const change = (label, fn, options) => editItem(app, itemId, label, fn, options);
  const zoom = () => openZoom(images.map((img) => ({ full: fileUrl(img), thumb: img.path ? fileUrl(img, { thumb: true }) : '', w: img.w, h: img.h, note: img.note })), index);
  return h('div', { class: 'hinh-o' },
    h('button', { class: 'hinh-xem', type: 'button', 'aria-label': 'Phóng to hình', onclick: zoom },
      h('img', { src: fileUrl(image, { thumb: true }), alt: '', loading: 'lazy' }), index === 0 && h('span', { class: 'hinh-bia' }, 'Hình bìa')),
    h('input', { class: 'o', type: 'text', value: image.note, placeholder: 'Ghi chú hình', 'aria-label': 'Ghi chú hình', lang: 'vi', dataset: { khoa: `ghi-${image.id}` },
      oninput: (e) => change('Sửa ghi chú hình', (it) => { const img = it.images.find((x) => x.id === image.id); if (img) img.note = e.target.value.normalize('NFC'); }, { key: `ghi-${image.id}` }) }),
    h('div', { class: 'hinh-nut' },
      iconButton('trai', 'Đưa lên trước', () => { change('Đổi thứ tự hình', (it) => move(it.images, index, -1)); app.drawItem(); }, { disabled: index === 0 }),
      iconButton('phai', 'Đưa ra sau', () => { change('Đổi thứ tự hình', (it) => move(it.images, index, 1)); app.drawItem(); }, { disabled: index === images.length - 1 }),
      iconButton('xoa', 'Bỏ hình này', () => {
        change('Bỏ hình', (it) => { it.images.splice(index, 1); });
        app.drawItem();
        toast('Đã bỏ hình.', { action: 'Hoàn tác', onAction: () => app.undo() });
      })));
}

function linkRow(app, itemId, link) {
  const change = (key, value) => editItem(app, itemId, 'Sửa link', (it) => { const l = it.links.find((x) => x.id === link.id); if (l) l[key] = value; }, { key: `link-${link.id}-${key}` });
  const note = h('small', { class: 'o-goi-y' });
  const describe = (raw) => {
    const info = describeLink(raw);
    note.textContent = !raw.trim() ? '' : !info.url ? 'Link chưa đúng nên sẽ không hiện ở trang xem.'
      : info.drive ? 'Tệp trên Drive, xem ngay trên trang. Nhớ mở quyền “Bất kỳ ai có đường liên kết”.'
        : info.kind === 'video' || info.kind === 'media' ? 'Video, phát ngay trên trang.' : `Mở ở trang mới: ${hostOf(info.url)}`;
    note.classList.toggle('nhac', Boolean(raw.trim()) && !info.url);
  };
  describe(link.url);
  return h('div', { class: 'link-hang' },
    h('div', { class: 'link-o' },
      h('input', { class: 'o', type: 'url', inputmode: 'url', value: link.url, placeholder: 'https://', 'aria-label': 'Địa chỉ link', autocomplete: 'off', dataset: { khoa: `url-${link.id}` }, oninput: (e) => { change('url', e.target.value); describe(e.target.value); } }),
      h('input', { class: 'o', type: 'text', value: link.label, placeholder: 'Chữ hiện ra', 'aria-label': 'Chữ hiện ra của link', lang: 'vi', dataset: { khoa: `nhan-${link.id}` }, oninput: (e) => change('label', e.target.value.normalize('NFC')) }),
      note),
    iconButton('xoa', 'Bỏ link này', () => { editItem(app, itemId, 'Bỏ link', (it) => { it.links = it.links.filter((l) => l.id !== link.id); }); app.drawItem(); }));
}

function fileRow(app, itemId, file) {
  const blob = async () => {
    const response = await fetch(fileUrl(file));
    if (!response.ok) throw new Error('Không mở lại được tệp này.');
    return response.blob();
  };
  return h('div', { class: 'tep-hang' }, icon('tep'),
    h('div', { class: 'tep-o' },
      h('input', { class: 'o', type: 'text', value: file.name, 'aria-label': 'Tên tệp hiện ra', lang: 'vi', dataset: { khoa: `tep-${file.id}` },
        oninput: (e) => editItem(app, itemId, 'Đổi tên tệp', (it) => { const f = it.files.find((x) => x.id === file.id); if (f) f.name = e.target.value.normalize('NFC') || 'Tệp'; }, { key: `tep-${file.id}` }) }),
      h('div', { class: 'tep-nut' }, h('small', {}, formatSize(file.size)),
        h('a', { href: fileUrl(file), target: '_blank', rel: 'noopener' }, 'Mở'),
        canReadText(`x.${file.type}`) && h('button', { type: 'button', onclick: () => readInto(app, itemId, file.name.endsWith(`.${file.type}`) ? file.name : `${file.name}.${file.type}`, blob) }, 'Lấy chữ'),
        file.type === 'pdf' && h('button', { type: 'button', onclick: () => pagesInto(app, itemId, file.name, blob, 1, PDF_PAGES) }, 'Lấy trang thành hình'))),
    iconButton('xoa', 'Bỏ tệp này', () => {
      editItem(app, itemId, 'Bỏ tệp', (it) => { it.files = it.files.filter((f) => f.id !== file.id); });
      app.drawItem();
      toast('Đã bỏ tệp.', { action: 'Hoàn tác', onAction: () => app.undo() });
    }));
}

/** Ba phần Context, Action, Result đã đủ chưa, cập nhật ngay khi gõ. */
function carNote() {
  const box = h('p', { class: 'car', 'aria-live': 'polite' });
  box.update = (item) => {
    const { missing, measured } = carStatus(item);
    const mark = (name, ok) => h('span', { class: ok ? 'du' : '' }, icon(ok ? 'dung' : 'dong'), name);
    box.replaceChildren('CAR:', ...['Bối cảnh', 'Hành động', 'Kết quả'].map((name) => mark(name, !missing.includes(name))), mark('Có số liệu', measured));
  };
  return box;
}

export function openItem(app, itemId) {
  let previewing = false;
  let sectionId = findItem(app.draft.data, itemId)?.section.id;
  if (!sectionId) return;
  const change = (label, fn, options) => editItem(app, itemId, label, fn, options);

  const undo = iconButton('hoanTac', 'Hoàn tác', () => app.undo());
  const redo = iconButton('lamLai', 'Làm lại', () => app.redo());
  const body = h('div', { class: 'soan' });

  const draw = () => {
    const found = findItem(app.draft.data, itemId);
    if (!found) { closeLayer(layer); return; }
    const { item, section } = found;
    sectionId = section.id;
    const guide = guideOf(section.id);
    const jobs = app.uploads.of(itemId);
    const car = section.id === 'du-an' && carNote();
    car?.update?.(item);
    const refreshCar = () => car?.update?.(findItem(app.draft.data, itemId).item);

    const area = richArea({
      value: item.body, key: 'toan-van',
      placeholder: 'Người xem bấm con mắt để đọc phần này.',
      onInput: (v) => { change('Sửa toàn văn', (it) => { it.body = v; }, { key: `body-${itemId}` }); refreshCar(); },
      onLink: async (label) => (await askLinks({ title: 'Gắn link vào chữ', label, single: true }))?.[0],
      tools: guide.frame && h('button', { type: 'button', class: 'cc', onclick: () => area.insert(guide.frame[1]) }, guide.frame[0]),
    });
    pasteRich(area.control);

    redraw(layer.body, () => body.replaceChildren(...[
      block('Hình', button('Thêm hình', async () => addFiles(app, { itemId }, await pickFiles({ accept: 'image/*', multiple: true })), { name: 'hinh', className: 'nut-vien nut-nho' }),
        (item.images.length > 0) ? h('div', { class: 'hinh-luoi' }, item.images.map((image, i) => pictureTile(app, itemId, image, i, item.images)))
          : !jobs.some((j) => j.kind === 'hinh') && h('p', { class: 'trong' }, 'Hình đầu tiên là hình bìa, hiện trên thẻ.'),
        jobs.filter((j) => j.kind === 'hinh').map((job) => jobRow(app, job))),
      h('div', { class: 'khoi khoi-o' },
        field({ label: 'Tiêu đề', value: item.title, key: 'tieu-de', placeholder: guide.name, onInput: (v) => change('Sửa tiêu đề', (it) => { it.title = v; }, { key: `title-${itemId}` }) }),
        field({ label: guide.when[0], value: item.when, key: 'luc', placeholder: guide.when[1], onInput: (v) => change(`Sửa ${guide.when[0].toLowerCase()}`, (it) => { it.when = v; }, { key: `when-${itemId}` }) }),
        field({ label: 'Chú thích', value: item.caption, key: 'chu-thich', rows: 2, max: 180, placeholder: guide.caption, onInput: (v) => { change('Sửa chú thích', (it) => { it.caption = v; }, { key: `caption-${itemId}` }); refreshCar(); } })),
      block('Toàn văn', [
        button('Lấy chữ từ tệp', async () => {
          const [file] = await pickFiles({ accept: '.docx,.pdf,.txt,.md' });
          if (file) readInto(app, itemId, file.name, async () => file);
        }, { name: 'tep', className: 'nut-vien nut-nho' }),
        item.body.trim() && button(previewing ? 'Soạn tiếp' : 'Xem trước', () => { previewing = !previewing; draw(); }, { className: 'nut-vien nut-nho' }),
      ],
      previewing && item.body.trim() ? h('div', { class: 'van-ban xem-truoc' }, renderText(item.body)) : area,
      jobs.filter((j) => j.kind === 'chu').map((job) => jobRow(app, job)),
      car,
      hasUnfinished(item) && h('p', { class: 'o-goi-y' }, 'Dòng có [Điền …] là lời nhắc cho bạn, không hiện ở trang xem.')),
      block('Link', button('Thêm link', async () => { addLinks(app, { itemId }, await askLinks() || []); draw(); }, { name: 'link', className: 'nut-vien nut-nho' }),
        item.links.map((link) => linkRow(app, itemId, link)),
        !item.links.length && h('p', { class: 'trong' }, 'Link YouTube, Vimeo, Google Drive xem được ngay trên trang.')),
      block('Tệp tải về', button('Thêm tệp', async () => addFiles(app, { itemId }, await pickFiles({ multiple: true })), { name: 'tep', className: 'nut-vien nut-nho' }),
        item.files.map((file) => fileRow(app, itemId, file)),
        jobs.filter((j) => j.kind === 'tep').map((job) => jobRow(app, job)),
        !item.files.length && !jobs.some((j) => j.kind === 'tep') && h('p', { class: 'trong' }, 'PDF, Word, Excel, tối đa 50 MB mỗi tệp.')),
      h('div', { class: 'khoi khoi-cuoi' },
        toggle({ label: 'Hiện trên trang xem', checked: item.on, onChange: (on) => change(on ? 'Hiện nội dung' : 'Ẩn nội dung', (it) => { it.on = on; }) }),
        h('label', { class: 'chuyen-muc' }, h('span', {}, 'Nằm trong mục'),
          h('select', { class: 'o', value: section.id, onchange: (e) => {
            const to = e.target.value;
            app.draft.change('Chuyển sang mục khác', (data) => {
              const from = findItem(data, itemId);
              from.section.items.splice(from.index, 1);
              findSection(data, to).items.push(from.item);
            });
            draw();
          } }, app.draft.data.sections.map((s) => h('option', { value: s.id }, s.title || 'Mục chưa đặt tên')))),
        button('Xóa nội dung này', () => {
          app.draft.change(`Xóa “${item.title || 'nội dung'}”`, (data) => { const f = findItem(data, itemId); f.section.items.splice(f.index, 1); });
          closeLayer(layer).then(() => toast('Đã xóa.', { action: 'Hoàn tác', onAction: () => app.undo() }));
        }, { name: 'xoa', className: 'nut-phu nut-xoa' })),
    ].filter(Boolean)));
    undo.disabled = !app.draft.undoSteps.length;
    redo.disabled = !app.draft.redoSteps.length;
  };

  // Đang gõ dở một chữ (bàn phím điện thoại) thì đợi gõ xong mới vẽ lại.
  let composing = false;
  let waiting = false;
  body.addEventListener('compositionstart', () => { composing = true; });
  body.addEventListener('compositionend', () => { composing = false; if (waiting) { waiting = false; setTimeout(draw); } });

  const stops = [];
  const layer = sheet({
    title: `Sửa ${guideOf(sectionId).add}`, className: 'soan-tam', body,
    footer: button('Xong', () => closeLayer(layer)),
    onClose: () => {
      stops.forEach((stop) => stop());
      app.openItemId = null;
      app.drawItem = () => {};
      const left = findItem(app.draft.data, itemId);
      if (left && !itemHasContent(left.item) && !left.item.when.trim() && !app.uploads.of(itemId).length) {
        app.draft.change('Bỏ nội dung trống', (data) => { const f = findItem(data, itemId); f.section.items.splice(f.index, 1); });
      }
      app.drawPane();
    },
  });
  layer.dialog.querySelector('.tam-dau .nut-tron').before(undo, redo);
  app.openItemId = itemId;
  app.drawItem = draw;
  stops.push(app.draft.subscribe((event) => {
    undo.disabled = !app.draft.undoSteps.length;
    redo.disabled = !app.draft.redoSteps.length;
    if (event.type === 'thay') draw();
  }));
  stops.push(app.uploads.subscribe((target) => {
    if (target !== itemId) return;
    if (composing) waiting = true;
    else draw();
  }));
  draw();
}
