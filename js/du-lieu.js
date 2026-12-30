// Cấu trúc nội dung portfolio và các phép biến đổi trên nó.
import { uid, safeUrl, iconPaths } from './chung.js';
import { htmlToText, plainText } from './van-ban.js';

export const LAYOUTS = {
  the: 'Thẻ có hình',
  moc: 'Dòng thời gian',
  ds: 'Danh sách gọn',
};

// Cấu trúc theo Bảng 6.1 của Sổ tay thực tập, giữ đúng thứ tự.
// Dòng 1 đến 3 nằm ở phần đầu trang xem, từ dòng 4 mỗi dòng là một mục.
// Mục chưa có nội dung sẽ không hiện ở trang xem.
export const PROFILE_PARTS = [
  { id: 'anh', icon: 'nguoi', title: 'Ảnh & tiêu đề nghề', hint: 'Ảnh chân dung chuyên nghiệp, họ tên, một tiêu đề nghề rõ ràng.' },
  { id: 'gioi-thieu', icon: 'doan', title: 'Giới thiệu ngắn', hint: '3–4 câu: định hướng nghề, thế mạnh, mục tiêu. Cụ thể, tránh chung chung.' },
  { id: 'lien-he', icon: 'thu', title: 'Thông tin liên hệ', hint: 'Email chuyên nghiệp, số điện thoại, LinkedIn, khu vực làm việc, nút tải CV (PDF).' },
];

const SECTIONS = {
  'ky-nang': {
    icon: 'kyNang', title: 'Kỹ năng chuyên môn', layout: 'ds', add: 'kỹ năng',
    hint: 'Công nghệ in, phần mềm, tiêu chuẩn. Gắn mức độ thành thạo.',
    when: ['Mức độ thành thạo', ''],
    name: 'Ví dụ: Quản lý màu',
    caption: 'Ví dụ: Đo ΔE00 bằng X-Rite, Acrobat Output Preview, ISO 12647',
  },
  'chung-chi': {
    icon: 'huyChuong', title: 'Chứng chỉ & khóa học', layout: 'the', add: 'chứng chỉ',
    hint: 'G7, PSO, an toàn lao động, phần mềm, ngoại ngữ. Kèm ảnh hoặc tệp minh chứng.',
    when: ['Thời gian cấp', 'Ví dụ: Tháng 10/2026'],
    name: 'Ví dụ: An toàn lao động',
    caption: 'Nơi cấp, nội dung chính',
  },
  'kinh-nghiem': {
    icon: 'nhaMay', title: 'Kinh nghiệm thực tập', layout: 'moc', add: 'kỳ thực tập',
    hint: 'Doanh nghiệp, vị trí, công việc, kết quả có số liệu. Có thể thêm các kỳ thực tập trong trường.',
    when: ['Thời gian', 'Ví dụ: 17/8 – 5/11/2026'],
    name: 'Vị trí, doanh nghiệp',
    caption: 'Công việc chính và kết quả có số liệu',
    frame: ['Chèn khung công việc, kết quả', '## Công việc\n- [Điền: việc đã làm, thiết bị, phần mềm]\n\n## Kết quả\n- [Điền: con số đo được]'],
  },
  'du-an': {
    icon: 'hop', title: 'Dự án/sản phẩm tiêu biểu', layout: 'the', add: 'dự án',
    hint: '3–6 thẻ dự án: bối cảnh, vai trò, việc đã làm, kết quả đo được, minh chứng đã ẩn thông tin khách hàng. Có thể đưa cả đồ án trong trường.',
    when: ['Thời gian', 'Ví dụ: Tuần 7 (28/9 – 1/10/2026)'],
    name: 'Ví dụ: Ổn định màu cho đơn hàng hộp giấy',
    caption: 'Một, hai câu: vấn đề gì, kết quả đo được bao nhiêu',
    frame: ['Chèn khung CAR', [
      '## Bối cảnh', '[Điền: đơn hàng hoặc nhiệm vụ, công nghệ và vật liệu, yêu cầu chất lượng]', '',
      '## Hành động', '- [Điền: vai trò và việc đã làm]', '- [Điền: thiết bị, phần mềm, tiêu chuẩn đã dùng]', '',
      '## Kết quả', '- [Điền: con số đo được so với tiêu chí]', '- [Điền: minh chứng đã ẩn thông tin khách hàng]',
    ].join('\n')],
  },
  'tien-trinh': {
    icon: 'lich', title: 'Tiến trình thực tập', layout: 'moc', add: 'mốc',
    hint: 'Nhật ký, mốc theo tuần, cho thấy sự tiến bộ. Có thể cập nhật ngay trong kỳ thực tập.',
    when: ['Tuần', 'Ví dụ: Tuần 1 (17 – 20/8)'],
    name: 'Việc chính trong tuần',
    caption: 'Đã làm gì, học được gì',
  },
  'nang-luc': {
    icon: 'bieuDo', title: 'Năng lực & KPI', layout: 'ds', add: 'chỉ báo',
    hint: 'Đối chiếu khung KPI ở Phần 5 và Phụ lục E: chỉ báo đạt được và mức đo lường.',
    when: ['Mức đo', 'Ví dụ: 3 sự cố, yêu cầu ≥ 3'],
    name: 'Ví dụ: Vận hành in',
    caption: 'Kết quả đạt được và minh chứng',
  },
  'loi-chung': {
    icon: 'loiNoi', title: 'Lời chứng thực', layout: 'ds', add: 'lời chứng thực',
    hint: 'Nhận xét ngắn của cán bộ hướng dẫn hoặc giảng viên, đã được phép trích dẫn.',
    when: ['Chức vụ', 'Ví dụ: Cán bộ hướng dẫn'],
    name: 'Người nhận xét',
    caption: 'Trích nguyên văn lời nhận xét',
  },
  'tai-lieu': {
    icon: 'thuMuc', title: 'Tài liệu tải về', layout: 'ds', add: 'tài liệu',
    hint: 'CV, bảng điểm, thư giới thiệu nếu có.',
    when: ['Ngày cập nhật', 'Không bắt buộc'],
    name: 'Ví dụ: Bảng điểm',
    caption: 'Tài liệu này là gì',
  },
};

