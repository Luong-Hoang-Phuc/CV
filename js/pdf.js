// Xuất portfolio ra PDF: chữ thật (chọn, tìm được), link bấm được, mỗi mục bắt đầu ở trang mới,
// mỗi nội dung nằm trọn trong một trang.
import { h, icon, sheet, loadScript, saveBlob, slug, safeUrl, prettyUrl, formatSize, toast } from './chung.js';
import { parseText } from './van-ban.js';
import { fileUrl } from './kho.js';

const PAGE = { width: 595.28, height: 841.89, margin: 42 };
const INNER = PAGE.width - PAGE.margin * 2;
const INK = '#111111', SOFT = '#555555', LINK = '#0050b3';

// Các ký tự phông Archivo có hình; ký tự khác (biểu tượng cảm xúc...) bị bỏ để không ra ô vuông.
const COVERED = '20-7e a0-17f 18f 192 19d 1a0-1a1 1af-1b0 1c4-1dc 1e6-1e7 1ea-1eb 1fa-21b 22a-22d 230-233 237 259 272 2b9-2ba 2bc 2c6-2c7 2c9 2d8-2dd 300-304 306-30c 30f 311-313 31b 323-324 326-328 32e 331 335-338 394 3a9 3bc 3c0 1e24-1e25 1e62-1e63 1e6c-1e6d 1e80-1e85 1e9e 1ea0-1ef9 2009 2010-2011 2013-2015 2017-201a 201c-201e 2020-2022 2026 2030 2032-2033 2039-203a 203e 2044 2052 2070 2074-2079 207f-2089 2099 20a1 20a3-20a4 20a6-20a7 20a9 20ab-20ad 20b1-20b2 20b5 20b9-20ba 20bc-20bd 2105 2113 2116-2117 2122 2126 212e 2190-2195 21a8 2202 2205-2206 220f 2211-2212 2215 2219-221a 221e-221f 2229 222b 2248 2260-2261 2264-2265 25ca'
  .split(' ').map((r) => r.split('-').map((v) => parseInt(v, 16)));
const covered = (code) => COVERED.some(([from, to = from]) => code >= from && code <= to);
const SWAP = { '✓': '√', '✔': '√', '☑': '√', '✅': '√', '●': '•', '▪': '•', '■': '•', '➔': '→', '➜': '→', '⇒': '→', 'δ': 'Δ', '\t': ' ', '\u2003': ' ', '\u202f': ' ', '\u200b': '' };
const safe = (text) => Array.from(String(text || '').normalize('NFC'), (ch) => SWAP[ch] ?? (covered(ch.codePointAt(0)) ? ch : '')).join('');

let ready;
function prepareEngine() {
  ready ||= (async () => {
    await loadScript('thu-vien/pdfmake.min.js');
    const files = { normal: 'Archivo_400Regular.ttf', italics: 'Archivo_400Regular_Italic.ttf', bold: 'Archivo_700Bold.ttf', bolditalics: 'Archivo_700Bold_Italic.ttf' };
    const heavy = 'Archivo_800ExtraBold.ttf';
    const vfs = {};
    await Promise.all([...Object.values(files), heavy].map(async (name) => {
      const response = await fetch(`chu/${name}`);
      if (!response.ok) throw new Error('Không tải được phông chữ.');
      vfs[name] = await blobToBase64(await response.blob());
    }));
    window.pdfMake.addVirtualFileSystem(vfs);
    window.pdfMake.addFonts({ Archivo: files, Dam: { normal: heavy, bold: heavy, italics: heavy, bolditalics: heavy } });
  })().catch((error) => { ready = undefined; throw error; });
  return ready;
}

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

/** Đọc hình thành JPEG để nhúng vào PDF. Hình không đọc được thì trả về null. */
async function embedImage(ref, limit, square = false) {
  try {
    const response = await fetch(fileUrl(ref, { thumb: limit <= 900 }), { mode: 'cors' });
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    let { width: sw, height: sh } = bitmap, sx = 0, sy = 0;
    if (square) { const side = Math.min(sw, sh); sx = (sw - side) / 2; sy = (sh - side) * 0.25; sw = side; sh = side; }
    const ratio = Math.min(1, limit / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * ratio);
    canvas.height = Math.round(sh * ratio);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return { data: canvas.toDataURL('image/jpeg', 0.84), w: canvas.width, h: canvas.height };
  } catch {
    return null;
  }
}

const runsToPdf = (runs) => runs.map((run) => ({
  text: safe(run.text), bold: run.bold, italics: run.italic,
  ...(run.href && { link: run.href, color: LINK, decoration: 'underline' }),
}));

