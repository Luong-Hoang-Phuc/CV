// Cấu trúc nội dung portfolio và các phép biến đổi trên nó.
import { uid, safeUrl } from './chung.js';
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
  { id: 'anh', title: 'Ảnh & tiêu đề nghề', hint: 'Ảnh chân dung chuyên nghiệp, họ tên, một tiêu đề nghề rõ ràng.' },
  { id: 'gioi-thieu', title: 'Giới thiệu ngắn', hint: '3–4 câu: định hướng nghề, thế mạnh, mục tiêu. Cụ thể, tránh chung chung.' },
  { id: 'lien-he', title: 'Thông tin liên hệ', hint: 'Email chuyên nghiệp, số điện thoại, LinkedIn, khu vực làm việc, nút tải CV (PDF).' },
];

const SECTIONS = {
  'ky-nang': {
    title: 'Kỹ năng chuyên môn', layout: 'ds', add: 'kỹ năng',
    hint: 'Công nghệ in, phần mềm, tiêu chuẩn. Gắn mức độ thành thạo.',
    when: ['Mức độ thành thạo', 'Ví dụ: Thành thạo'],
    name: 'Ví dụ: Quản lý màu',
    caption: 'Ví dụ: Đo ΔE00 bằng X-Rite, Acrobat Output Preview, ISO 12647',
  },
  'chung-chi': {
    title: 'Chứng chỉ & khóa học', layout: 'the', add: 'chứng chỉ',
    hint: 'G7, PSO, an toàn lao động, phần mềm, ngoại ngữ. Kèm ảnh hoặc tệp minh chứng.',
    when: ['Thời gian cấp', 'Ví dụ: Tháng 10/2026'],
    name: 'Ví dụ: An toàn lao động',
    caption: 'Nơi cấp, nội dung chính',
  },
  'kinh-nghiem': {
    title: 'Kinh nghiệm thực tập', layout: 'moc', add: 'kỳ thực tập',
    hint: 'Doanh nghiệp, vị trí, công việc, kết quả có số liệu. Có thể thêm các kỳ thực tập trong trường.',
    when: ['Thời gian', 'Ví dụ: 17/8 – 5/11/2026'],
    name: 'Vị trí, doanh nghiệp',
    caption: 'Công việc chính và kết quả có số liệu',
    frame: ['Chèn khung công việc, kết quả', '## Công việc\n- [Điền: việc đã làm, thiết bị, phần mềm]\n\n## Kết quả\n- [Điền: con số đo được]'],
  },
  'du-an': {
    title: 'Dự án/sản phẩm tiêu biểu', layout: 'the', add: 'dự án',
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
    title: 'Tiến trình thực tập', layout: 'moc', add: 'mốc',
    hint: 'Nhật ký, mốc theo tuần, cho thấy sự tiến bộ. Có thể cập nhật ngay trong kỳ thực tập.',
    when: ['Tuần', 'Ví dụ: Tuần 1 (17 – 20/8)'],
    name: 'Việc chính trong tuần',
    caption: 'Đã làm gì, học được gì',
  },
  'nang-luc': {
    title: 'Năng lực & KPI', layout: 'ds', add: 'chỉ báo',
    hint: 'Đối chiếu khung KPI ở Phần 5 và Phụ lục E: chỉ báo đạt được và mức đo lường.',
    when: ['Mức đo', 'Ví dụ: 3 sự cố, yêu cầu ≥ 3'],
    name: 'Ví dụ: Vận hành in',
    caption: 'Kết quả đạt được và minh chứng',
  },
  'loi-chung': {
    title: 'Lời chứng thực', layout: 'ds', add: 'lời chứng thực',
    hint: 'Nhận xét ngắn của cán bộ hướng dẫn hoặc giảng viên, đã được phép trích dẫn.',
    when: ['Chức vụ', 'Ví dụ: Cán bộ hướng dẫn'],
    name: 'Người nhận xét',
    caption: 'Trích nguyên văn lời nhận xét',
  },
  'tai-lieu': {
    title: 'Tài liệu tải về', layout: 'ds', add: 'tài liệu',
    hint: 'CV, bảng điểm, thư giới thiệu nếu có.',
    when: ['Ngày cập nhật', 'Không bắt buộc'],
    name: 'Ví dụ: Bảng điểm',
    caption: 'Tài liệu này là gì',
  },
};