const GENERIC = {
  icon: 'giay', add: 'nội dung', hint: 'Mục thêm theo nhu cầu.', when: ['Thời gian', 'Không bắt buộc'],
  name: 'Tiêu đề hiện dưới hình', caption: 'Một, hai câu tóm tắt',
};

/** Gợi ý khi điền một mục: nhãn ô, ví dụ, khung nội dung. */
export const guideOf = (sectionId) => SECTIONS[sectionId] || GENERIC;

// Năm mức thành thạo, phân biệt bằng việc còn cần người kèm đến đâu.
export const LEVELS = [
  ['Mới làm quen', 'cần người kèm từng bước'],
  ['Cơ bản', 'làm được khi có hướng dẫn'],
  ['Khá', 'tự làm việc hằng ngày'],
  ['Thành thạo', 'tự làm trọn việc, tự xử lý lỗi hay gặp'],
  ['Rất thành thạo', 'xử lý được ca khó, chỉ lại được cho người khác'],
];
/** Mức 1 đến 5; trả về 0 khi chữ không phải tên một mức. */
export const levelOf = (text) => LEVELS.findIndex(([name]) => name.toLowerCase() === text.trim().toLowerCase()) + 1;
export const usesLevels = (section) => section.id === 'ky-nang' || /k[ỹĩ] năng|phần mềm|ngoại ngữ|skill|software/i.test(section.title);

// Nền mặc định là xám trung tính như buồng xem màu, để hình và chữ nổi lên. `btn` bỏ trống: nút lấy màu chữ.
export const DEFAULT_THEME = { bg: '#dfe0dd', btn: '' };