const bodyToPdf = (source) => parseText(source).map((block) => {
  if (block.type === 'h') return { text: runsToPdf(block.runs), style: 'h3', headlineLevel: 3 };
  if (block.type === 'p') return { text: block.lines.flatMap((runs, i) => [...(i ? ['\n'] : []), ...runsToPdf(runs)]), margin: [0, 0, 0, 6] };
  return { [block.type]: block.items.map((runs) => ({ text: runsToPdf(runs), margin: [0, 0, 0, 2] })), start: block.start, margin: [0, 0, 0, 6] };
});

const fit = (image, width, height) => {
  const ratio = Math.min(width / image.w, height / image.h, 1.2);
  return { image: image.data, width: image.w * ratio, height: image.h * ratio };
};

function linkLines(links, files) {
  const lines = [
    ...links.map((l) => ({ href: safeUrl(l.url), label: l.label, kind: 'Link' })),
    ...files.map((f) => ({ href: fileUrl(f), label: f.name, kind: 'Tệp', size: formatSize(f.size) })),
  ].filter((l) => l.href);
  if (!lines.length) return [];
  return [{
    margin: [0, 4, 0, 0],
    stack: lines.map(({ href, label, kind, size }) => ({
      margin: [0, 1.5, 0, 1.5], fontSize: 9.5,
      text: [
        { text: `${kind}: `, color: SOFT },
        { text: safe(label) || safe(prettyUrl(href)), link: href, color: LINK, decoration: 'underline', bold: true },
        kind === 'Tệp' ? { text: size ? `  (${size})` : '', color: SOFT }
          : label && { text: `  ${safe(prettyUrl(href)).slice(0, 90)}`, link: href, color: SOFT, fontSize: 8.5 },
      ].filter(Boolean),
    })),
  }];
}

const TIME = 122; // cột thời gian của dòng thời gian

/** Lưới hình nhỏ, mỗi hàng 3 hình, không cắt hàng giữa hai trang. */
function pictureGrid(pictures, inner) {
  const cell = (inner - 24) / 3;
  const rows = [];
  for (let i = 0; i < pictures.length; i += 3) {
    rows.push({
      unbreakable: true, margin: [0, 4, 0, 6],
      stack: [{
        columnGap: 12,
        columns: [0, 1, 2].map((k) => {
          const picture = pictures[i + k];
          return picture
            ? { width: cell, stack: [fit(picture.image, cell, 170), picture.note && { text: safe(picture.note), fontSize: 8, color: SOFT, margin: [0, 3, 0, 0] }].filter(Boolean) }
            : { width: cell, text: '' };
        }),
      }],
    });
  }
  return rows;
}

async function itemToPdf(item, layout, { full }) {
  const [cover, ...rest] = item.images;
  const picture = cover && await embedImage(cover, 1400);
  const extra = full ? await Promise.all(rest.map((image) => embedImage(image, 900))) : [];
  const pictures = extra.map((image, i) => image && { image, note: rest[i].note }).filter(Boolean);

  const when = item.when && { text: safe(item.when), color: SOFT, bold: true, fontSize: 9.5, margin: [0, 0, 0, 2] };
  const title = item.title && { text: safe(item.title), style: 'h2' };
  const caption = item.caption && { text: safe(item.caption), margin: [0, 0, 0, 4], lineHeight: 1.3 };
  const body = full ? bodyToPdf(item.body) : [];
  const links = linkLines(item.links, item.files);
  const blocks = [];

  if (layout === 'moc') {
    const inner = INNER - TIME - 14;
    blocks.push({
      columnGap: 14,
      columns: [
        { width: TIME, stack: [when ? { ...when, margin: [0, 2.5, 0, 0] } : ''] },
        { width: '*', stack: [title, caption, picture && { ...fit(picture, inner, 200), margin: [0, 4, 0, 6] }, ...body, ...pictureGrid(pictures, inner), ...links].filter(Boolean) },
      ],
    });
  } else {
    const head = (layout === 'ds' ? [title, when, caption] : [when, title, caption]).filter(Boolean);
    if (picture && picture.w / picture.h > 2.2) blocks.push({ ...fit(picture, INNER, 230), margin: [0, 0, 0, 8] }, ...head, ...body);
    else if (picture) {
      // Phần đầu của toàn văn đứng cạnh hình cho đỡ tốn giấy, phần còn lại chạy hết bề ngang.
      const next = body.findIndex((block, i) => i > 0 && block.style === 'h3');
      const lead = body.splice(0, next < 0 ? body.length : next);
      const length = JSON.stringify(lead.map((b) => b.text || b.ul || b.ol)).replace(/"[a-z]\w*":/gi, '').length;
      const beside = next < 0 ? length < 700 : length < 560;
      const shown = fit(picture, 190, 200);
      blocks.push({ columns: [{ width: shown.width, stack: [shown] }, { width: '*', stack: beside ? [...head, ...lead] : head }], columnGap: 16, margin: [0, 0, 0, 6] });
      blocks.push(...(beside ? body : [...lead, ...body]));
    } else blocks.push(...head, ...body);
    blocks.push(...pictureGrid(pictures, INNER), ...links);
  }
  // Đường cấn mở đầu mỗi nội dung, nằm chung khối để không rơi lại cuối trang trước.
  const [below, after] = { the: [12, 14], ds: [8, 8], moc: [6, 4] }[layout];
  return { unbreakable: true, stack: [crease([0, 0, 0, below]), ...blocks], margin: [0, 0, 0, after] };
}

