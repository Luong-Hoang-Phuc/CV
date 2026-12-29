// Phần đầu của portfolio (ảnh, giới thiệu, liên hệ) và màu nền.
import { h, icon, safeUrl, formatSize } from './chung.js';
import { field, iconButton, button, pickFiles } from './bieu-mau.js';
import { PROFILE_PARTS, THEMES, newFact, newLink, contrast, palette, countSentences } from './du-lieu.js';
import { jobRow, pasteRich } from './soan-muc.js';
import { IMAGE_TYPES, storeImage, storeFile } from './nap.js';
import { fileUrl } from './kho.js';
import { iconSlot } from './chon-bieu-tuong.js';

const edit = (app, label, fn, key) => app.draft.change(label, (data) => fn(data.profile), { key });
/** Sửa rồi vẽ lại màn hình đang mở. */
const editNow = (app, label, fn) => { edit(app, label, fn); app.drawPane(); };

const head = (id) => {
  const part = PROFILE_PARTS.find((p) => p.id === id);
  return h('header', { class: 'o-dau' }, h('h2', {}, part.title), h('p', { class: 'goi-y' }, part.hint));
};

const profileField = (app, key, options) => field({
  value: app.draft.data.profile[key], key,
  onInput: (v) => edit(app, `Sửa ${options.label.toLowerCase()}`, (p) => { p[key] = v; }, key), ...options,
});

export function setAvatar(app, file) {
  app.uploads.add({
    target: 'anh', kind: 'hinh', name: file.name, preview: URL.createObjectURL(file),
    run: (onProgress) => storeImage(app.store, file, onProgress),
    done: (image) => edit(app, 'Đổi ảnh chân dung', (p) => { p.avatar = image; }),
  });
}

function portraitPane(app) {
  const { profile } = app.draft.data;
  const pick = async () => { const [file] = await pickFiles({ accept: IMAGE_TYPES }); if (file) setAvatar(app, file); };
  return [
    head('anh'),
    h('div', { class: 'anh-khung' },
      h('button', { class: 'anh-o', type: 'button', 'aria-label': 'Chọn ảnh chân dung', onclick: pick },
        profile.avatar ? h('img', { src: fileUrl(profile.avatar, { thumb: true }), alt: 'Ảnh chân dung' }) : [icon('hinh'), 'Chọn ảnh']),
      h('div', { class: 'anh-chu' },
        h('p', {}, 'Ảnh dọc, thấy rõ mặt, nền gọn. Ảnh nằm ở mặt trước của hộp trên trang xem.'),
        h('div', { class: 'hang-nut' }, button(profile.avatar ? 'Đổi ảnh' : 'Chọn ảnh', pick, { className: 'nut-vien nut-nho' }),
          profile.avatar && button('Bỏ ảnh', () => editNow(app, 'Bỏ ảnh chân dung', (p) => { p.avatar = null; }), { className: 'nut-vien nut-nho' })),
        app.uploads.of('anh').map((job) => jobRow(app, job)))),
    profileField(app, 'name', { label: 'Họ tên', autocomplete: 'name' }),
    profileField(app, 'headline', { label: 'Tiêu đề nghề', placeholder: 'Ví dụ: Kỹ thuật viên Trước in, quản lý màu', max: 70 }),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'Thông tin thêm'),
        button('Thêm dòng', () => editNow(app, 'Thêm dòng thông tin', (p) => p.facts.push(newFact())), { name: 'cong', className: 'nut-vien nut-nho' })),
      profile.facts.map((fact) => factRow(app, fact)),
      h('p', { class: 'o-goi-y' }, 'Mã số sinh viên nên để ẩn, nhà tuyển dụng không cần.')),
  ];
}