export const THEMES = [
  ['Xám trung tính', DEFAULT_THEME.bg], ['Trắng giấy', '#ffffff'], ['Giấy kraft', '#dbc7a8'],
  ['Cyan nhạt', '#d2e7ef'], ['Magenta nhạt', '#f1dde6'], ['Vàng nhạt', '#f2ecc9'],
  ['Xanh lá nhạt', '#d8e5d9'], ['Than chì', '#2c2f30'], ['Xanh đen', '#16323b'],
];

/** Đủ bộ màu từ màu nền và màu nút: chữ tự chọn đen hoặc trắng sao cho đọc rõ. */
export function palette({ bg, btn }) {
  const ink = (on) => ['#111111', '#ffffff', '#000000'].find((color) => contrast(color, on) >= 4.5);
  const text = ink(bg);
  return { bg, text, btn: btn || text, btnText: ink(btn || text) };
}

/** Pha màu với màu trắng; `amount` là phần trắng, từ 0 đến 1. */
export const tint = (color, amount) => `#${[1, 3, 5].map((i) => {
  const value = parseInt(color.slice(i, i + 2), 16);
  return Math.round(value + (255 - value) * amount).toString(16).padStart(2, '0');
}).join('')}`;

export const newFact = (label = '', value = '', on = true) => ({ id: uid(), label, value, on });
export const newLink = (label = '', url = '') => ({ id: uid(), label, url, icon: null });
export const newItem = (fields = {}) => ({
  id: uid(), on: true, icon: null, title: '', when: '', caption: '', body: '', images: [], links: [], files: [], ...fields,
});
export const newSection = (title, layout = 'the', id = uid()) => ({ id, title, layout, on: true, icon: null, items: [] });