const GENERIC = {
  add: 'nội dung', hint: 'Mục thêm theo nhu cầu.', when: ['Thời gian', 'Không bắt buộc'],
  name: 'Tiêu đề hiện dưới hình', caption: 'Một, hai câu tóm tắt',
};

/** Gợi ý khi điền một mục: nhãn ô, ví dụ, khung nội dung. */
export const guideOf = (sectionId) => SECTIONS[sectionId] || GENERIC;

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
    sections: Object.entries(SECTIONS).map(([id, { title, layout }]) => newSection(title, layout, id)),
    checks: {},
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
    checks: Object.fromEntries(['2', '4', '8', '9'].map((n) => [n, str(raw.checks?.[n]).slice(0, 20)]).filter(([, v]) => v)),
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

// Dòng có "[Điền ...]" là lời nhắc cho người viết: chỉ thấy ở trang tạo, không bao giờ đăng ra.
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

/** Các nội dung còn dòng "[Điền ...]". */
export const reminders = (data) => data.sections.flatMap((section) => section.items
  .filter((item) => [item.title, item.when, item.caption, item.body].some((t) => REMINDER.test(t)))
  .map((item) => ({ section, item })));

/** Bản đưa ra công khai: bỏ hẳn những gì đang ẩn, còn trống hoặc còn chờ điền, để không lộ trong dữ liệu trang. */
export function publicCopy(data) {
  const { checks, ...copy } = structuredClone(data);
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
  data?.sections?.forEach((s) => s.items.forEach((it) => { it.images.forEach(add); it.files.forEach(add); }));
  return into;
}

// --- Danh mục kiểm tra hoàn thiện portfolio, mục 6.6 của Sổ tay -----------------------

const TOOLS = /adobe|acrobat|illustrator|photoshop|indesign|esko|artios|pitstop|i1 ?profiler|x-?rite|prinect|imposition|signa|preps|excel|power ?bi|\brip\b|\bicc\b|\biso\b|\bg7\b|\bpso\b|fogra|pdf\/x|gracol|swop|pantone/i;
export const countSentences = (text) => plainText(text).split(/[.!?…]+(?=\s|$)/).filter((t) => t.trim().length > 8).length;

/** Ba phần Context, Action, Result của một thẻ dự án, và trong phần kết quả có con số hay không. */
export function carStatus(item) {
  const parts = {};
  let current = '';
  for (const line of dropReminders(item.body).split('\n')) {
    const heading = line.match(/^#{1,4}\s+(.+)$/)?.[1];
    if (heading) {
      current = /bối cảnh|context/i.test(heading) ? 'c' : /hành động|việc đã làm|công việc|action/i.test(heading) ? 'a' : /kết quả|result/i.test(heading) ? 'r' : '';
    } else if (current && line.replace(/^[-\s\d.)]+/, '').trim()) parts[current] = `${parts[current] || ''} ${line.replace(/^\s*\d+[.)]\s/, '')}`;
  }
  const missing = [!parts.c && 'Bối cảnh', !parts.a && 'Hành động', !parts.r && 'Kết quả'].filter(Boolean);
  return { missing, measured: /\d/.test(`${parts.r || ''} ${dropReminders(item.caption)}`) };
}

const hash = (text) => {
  let value = 5381;
  for (let i = 0; i < text.length; i++) value = Math.imul(value, 33) ^ text.charCodeAt(i);
  return (value >>> 0).toString(36);
};

/** Dấu của phần đã tự kiểm tra: nội dung đổi thì dấu cũ hết hiệu lực, phải kiểm tra lại. */
function checkMarks(pub) {
  const links = [...pub.profile.links, ...pub.sections.flatMap((s) => s.items.flatMap((it) => it.links))].map((l) => l.url);
  return { 2: hash(pub.profile.intro), 4: hash([...usedPaths(pub), ...links].sort().join('\n')), 8: 'dat', 9: 'dat' };
}

/**
 * Chín dòng của mục 6.6, giữ nguyên lời. `ok`: đã đạt. `tick`: phải tự kiểm tra rồi đánh dấu.
 * `pane`: chỗ cần sửa trong trang tạo.
 */