const crease = (margin) => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: INNER, y2: 0, lineWidth: 0.8, dash: { length: 5, space: 4 }, lineColor: '#9a9a9a' }], margin });

async function sectionToPdf(section, options, first) {
  const items = [];
  for (const item of section.items) {
    options.onStep?.();
    items.push(await itemToPdf(item, section.layout, options));
  }
  return [
    { text: safe(section.title), style: 'h1', tocItem: options.toc, tocMargin: [0, 3, 0, 3], pageBreak: first ? undefined : 'before' },
    ...items,
  ];
}

const colorBar = (y) => ['#00aeef', '#ec008c', '#fff200', '#111111', '#7fd6f7', '#f57fc5', '#fff87f', '#888888']
  .map((color, i) => ({ type: 'rect', x: PAGE.margin + i * 13, y, w: 13, h: 6, color }));

async function coverToPdf(data, { site, toc }) {
  const { profile, theme } = data;
  const avatar = profile.avatar && await embedImage(profile.avatar, 700, true);
  const contacts = [
    profile.phone.trim() && { text: safe(profile.phone), link: `tel:${profile.phone.replace(/[^\d+]/g, '')}` },
    profile.email.trim() && { text: safe(profile.email), link: `mailto:${profile.email.trim()}` },
    ...profile.links.map((l) => ({ text: safe(l.label) || safe(prettyUrl(safeUrl(l.url))), link: safeUrl(l.url) })),
    profile.cv && { text: 'Tải CV', link: fileUrl(profile.cv) },
  ].filter(Boolean);
  const facts = [...profile.facts.map((f) => [f.label, f.value]), profile.place.trim() && ['Khu vực', profile.place]].filter(Boolean);
  const block = {
    margin: [-PAGE.margin, -PAGE.margin, -PAGE.margin, 0],
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => PAGE.margin, paddingRight: () => PAGE.margin, paddingTop: () => 46, paddingBottom: () => 26 },
    table: {
      widths: ['*'],
      body: [[{
        fillColor: theme.bg, color: theme.text,
        columns: [
          avatar && { width: 118, stack: [{ image: avatar.data, width: 118, height: 118 }] },
          {
            width: '*', color: theme.text,
            stack: [
              { text: safe(profile.name) || 'Portfolio', font: 'Dam', fontSize: 27, lineHeight: 1.12 },
              profile.headline && { text: safe(profile.headline), bold: true, fontSize: 12.5, margin: [0, 3, 0, 8] },
              ...facts.map(([label, value]) => ({ text: [{ text: `${safe(label)}: `, bold: true }, safe(value)], margin: [0, 1, 0, 1] })),
              contacts.length && { margin: [0, 7, 0, 0], text: contacts.flatMap((c, i) => [...(i ? ['   ·   '] : []), { ...c, bold: true, decoration: 'underline' }]) },
            ].filter(Boolean),
          },
          site && { width: 84, stack: [{ qr: site, fit: 84, foreground: '#000000', background: '#ffffff', padding: 1 }, { text: 'Xem bản web', link: site, alignment: 'center', fontSize: 8, margin: [0, 4, 0, 0], decoration: 'underline' }] },
        ].filter(Boolean),
        columnGap: 18,
      }]],
    },
  };
  return [
    block,
    profile.intro.trim() && { stack: bodyToPdf(profile.intro), fontSize: 11.5, margin: [0, 20, 0, 4] },
    toc && { toc: { title: { text: 'Nội dung', style: 'h2', margin: [0, 14, 0, 6] }, numberStyle: { bold: true } } },
  ].filter(Boolean);
}

/**
 * Tạo tệp PDF.
 * @param {object} data bản công khai của portfolio
 * @param {{ sectionIds?: string[], full?: boolean, cover?: boolean, onProgress?: (n: number) => void }} options
 */