export function emptyPortfolio() {
  return {
    v: 2,
    profile: {
      name: '', headline: '', intro: '', avatar: null,
      facts: [
        newFact('Trường'), newFact('Ngành', 'Công nghệ Kỹ thuật In'), newFact('Khóa'),
        newFact('Mã số sinh viên', '', false),
      ],
      phone: '', email: '', place: '', links: [], cv: null,
    },
    theme: { ...DEFAULT_THEME },
    sections: Object.entries(SECTIONS).map(([id, { title, layout }]) => newSection(title, layout, id)),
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
/** Biểu tượng: có sẵn ({ ten }) hoặc hình tải lên ({ path, thumb, w, h }). Bỏ trống là dùng biểu tượng mặc định. */
const cleanIcon = (icon) => {
  if (iconPaths(icon?.ten)) return { ten: icon.ten };
  return path(icon?.path) ? { path: icon.path, thumb: path(icon.thumb), w: num(icon.w), h: num(icon.h) } : null;
};
const cleanLink = (l) => ({ id: str(l.id) || uid(), label: str(l.label), url: str(l.url), icon: cleanIcon(l.icon) });
/**
 * Bản lưu trước đây có thêm màu chữ (`text`) và mặc định là nền vàng chói: đổi sang nền mặc định mới.
 * Màu nút trùng màu chữ thì để trống, cho nó tự đổi theo nền.
 */
const cleanTheme = (raw) => {
  const theme = { bg: hex(raw?.bg, DEFAULT_THEME.bg), btn: hex(raw?.btn, '') };
  if (raw?.text && theme.bg === '#eaff00') return { ...DEFAULT_THEME };
  const sameAsText = theme.btn && contrast(theme.btn, palette({ bg: theme.bg }).text) < 1.2;
  return sameAsText ? { ...theme, btn: '' } : theme;
};

/** Bản lưu v1 cho gõ tự do ở ô mức độ. Nay ô đó là danh sách năm mức, nên câu đã gõ chuyển xuống chú thích. */
function moveLevelText(section) {
  if (!usesLevels(section)) return;
  for (const item of section.items) {
    const text = item.when.trim();
    if (!text || levelOf(text)) continue;
    item.caption = [/[.!?…]$/.test(text) ? text : `${text}.`, item.caption.trim()].filter(Boolean).join(' ');
    item.when = '';
  }
}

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
  const next = {
    v: 2,
    profile: {
      name: str(p.name), headline: str(p.headline), intro: str(p.intro),
      avatar: p.avatar ? cleanImage(p.avatar) : null,
      facts: list(p.facts).map((f) => ({ id: str(f.id) || uid(), label: str(f.label), value: str(f.value), on: f.on !== false })),
      phone: str(p.phone), email: str(p.email), place: str(p.place),
      links: list(p.links).map(cleanLink),
      cv: cleanFile(p.cv),
    },
    theme: cleanTheme(raw.theme),
    sections: Array.isArray(raw.sections) ? list(raw.sections).map((s) => ({
      id: uniqueId(s.id), title: str(s.title), layout: LAYOUTS[s.layout] ? s.layout : 'the', on: s.on !== false, icon: cleanIcon(s.icon),
      items: list(s.items).map((it) => ({
        id: uniqueId(it.id), on: it.on !== false, icon: cleanIcon(it.icon),
        title: str(it.title), when: str(it.when), caption: str(it.caption), body: str(it.body),
        images: list(it.images).map(cleanImage).filter(Boolean),
        links: list(it.links).map(cleanLink),
        files: list(it.files).map(cleanFile).filter(Boolean),
      })),
    })) : base.sections,
  };
  if (!(raw.v >= 2)) next.sections.forEach(moveLevelText);
  return next;
}

const weekOf = (item) => +(/^\s*tuần\s*(\d+)/i.exec(item.when.normalize('NFC'))?.[1] || 0);

/**
 * Ghép vài mục trong tệp vào portfolio đang soạn, các mục khác giữ nguyên.
 * Nội dung trùng id hoặc trùng tuần thì thay chữ, còn hình, link, tệp, icon đã thêm vẫn ở lại.
 */
export function mergeSections(current, incoming) {
  const data = structuredClone(current);
  let added = 0;
  let replaced = 0;
  for (const { items, ...section } of incoming) {
    let target = data.sections.find((s) => s.id === section.id);
    if (!target) data.sections.push(target = { ...section, items: [] });
    for (const item of items) {
      const old = target.items.find((it) => it.id === item.id || (weekOf(item) && weekOf(it) === weekOf(item)));
      if (old) {
        const { title, when, caption, body } = item;
        if (['title', 'when', 'caption', 'body'].some((key) => old[key].trim() && old[key] !== item[key])) replaced++;
        Object.assign(old, { title, when, caption, body });
      } else {
        target.items.push(structuredClone(item));
        added++;
      }
    }
    if (target.items.every(weekOf)) target.items.sort((a, b) => weekOf(a) - weekOf(b));
  }
  return { data, added, replaced };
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
  next.theme = cleanTheme({ bg: old.theme?.bgColor, btn: old.theme?.btnColor, text: 'cu' });
  for (const [key, value] of Object.entries(old.sections || {})) {
    const links = [...list(value.links), ...list(value.videos)].filter((l) => safeUrl(l.url)).map((l) => newLink(str(l.label), str(l.url)));
    const body = htmlToText(str(value.content));
    if (!body && !links.length) continue;
    if (key === 'mang-xa-hoi') { next.profile.links.push(...links); if (!body) continue; }
    if (key === 'gioi-thieu' && body) { next.profile.intro = body; if (!links.length) continue; }
    const title = str(value.title).replace(/^\s*\d+[.)]\s*/, '');
    let section = next.sections.find((s) => s.id === key);
    if (!section) next.sections.push(section = newSection(title || key, 'ds', /^[\w-]+$/.test(key) ? key : uid()));
    const firstLine = plainText(body.split('\n').find((l) => l.trim()) || '').slice(0, 80);
    section.items.push(newItem({ title: firstLine || title, body, links: key === 'mang-xa-hoi' ? [] : links }));
  }
  return next;
}