export function checklist(data) {
  const pub = publicCopy(data);
  const { profile } = pub;
  const items = (id) => pub.sections.find((s) => s.id === id)?.items || [];
  const marks = checkMarks(pub);
  const ticked = (n) => data.checks?.[n] === marks[n];

  const count = countSentences(profile.intro);
  const projects = items('du-an');
  const good = projects.filter((it) => { const { missing, measured } = carStatus(it); return !missing.length && measured; });
  const weak = projects.find((it) => !good.includes(it));
  const weakStatus = weak && carStatus(weak);
  const skills = items('ky-nang').filter((it) => TOOLS.test(`${it.title} ${it.caption} ${it.body}`)).length;
  const weeks = items('tien-trinh').filter((it) => /tuần/i.test(`${it.when} ${it.title}`)).length;
  const evidence = usedPaths(pub).size > 0 || pub.sections.some((s) => s.items.some((it) => it.links.length));
  const join = (list) => list.filter(Boolean).join(', ');

  return [
    {
      id: 1, pane: 'anh', text: 'Ảnh chân dung chuyên nghiệp và tiêu đề nghề rõ ràng.',
      ok: Boolean(profile.avatar && profile.headline.trim()),
      note: join([!profile.avatar && 'chưa có ảnh chân dung', !profile.headline.trim() && 'chưa có tiêu đề nghề']),
    },
    {
      id: 2, pane: 'gioi-thieu', text: 'Giới thiệu ngắn cụ thể, đúng chính tả, không sáo rỗng.',
      tick: count >= 2, ok: count >= 2 && ticked(2),
      note: count < 2 ? 'cần 3 đến 4 câu' : `đang có ${count} câu, đọc lại chính tả rồi đánh dấu`,
    },
    {
      id: 3, pane: 'du-an', item: weak?.id, text: 'Tối thiểu 3 thẻ dự án theo cấu trúc CAR, có số liệu đo được.',
      ok: good.length >= 3,
      note: `đạt ${good.length}/${Math.max(3, projects.length)} thẻ${weak ? `, “${weak.title || 'Chưa có tiêu đề'}” thiếu ${weakStatus.missing.length ? `phần ${weakStatus.missing.join(', ')}` : 'số liệu ở phần Kết quả'}` : ''}`,
    },
    {
      id: 4, text: 'Mọi minh chứng đã ẩn thông tin khách hàng và được phép công khai.',
      tick: true, required: true, ok: ticked(4),
      note: evidence ? 'xem lại từng hình, tệp, link rồi đánh dấu' : 'chưa có hình hay tệp nào',
    },
    {
      id: 5, pane: 'ky-nang', text: 'Kỹ năng gắn với phần mềm/tiêu chuẩn cụ thể của ngành in.',
      ok: skills > 0, note: skills ? `${skills} kỹ năng có nêu phần mềm hoặc tiêu chuẩn` : 'chưa nêu phần mềm hay tiêu chuẩn nào',
    },
    {
      id: 6, pane: 'tien-trinh', text: 'Có mục tiến trình thực tập cập nhật theo tuần.',
      ok: weeks > 0, note: weeks ? `đang có ${weeks} tuần` : 'chưa có tuần nào',
    },
    {
      id: 7, pane: 'lien-he', text: 'Thông tin liên hệ và nút tải CV hoạt động.',
      ok: Boolean((profile.email.trim() || profile.phone.trim()) && profile.cv),
      note: join([!profile.email.trim() && !profile.phone.trim() && 'chưa có email hay số điện thoại', !profile.cv && 'chưa có tệp CV']),
    },
    { id: 8, action: 'qr', text: 'URL ngắn gọn, mã QR kiểm tra được trên điện thoại.', tick: true, ok: ticked(8), note: 'quét thử bằng điện thoại rồi đánh dấu' },
    { id: 9, action: 'thu', text: 'Kiểm tra hiển thị trên điện thoại (responsive) và khi in PDF.', tick: true, ok: ticked(9), note: 'mở xem thử và tải PDF rồi đánh dấu' },
  ];
}

/** Đánh dấu hoặc bỏ dấu một dòng phải tự kiểm tra. */
export function setCheck(data, id, on) {
  data.checks ||= {};
  if (on) data.checks[id] = checkMarks(publicCopy(data))[id];
  else delete data.checks[id];
}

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