export async function buildPdf(data, { sectionIds, full = true, cover = true, onProgress } = {}) {
  const sections = data.sections.filter((s) => !sectionIds || sectionIds.includes(s.id));
  const total = sections.reduce((n, s) => n + s.items.length, 0) || 1;
  let step = 0;
  await prepareEngine();
  const site = location.protocol.startsWith('http') ? new URL('./', location.href).href : '';
  const options = { full, toc: cover && sections.length > 2, onStep: () => onProgress?.(++step / total) };
  const content = cover ? await coverToPdf(data, { site, toc: options.toc }) : [];
  for (const [i, section] of sections.entries()) content.push(...await sectionToPdf(section, options, !cover && i === 0));
  const name = safe(data.profile.name) || 'Portfolio';
  const document_ = window.pdfMake.createPdf({
    pageSize: 'A4',
    pageMargins: [PAGE.margin, PAGE.margin + 6, PAGE.margin, 50],
    info: { title: `${name} - Portfolio`, author: name },
    background: (page) => ({ canvas: page === 1 && cover ? [] : colorBar(20) }),
    footer: (page, pages) => ({
      margin: [PAGE.margin, 16, PAGE.margin, 0], fontSize: 8.5, color: SOFT,
      columns: [
        { text: [`${name}${data.profile.headline ? `, ${safe(data.profile.headline)}` : ''}`], width: '*' },
        site && { text: safe(prettyUrl(site)), link: site, width: 'auto', noWrap: true, color: LINK },
        { text: `${page}/${pages}`, width: 34, alignment: 'right' },
      ].filter(Boolean),
      columnGap: 12,
    }),
    content,
    defaultStyle: { font: 'Archivo', fontSize: 10.5, lineHeight: 1.32, color: INK },
    styles: {
      h1: { font: 'Dam', fontSize: 21, lineHeight: 1.15, margin: [0, 0, 0, 12] },
      h2: { font: 'Dam', fontSize: 13.5, lineHeight: 1.18, margin: [0, 0, 0, 3] },
      h3: { bold: true, fontSize: 11, margin: [0, 5, 0, 3] },
    },
  });
  return document_.getBlob();
}

/** Hộp chọn mục rồi tải PDF. Truyền `only` để tải thẳng một mục. */
export async function openPdfDialog(data, only) {
  const all = data.sections;
  const chosen = new Set(only ? [only] : all.map((s) => s.id));
  let full = true;
  const status = h('p', { class: 'pdf-trang-thai', 'aria-live': 'polite' });
  const bar = h('progress', { max: '1', value: '0', hidden: true });
  const go = h('button', { class: 'nut', type: 'button' }, icon('tai'), 'Tải PDF');
  const boxes = all.map((s) => h('label', { class: 'chon' },
    h('input', { type: 'checkbox', checked: chosen.has(s.id), onchange: (e) => { e.target.checked ? chosen.add(s.id) : chosen.delete(s.id); go.disabled = !chosen.size; } }),
    h('span', {}, s.title)));
  const layer = sheet({
    title: 'Tải PDF',
    className: 'tam-nho',
    body: [
      h('fieldset', { class: 'chon-nhom' }, h('legend', {}, 'Chọn mục'), boxes),
      h('label', { class: 'chon' },
        h('input', { type: 'checkbox', checked: true, onchange: (e) => { full = e.target.checked; } }),
        h('span', {}, 'Kèm toàn văn và mọi hình')),
      bar, status,
    ],
    footer: go,
  });
  go.addEventListener('click', async () => {
    go.disabled = true;
    bar.hidden = false;
    status.textContent = 'Đang tạo tệp PDF…';
    try {
      const single = chosen.size === 1 && all.length > 1;
      const blob = await buildPdf(data, { sectionIds: [...chosen], full, cover: !single, onProgress: (n) => { bar.value = n * 0.9; } });
      const part = single ? `-${all.find((s) => chosen.has(s.id)).title}` : '';
      const filename = `${slug(`${data.profile.name || 'Portfolio'}${part}`)}.pdf`;
      const url = saveBlob(blob, filename);
      bar.value = 1;
      status.replaceChildren(`Đã tạo xong (${formatSize(blob.size)}). Nếu tệp chưa tự tải về, `,
        h('a', { href: url, target: '_blank', download: filename }, 'bấm vào đây'), '.');
    } catch (error) {
      console.error(error);
      bar.hidden = true;
      status.textContent = '';
      toast('Chưa tạo được PDF. Kiểm tra mạng rồi thử lại.', { tone: 'loi' });
    }
    go.disabled = !chosen.size;
  });
  return layer;
}