export const itemHasContent = (it) => it.title.trim() || it.caption.trim() || it.body.trim() || it.images.length || it.files.length
  || it.links.some((l) => safeUrl(l.url));

// Dòng có "[Điền ...]" là lời nhắc cho người viết: chỉ thấy ở trang tạo, không bao giờ ra trang xem.
const REMINDER = /\[\s*điền\b[^\]]*\](?!\()/iu;
function dropReminders(text) {
  if (!REMINDER.test(text)) return text;
  const lines = text.split('\n').filter((line) => !REMINDER.test(line));
  const isHeading = (line) => /^\s*#{1,4}\s/.test(line);
  // Tiêu đề nhỏ không còn gì bên dưới thì cũng bỏ.
  const kept = lines.filter((line, i) => {
    if (!isHeading(line)) return true;
    const next = lines.slice(i + 1).find((l) => l.trim());
    return next && !isHeading(next);
  });
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const hasReminder = (text) => REMINDER.test(text);

/** Bản đưa ra công khai: bỏ hẳn những gì đang ẩn, còn trống hoặc còn chờ điền, để không lộ trong dữ liệu trang. */
export function publicCopy(data) {
  const copy = structuredClone(data);
  copy.profile.intro = dropReminders(copy.profile.intro);
  copy.profile.facts = copy.profile.facts.filter((f) => f.on && f.value.trim());
  copy.profile.links = copy.profile.links.filter((l) => safeUrl(l.url));
  copy.sections = copy.sections.filter((s) => s.on).map((s) => ({
    ...s,
    items: s.items.filter((it) => it.on).map((it) => ({
      ...it,
      title: dropReminders(it.title), when: dropReminders(it.when), caption: dropReminders(it.caption), body: dropReminders(it.body),
      links: it.links.filter((l) => safeUrl(l.url)),
    })).filter(itemHasContent),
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
  data?.profile?.links.forEach((l) => add(l.icon));
  data?.sections?.forEach((s) => {
    add(s.icon);
    s.items.forEach((it) => { add(it.icon); it.images.forEach(add); it.files.forEach(add); });
  });
  return into;
}

export const countSentences = (text) => plainText(text).split(/[.!?…]+(?=\s|$)/).filter((t) => t.trim().length > 8).length;

/** Vị trí trên dòng thời gian: "Tuần 3" hoặc ngày đầu tiên có trong chữ. Không đọc được thì trả về null. */
export function timeKey(when) {
  const week = when.match(/tuần\s*(\d{1,2})/i);
  if (week) return { kind: 'tuan', value: Number(week[1]) };
  const year = Number(when.match(/(?:19|20)\d{2}/)?.[0]);
  if (!year) return null;
  const day = when.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})(?!\d)/);
  const month = when.match(/(\d{1,2})\s*[/.-]\s*(?:19|20)\d{2}/);
  return { kind: 'ngay', value: day ? year * 10000 + Number(day[2]) * 100 + Number(day[1]) : year * 10000 + (month ? Number(month[1]) * 100 : 0) };
}

/** Bản xếp đúng dòng thời gian của danh sách; trả về null khi đã đúng thứ tự hoặc không đủ thông tin để xếp. */
export function sortedByTime(items) {
  const keys = new Map(items.map((it) => [it, timeKey(it.when)]));
  const kinds = new Set([...keys.values()].map((k) => k?.kind));
  if (items.length < 2 || kinds.size !== 1 || kinds.has(undefined)) return null;
  const sorted = [...items].sort((a, b) => keys.get(a).value - keys.get(b).value);
  return sorted.every((it, i) => it === items[i]) ? null : sorted;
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
