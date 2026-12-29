// Cấu trúc nội dung portfolio và các phép biến đổi trên nó.
import { uid, safeUrl } from './chung.js';
import { htmlToText, plainText } from './van-ban.js';

export const LAYOUTS = {
  the: 'Thẻ có hình',
  moc: 'Dòng thời gian',
  ds: 'Danh sách gọn',
};

/** Các mục theo Bảng 6.1 của Sổ tay thực tập. Mục chưa có nội dung sẽ không hiện ở trang xem. */
const DEFAULT_SECTIONS = [
  ['gioi-thieu', 'Giới thiệu', 'ds', 'Định hướng nghề, thế mạnh, mục tiêu. Cụ thể, 3 đến 4 câu.'],
  ['du-an', 'Dự án tiêu biểu', 'the', 'Nên có 3 đến 6 dự án. Mỗi dự án nêu bối cảnh, việc đã làm và kết quả đo được.'],
  ['kinh-nghiem', 'Kinh nghiệm thực tập', 'moc', 'Doanh nghiệp, vị trí, công việc, kết quả có số liệu.'],
  ['tien-trinh', 'Tiến trình thực tập', 'moc', 'Mốc theo tuần, cho thấy sự tiến bộ.'],
  ['ky-nang', 'Kỹ năng chuyên môn', 'ds', 'Công nghệ in, phần mềm, tiêu chuẩn. Gắn mức độ thành thạo và minh chứng.'],
  ['chung-chi', 'Chứng chỉ và khóa học', 'the', 'Kèm ảnh hoặc tệp chứng chỉ.'],
  ['nang-luc', 'Năng lực và KPI', 'ds', 'Đối chiếu khung KPI ở Phần 5 của Sổ tay: chỉ báo đạt được và mức đo.'],
  ['loi-chung', 'Lời chứng thực', 'ds', 'Nhận xét của người hướng dẫn, đã được phép trích dẫn.'],
  ['tai-lieu', 'Tài liệu tải về', 'ds', 'CV, bảng điểm, thư giới thiệu.'],
];

export const HINTS = Object.fromEntries(DEFAULT_SECTIONS.map(([id, , , hint]) => [id, hint]));

export const DEFAULT_THEME = { bg: '#eaff00', btn: '#000000', btnText: '#ffffff', text: '#000000' };

export const THEMES = [
  { name: 'Vàng, đen', ...DEFAULT_THEME },
  { name: 'Trắng, đen', bg: '#ffffff', btn: '#111111', btnText: '#ffffff', text: '#111111' },
  { name: 'Xanh lá đậm', bg: '#0b2b26', btn: '#4ee0e6', btnText: '#000000', text: '#ffffff' },
  { name: 'Cyan', bg: '#00aeef', btn: '#000000', btnText: '#ffffff', text: '#000000' },
  { name: 'Magenta', bg: '#ec008c', btn: '#000000', btnText: '#ffffff', text: '#000000' },
  { name: 'Giấy kraft', bg: '#c9a26d', btn: '#1c1208', btnText: '#ffffff', text: '#1c1208' },
];

export const newFact = (label = '', value = '', on = true) => ({ id: uid(), label, value, on });
export const newLink = (label = '', url = '') => ({ id: uid(), label, url });
export const newItem = (fields = {}) => ({
  id: uid(), on: true, title: '', when: '', caption: '', body: '', images: [], links: [], files: [], ...fields,
});
export const newSection = (title, layout = 'the', id = uid()) => ({ id, title, layout, on: true, items: [] });

export function emptyPortfolio() {
  return {
    v: 1,
    profile: {
      name: '', headline: '', intro: '', avatar: null,
      facts: [
        newFact('Trường'), newFact('Ngành', 'Công nghệ Kỹ thuật In'), newFact('Khóa'),
        newFact('Mã số sinh viên', '', false),
      ],
      phone: '', email: '', place: '', links: [], cv: null,
    },
    theme: { ...DEFAULT_THEME },
    sections: DEFAULT_SECTIONS.map(([id, title, layout]) => newSection(title, layout, id)),
  };
}