function factRow(app, fact) {
  const change = (name) => (event) => edit(app, 'Sửa thông tin', (p) => { const f = p.facts.find((x) => x.id === fact.id); if (f) f[name] = event.target.value.normalize('NFC'); }, `${fact.id}-${name}`);
  return h('div', { class: `tt-hang ${fact.on ? '' : 'hang-an'}` },
    h('input', { class: 'o tt-nhan', value: fact.label, placeholder: 'Tên dòng', 'aria-label': 'Tên dòng', lang: 'vi', dataset: { khoa: `${fact.id}-l` }, oninput: change('label') }),
    h('input', { class: 'o', value: fact.value, placeholder: 'Nội dung', 'aria-label': fact.label || 'Nội dung', lang: 'vi', dataset: { khoa: `${fact.id}-v` }, oninput: change('value') }),
    iconButton(fact.on ? 'mat' : 'matTat', fact.on ? 'Đang hiện, bấm để ẩn' : 'Đang ẩn, bấm để hiện', () => editNow(app, fact.on ? 'Ẩn dòng' : 'Hiện dòng', (p) => { const f = p.facts.find((x) => x.id === fact.id); f.on = !f.on; }), { pressed: fact.on }),
    iconButton('xoa', 'Xóa dòng này', () => editNow(app, 'Xóa dòng thông tin', (p) => { p.facts = p.facts.filter((f) => f.id !== fact.id); })));
}

function introPane(app) {
  const count = h('p', { class: 'o-goi-y', 'aria-live': 'polite' });
  const update = (text) => { const n = countSentences(text); count.textContent = n ? `Đang có ${n} câu.` : ''; };
  update(app.draft.data.profile.intro);
  const area = field({
    label: 'Giới thiệu', value: app.draft.data.profile.intro, key: 'intro', rows: 7,
    placeholder: 'Định hướng nghề là gì, làm tốt việc gì (nêu máy, phần mềm, con số), mục tiêu gần nhất.',
    onInput: (v) => { edit(app, 'Sửa giới thiệu', (p) => { p.intro = v; }, 'intro'); update(v); },
  });
  pasteRich(area.control);
  return [head('gioi-thieu'), area, count];
}

function contactPane(app) {
  const { profile } = app.draft.data;
  const jobs = app.uploads.of('cv');
  const pick = async () => {
    const [file] = await pickFiles({ accept: '.pdf,.doc,.docx' });
    if (!file) return;
    app.uploads.add({
      target: 'cv', kind: 'tep', name: file.name, run: (onProgress) => storeFile(app.store, file, onProgress),
      done: (ref) => edit(app, 'Đổi tệp CV', (p) => { p.cv = ref; }),
    });
  };
  return [
    head('lien-he'),
    profileField(app, 'email', { label: 'Email', type: 'email', inputmode: 'email', placeholder: 'Nên dùng email có họ tên' }),
    profileField(app, 'phone', { label: 'Số điện thoại', type: 'tel', inputmode: 'tel' }),
    profileField(app, 'place', { label: 'Khu vực làm việc', placeholder: 'Ví dụ: TP. Hồ Chí Minh' }),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'Tệp CV'), button(profile.cv ? 'Đổi tệp' : 'Chọn tệp', pick, { name: 'tep', className: 'nut-vien nut-nho' })),
      profile.cv ? h('div', { class: 'tep-hang' }, icon('tep'),
        h('div', { class: 'tep-o' }, h('b', {}, profile.cv.name), h('div', { class: 'tep-nut' }, h('small', {}, formatSize(profile.cv.size)), h('a', { href: fileUrl(profile.cv), target: '_blank', rel: 'noopener' }, 'Mở'))),
        iconButton('xoa', 'Bỏ tệp CV', () => editNow(app, 'Bỏ tệp CV', (p) => { p.cv = null; })))
        : !jobs.length && h('p', { class: 'trong' }, 'Nên dùng PDF. Trang xem sẽ có nút Tải CV.'),
      jobs.map((job) => jobRow(app, job))),
    h('section', { class: 'khoi' },
      h('div', { class: 'khoi-dau' }, h('h3', {}, 'LinkedIn, Zalo, mạng xã hội'),
        button('Thêm link', () => editNow(app, 'Thêm link liên hệ', (p) => p.links.push(newLink())), { name: 'link', className: 'nut-vien nut-nho' })),
      profile.links.map((link) => contactRow(app, link))),
  ];
}