const str = (v) => (typeof v === 'string' ? v.normalize('NFC') : typeof v === 'number' ? String(v) : '');
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const hex = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : fallback);
const num = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
/** Chỉ nhận đường dẫn tương đối trong kho, để dữ liệu lạ không trỏ ra chỗ khác. */
const path = (v) => (/^[\w-]+(\/[\w.-]+)*(\.[\w]+)?$/.test(v || '') && !String(v).includes('..') ? v : '');

const cleanImage = (img) => {
  const image = { id: str(img.id) || uid(), path: path(img.path), thumb: path(img.thumb), w: num(img.w), h: num(img.h), note: str(img.note) };
  if (!image.path) {
    image.url = safeUrl(img.url);
    if (!image.url.startsWith('http')) return null;
  }
  return image;
};
const cleanFile = (f) => (path(f?.path)
  ? { id: str(f.id) || uid(), path: f.path, name: str(f.name) || 'Tệp', size: num(f.size), type: str(f.type) } : null);
const cleanLink = (l) => ({ id: str(l.id) || uid(), label: str(l.label), url: str(l.url) });

/** Đưa dữ liệu bất kỳ (bản lưu cũ, tệp nạp vào) về đúng cấu trúc hiện tại. */
export function normalize(raw) {
  if (raw?.personal || (raw?.sections && !Array.isArray(raw.sections))) return fromLegacy(raw);
  const base = emptyPortfolio();
  if (!raw || typeof raw !== 'object') return base;
  const p = raw.profile || {};
  const seen = new Set();
  const uniqueId = (id) => {
    const value = /^[\w-]{1,40}$/.test(id || '') && !seen.has(id) ? id : uid();
    seen.add(value);
    return value;
  };
  return {
    v: 1,
    profile: {
      name: str(p.name), headline: str(p.headline), intro: str(p.intro),
      avatar: p.avatar ? cleanImage(p.avatar) : null,
      facts: list(p.facts).map((f) => ({ id: str(f.id) || uid(), label: str(f.label), value: str(f.value), on: f.on !== false })),
      phone: str(p.phone), email: str(p.email), place: str(p.place),
      links: list(p.links).map(cleanLink),
      cv: cleanFile(p.cv),
    },
    theme: {
      bg: hex(raw.theme?.bg, DEFAULT_THEME.bg), btn: hex(raw.theme?.btn, DEFAULT_THEME.btn),
      btnText: hex(raw.theme?.btnText, DEFAULT_THEME.btnText), text: hex(raw.theme?.text, DEFAULT_THEME.text),
    },
    sections: Array.isArray(raw.sections) ? list(raw.sections).map((s) => ({
      id: uniqueId(s.id), title: str(s.title), layout: LAYOUTS[s.layout] ? s.layout : 'the', on: s.on !== false,
      items: list(s.items).map((it) => ({
        id: uniqueId(it.id), on: it.on !== false,
        title: str(it.title), when: str(it.when), caption: str(it.caption), body: str(it.body),
        images: list(it.images).map(cleanImage).filter(Boolean),
        links: list(it.links).map(cleanLink),
        files: list(it.files).map(cleanFile).filter(Boolean),
      })),
    })) : base.sections,
  };
}

/** Đổi dữ liệu của trang cũ (Firebase: personal, theme, sections) sang cấu trúc mới. */
function fromLegacy(old) {
  const next = emptyPortfolio();
  const p = old.personal || {};
  Object.assign(next.profile, { name: str(p.name), phone: str(p.phone), email: str(p.email) });
  next.profile.facts = [
    newFact('Trường', str(p.school)), newFact('Ngành', str(p.major) || 'Công nghệ Kỹ thuật In'),
    newFact('Khóa', str(p.course)), newFact('Mã số sinh viên', str(p.studentId), false),
  ];
  const t = old.theme || {};
  next.theme = {
    bg: hex(t.bgColor, DEFAULT_THEME.bg), btn: hex(t.btnColor, DEFAULT_THEME.btn),
    btnText: hex(t.btnTextColor, DEFAULT_THEME.btnText), text: hex(t.textColor, DEFAULT_THEME.text),
  };
  for (const [key, value] of Object.entries(old.sections || {})) {
    const links = [...list(value.links), ...list(value.videos)].filter((l) => safeUrl(l.url)).map((l) => newLink(str(l.label), str(l.url)));
    const body = htmlToText(str(value.content));
    if (!body && !links.length) continue;
    if (key === 'mang-xa-hoi') { next.profile.links.push(...links); if (!body) continue; }
    const title = str(value.title).replace(/^\s*\d+[.)]\s*/, '');
    let section = next.sections.find((s) => s.id === key);
    if (!section) next.sections.push(section = newSection(title || key, 'ds', /^[\w-]+$/.test(key) ? key : uid()));
    const firstLine = plainText(body.split('\n').find((l) => l.trim()) || '').slice(0, 80);
    section.items.push(newItem({ title: firstLine || title, body, links: key === 'mang-xa-hoi' ? [] : links }));
  }
  return next;
}

const itemHasContent = (it) => it.title.trim() || it.caption.trim() || it.body.trim() || it.images.length || it.files.length
  || it.links.some((l) => safeUrl(l.url));

/** Bản đưa ra công khai: bỏ hẳn những gì đang ẩn hoặc còn trống, để không lộ trong dữ liệu trang. */
export function publicCopy(data) {
  const copy = structuredClone(data);
  copy.profile.facts = copy.profile.facts.filter((f) => f.on && f.value.trim());
  copy.profile.links = copy.profile.links.filter((l) => safeUrl(l.url));
  copy.sections = copy.sections.filter((s) => s.on).map((s) => ({
    ...s,
    items: s.items.filter((it) => it.on && itemHasContent(it))
      .map((it) => ({ ...it, links: it.links.filter((l) => safeUrl(l.url)) })),
  })).filter((s) => s.items.length);
  return copy;
}

/** Mục nào có thêm nội dung sau con mắt. */
export const hasMore = (it) => Boolean(it.body.trim() || it.images.length > 1 || it.links.length || it.files.length);

/** Mọi đường dẫn tệp trong kho mà dữ liệu đang dùng. */
export function usedPaths(data, into = new Set()) {
  const add = (ref) => { if (ref?.path) into.add(ref.path); if (ref?.thumb) into.add(ref.thumb); };
  add(data?.profile?.avatar);
  add(data?.profile?.cv);
  data?.sections?.forEach((s) => s.items.forEach((it) => { it.images.forEach(add); it.files.forEach(add); }));
  return into;
}

/** Danh mục kiểm tra trước khi đăng, theo mục 6.6 của Sổ tay. */
export function checklist(data) {
  const { profile } = data;
  const pub = publicCopy(data);
  const section = (id) => pub.sections.find((s) => s.id === id);
  const projects = section('du-an')?.items || [];
  const measured = projects.filter((it) => /\d/.test(it.caption + it.body)).length;
  const mssv = profile.facts.some((f) => f.on && f.value.trim() && /mssv|mã số/i.test(f.label));
  return [
    { ok: Boolean(profile.avatar), text: 'Ảnh chân dung' },
    { ok: Boolean(profile.name.trim() && profile.headline.trim()), text: 'Họ tên và tiêu đề nghề rõ ràng' },
    { ok: Boolean(profile.intro.trim() || section('gioi-thieu')), text: 'Giới thiệu ngắn' },
    { ok: projects.length >= 3 && measured >= 3, text: `Tối thiểu 3 dự án có số liệu (đang có ${measured})` },
    { ok: Boolean(section('ky-nang')), text: 'Kỹ năng gắn với phần mềm, tiêu chuẩn ngành in' },
    { ok: Boolean(section('tien-trinh')), text: 'Tiến trình thực tập theo tuần' },
    { ok: Boolean(profile.email.trim() || profile.phone.trim()), text: 'Thông tin liên hệ' },
    { ok: Boolean(profile.cv), text: 'Tệp CV để tải về' },
    { ok: !mssv, text: 'Mã số sinh viên đang ẩn (nhà tuyển dụng không cần)' },
  ];
}

export function contrast(a, b) {
  const luminance = (color) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