function contactRow(app, link) {
  const change = (name, value) => edit(app, 'Sửa link liên hệ', (p) => { const l = p.links.find((x) => x.id === link.id); if (l) l[name] = value; }, `${link.id}-${name}`);
  const note = h('small', { class: 'o-goi-y' });
  const check = (raw) => { note.textContent = raw.trim() && !safeUrl(raw) ? 'Link chưa đúng nên sẽ không hiện ở trang xem.' : ''; };
  check(link.url);
  return h('div', { class: 'link-hang' },
    iconSlot(app, { ref: link.icon, fallback: 'ngoai', name: `link ${link.label}`, className: 'bt-nho', set: (value, label) => { change('icon', value); app.drawPane(); } }),
    h('div', { class: 'link-o' },
      h('input', { class: 'o', value: link.label, placeholder: 'Tên nút, ví dụ: LinkedIn', 'aria-label': 'Tên nút', lang: 'vi', dataset: { khoa: `${link.id}-l` }, oninput: (e) => change('label', e.target.value.normalize('NFC')) }),
      h('input', { class: 'o', type: 'url', inputmode: 'url', value: link.url, placeholder: 'https://', 'aria-label': 'Địa chỉ link', dataset: { khoa: `${link.id}-u` }, oninput: (e) => { change('url', e.target.value); check(e.target.value); } }), note),
    iconButton('xoa', 'Bỏ link này', () => editNow(app, 'Bỏ link liên hệ', (p) => { p.links = p.links.filter((l) => l.id !== link.id); })));
}

// --- Màu nền ----------------------------------------------------------------------------

function themePane(app) {
  const { theme } = app.draft.data;
  const colors = palette(theme);
  const change = (values, label) => app.draft.change(label, (data) => Object.assign(data.theme, values), { key: 'mau' });
  // Kéo trong bảng màu thì khung xem đổi theo ngay; chọn xong mới vẽ lại màn hình này để bảng màu không bị đóng.
  const picker = (name, label, value) => h('label', { class: 'mau-o' },
    h('input', { type: 'color', value, oninput: (e) => change({ [name]: e.target.value }, `Đổi ${label.toLowerCase()}`), onchange: () => app.drawPane() }), h('span', {}, label));
  return [
    h('header', { class: 'o-dau' }, h('h2', {}, 'Màu nền'),
      h('p', { class: 'goi-y' }, 'Nên chọn màu nhạt hoặc xám trung tính. Nền rực làm mắt nhìn sai màu của hình in, nên buồng xem màu trong xưởng cũng sơn xám.')),
    h('div', { class: 'bo-mau' }, THEMES.map(([name, bg]) => h('button', {
      type: 'button', 'aria-pressed': String(theme.bg === bg), onclick: () => { change({ bg }, `Chọn nền ${name}`); app.drawPane(); },
    }, h('span', { style: { background: bg, color: palette({ bg }).text } }, 'Aa'), name))),
    h('div', { class: 'mau-luoi' }, picker('bg', 'Màu nền tự chọn', theme.bg), picker('btn', 'Màu nút', colors.btn)),
    theme.btn && h('p', { class: 'loi-nhan' }, contrast(theme.btn, theme.bg) < 1.4 ? 'Màu nút gần trùng màu nền nên nút được thêm viền cho dễ thấy.' : 'Nút đang dùng màu tự chọn.',
      button('Để nút tự theo nền', () => { change({ btn: '' }, 'Màu nút theo nền'); app.drawPane(); }, { className: 'nut-vien nut-nho' })),
    h('p', { class: 'o-goi-y' }, 'Chữ tự đổi đen hoặc trắng để luôn đọc rõ trên nền.'),
  ];
}

export const PANES = { anh: portraitPane, 'gioi-thieu': introPane, 'lien-he': contactPane, mau: themePane };
