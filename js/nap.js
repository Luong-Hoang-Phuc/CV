// Nạp nội dung từ hình, tệp, link và chữ: nén hình, làm sạch SVG, lấy chữ từ Word/PDF.
import { loadScript, slug, toast } from './chung.js';
import { htmlToText } from './van-ban.js';
import { StoreError, MAX_FILE } from './kho.js';

const FULL = 2400; // cạnh dài của hình để phóng to
const THUMB = 900; // cạnh dài của hình trên thẻ
const ICON = 512; // cạnh dài của biểu tượng

export const IMAGE_TYPES = 'image/*,.svg,.ico,.heic';
export const isImage = (file) => /^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/i.test(file.type)
  || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif|svg|ico)$/i.test(file.name);
const isSvg = (file) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
const isIco = (file) => /icon$/i.test(file.type) || /\.ico$/i.test(file.name);
const extension = (name) => (name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || '').toLowerCase();
export const baseName = (name) => name.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/_+/g, ' ').trim().normalize('NFC');
export const canReadText = (name) => /\.(docx|pdf|txt|md)$/i.test(name);
export const isPdf = (name) => /\.pdf$/i.test(name);

async function decode(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new StoreError('Trình duyệt không đọc được hình này. Hãy lưu lại dạng JPG hoặc PNG.', 'hinh-loi');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function scaled(source, width, height, limit) {
  const ratio = Math.min(1, limit / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function encode(canvas, quality) {
  const toBlob = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await toBlob('image/webp');
  if (webp?.type === 'image/webp') return webp;
  // Safari cũ không ghi được WebP: chuyển sang JPEG trên nền trắng.
  const flat = document.createElement('canvas');
  flat.width = canvas.width; flat.height = canvas.height;
  const context = flat.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, flat.width, flat.height);
  context.drawImage(canvas, 0, 0);
  return new Promise((resolve) => flat.toBlob(resolve, 'image/jpeg', quality));
}

async function storeCanvas(store, source, width, height, note, onProgress) {
  const full = scaled(source, width, height, FULL);
  const small = scaled(full, full.width, full.height, THUMB);
  const [fullBlob, smallBlob] = await Promise.all([encode(full, 0.86), encode(small, 0.8)]);
  const name = crypto.randomUUID();
  const ext = (blob) => (blob.type === 'image/webp' ? 'webp' : 'jpg');
  const path = store.path(`${name}.${ext(fullBlob)}`);
  const thumb = store.path(`${name}-nho.${ext(smallBlob)}`);
  await Promise.all([store.upload(path, fullBlob, onProgress), store.upload(thumb, smallBlob)]);
  return { id: name.slice(0, 8), path, thumb, w: full.width, h: full.height, note };
}

const toPng = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

/** Lưu một hình. Hình được vẽ lại nên thông tin vị trí chụp (GPS) trong ảnh gốc bị bỏ. SVG thì giữ nguyên nét vector. */
export async function storeImage(store, file, onProgress) {
  if (isSvg(file)) return storeSvg(store, file, FULL, THUMB, onProgress);
  const bitmap = await decode(isIco(file) ? await biggestIcon(file) : file);
  try {
    return await storeCanvas(store, bitmap, bitmap.width, bitmap.height, '', onProgress);
  } finally {
    bitmap.close?.();
  }
}

/** Lưu biểu tượng từ SVG, ICO hoặc ảnh thường; giữ nền trong suốt. */
export async function storeIcon(store, file) {
  if (isSvg(file)) return storeSvg(store, file, ICON, ICON / 2);
  const bitmap = await decode(isIco(file) ? await biggestIcon(file) : file);
  const canvas = scaled(bitmap, bitmap.width, bitmap.height, ICON);
  bitmap.close?.();
  if (Math.max(canvas.width, canvas.height) < 64) toast(`Hình này nhỏ (${canvas.width} × ${canvas.height} px) nên hiện ra hơi mờ. SVG hoặc PNG từ 128 px sẽ rõ hơn.`, { time: 7000 });
  const path = store.path(`${crypto.randomUUID()}.png`);
  await store.upload(path, await toPng(canvas));
  return { path, thumb: '', w: canvas.width, h: canvas.height };
}

/** ICO chứa nhiều cỡ hình trong một tệp: lấy riêng cỡ lớn nhất. */
async function biggestIcon(file) {
  const view = new DataView(await file.arrayBuffer());
  if (view.byteLength < 22 || view.getUint32(0, true) !== 0x10000) return file; // không phải ICO thật
  let best = null;
  for (let i = 0, at = 6; i < view.getUint16(4, true) && at + 16 <= view.byteLength; i++, at += 16) {
    const entry = { at, size: view.getUint8(at) || 256, bits: view.getUint16(at + 6, true), length: view.getUint32(at + 8, true), offset: view.getUint32(at + 12, true) };
    if (!best || entry.size > best.size || (entry.size === best.size && entry.bits > best.bits)) best = entry;
  }
  if (!best) return file;
  const body = new Uint8Array(view.buffer).slice(best.offset, best.offset + best.length);
  if (body[0] === 0x89 && body[1] === 0x50) return new Blob([body], { type: 'image/png' });
  const head = new Uint8Array(22);
  head.set([0, 0, 1, 0, 1, 0]);
  head.set(new Uint8Array(view.buffer).slice(best.at, best.at + 12), 6);
  head[18] = 22; // hình bắt đầu ngay sau phần đầu
  return new Blob([head, body], { type: 'image/x-icon' });
}

const UNITS = { px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

/** Bỏ những gì CSS trong SVG tải từ nơi khác về. */
const localCss = (css) => css.replace(/@import[^;]*;?/gi, '')
  .replace(/url\(([^)]*)\)/gi, (all, target) => (/^\s*['"]?(#|data:)/i.test(target) ? all : 'none'));

/** Làm sạch SVG: bỏ mã chạy được và đường dẫn ra ngoài, ghi rõ khổ để trình duyệt nào cũng vẽ đúng. */
export function cleanSvg(source, limit) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  // Tệp xuất từ phần mềm thiết kế đôi khi thiếu khai báo; bộ đọc HTML dễ tính hơn.
  const svg = doc.documentElement.localName === 'svg' && !doc.querySelector('parsererror') ? doc.documentElement
    : new DOMParser().parseFromString(source, 'text/html').querySelector('svg');
  if (!svg) throw new StoreError('Không đọc được tệp SVG này. Hãy xuất lại từ phần mềm thiết kế.', 'svg-loi');
  svg.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video').forEach((el) => el.remove());
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    if (el.localName === 'style') el.textContent = localCss(el.textContent);
    for (const { name, value } of [...el.attributes]) {
      if (/^on/i.test(name) || (/(^|:)href$/i.test(name) && !/^\s*(#|data:image\/)/i.test(value))) el.removeAttribute(name);
      else if (/url\(/i.test(value)) el.setAttribute(name, localCss(value));
    }
  }
  const length = (name) => {
    const [, number, unit] = (svg.getAttribute(name) || '').trim().match(/^([\d.]+)([a-z]*)$/i) || [];
    return Number(number) * (UNITS[(unit || 'px').toLowerCase()] || 0) || 0;
  };
  const box = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  let [w, h] = [box[2], box[3]];
  if (!(w > 0 && h > 0)) {
    w = length('width') || 300;
    h = length('height') || w;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  const ratio = limit / Math.max(w, h);
  w = Math.max(1, Math.round(w * ratio));
  h = Math.max(1, Math.round(h * ratio));
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  return { blob: new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }), w, h, hasText: Boolean(svg.querySelector('text')) };
}

async function storeSvg(store, file, size, thumbSize, onProgress) {
  const { blob, w, h, hasText } = cleanSvg(await file.text(), size);
  const url = URL.createObjectURL(blob);
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
    const small = await toPng(scaled(img, w, h, thumbSize)); // bản PNG dùng cho hình nhỏ và cho tệp PDF
    const name = crypto.randomUUID();
    const path = store.path(`${name}.svg`);
    const thumb = store.path(`${name}-nho.png`);
    await Promise.all([store.upload(path, blob, onProgress), store.upload(thumb, small)]);
    if (hasText) toast('SVG này còn chữ chưa chuyển thành nét. Máy khác không có phông đó sẽ hiện sai chữ, nên Create Outlines rồi xuất lại.', { time: 9000 });
    return { id: name.slice(0, 8), path, thumb, w, h, note: '' };
  } catch (error) {
    if (error instanceof StoreError) throw error;
    throw new StoreError('Trình duyệt không vẽ được tệp SVG này. Hãy xuất lại từ phần mềm thiết kế.', 'svg-loi');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function storeFile(store, file, onProgress) {
  if (file.size > MAX_FILE) {
    throw new StoreError(`"${file.name}" lớn hơn 50 MB. Hãy đưa lên Google Drive rồi dán link vào đây.`, 'qua-lon');
  }
  const folder = crypto.randomUUID();
  const ext = extension(file.name) || 'bin';
  // Tệp SVG tải về để nguyên, nhưng không để kho mở nó như một trang chạy được mã.
  const blob = ext === 'svg' ? new Blob([file], { type: 'application/octet-stream' }) : file;
  const path = store.path(`${folder}/${slug(baseName(file.name))}.${ext}`);
  await store.upload(path, blob, onProgress);
  return { id: folder.slice(0, 8), path, name: file.name.normalize('NFC'), size: file.size, type: ext };
}

async function openPdf(data) {
  const pdfjs = await import('../thu-vien/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../thu-vien/pdf.worker.min.js', import.meta.url).href;
  try {
    return await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  } catch (error) {
    throw new StoreError(error?.name === 'PasswordException' ? 'Tệp PDF này có mật khẩu nên không đọc được.' : 'Không đọc được tệp PDF này.', 'pdf-loi');
  }
}

/** Chụp các trang PDF thành hình, để người xem đọc ngay trên trang. */
export async function pdfToImages(store, blob, { from = 1, to = 1, onPage } = {}) {
  const pdf = await openPdf(await blob.arrayBuffer());
  try {
    const images = [];
    const last = Math.min(to, pdf.numPages);
    for (let n = from; n <= last; n++) {
      onPage?.(n - from, last - from + 1);
      const page = await pdf.getPage(n);
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(natural.width, natural.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#fff' }).promise;
      images.push(await storeCanvas(store, canvas, canvas.width, canvas.height, pdf.numPages > 1 ? `Trang ${n}` : ''));
    }
    return { images, pages: pdf.numPages };
  } finally {
    pdf.destroy();
  }
}

const READ_PAGES = 40;

/** Các dòng chữ của một trang PDF: { text, gap: khoảng cách tới dòng sau, height: cỡ chữ }. */
async function pdfLines(page) {
  const lines = [];
  let line = '', lastY = null, height = 0;
  const push = (gap) => { if (line.trim()) lines.push({ text: line.trim(), gap, height }); line = ''; height = 0; };
  for (const item of (await page.getTextContent()).items) {
    const y = item.transform[5];
    if (lastY !== null && item.str.trim() && Math.abs(y - lastY) > 2) push(Math.abs(y - lastY));
    line += item.str;
    if (item.str.trim()) { lastY = y; height = Math.max(height, item.height); }
  }
  push(Infinity);
  return lines;
}

async function pdfText(blob) {
  const pdf = await openPdf(await blob.arrayBuffer());
  try {
    const pages = [];
    for (let n = 1; n <= Math.min(pdf.numPages, READ_PAGES); n++) pages.push(await pdfLines(await pdf.getPage(n)));
    // Cỡ chữ phổ biến nhất là chữ thân bài; dòng ngắn có cỡ lớn hơn hẳn là tiêu đề.
    const amount = new Map();
    for (const { text, height } of pages.flat()) amount.set(Math.round(height), (amount.get(Math.round(height)) || 0) + text.length);
    const normal = [...amount].sort((x, y) => y[1] - x[1])[0]?.[0] || 0;
    const paragraphs = [];
    for (const lines of pages) {
      let paragraph = '', previous = null;
      const close = () => { if (paragraph) paragraphs.push(paragraph); paragraph = ''; };
      for (const line of lines) {
        const heading = line.height > normal * 1.2 && line.text.length < 120;
        const sameKind = previous && Math.abs(previous.height - line.height) <= line.height * 0.12;
        if (previous && (!sameKind || previous.gap > Math.max(previous.height, line.height) * 1.9 || /^([-•+–]|\d{1,2}[.)])\s/.test(line.text))) close();
        paragraph += paragraph ? ` ${line.text}` : `${heading ? '## ' : ''}${line.text}`;
        previous = line;
      }
      close();
    }
    return paragraphs.map((p) => p.replace(/^[•–+]\s/, '- ').replace(/\s+/g, ' ')).join('\n\n').replace(/^(- .*)\n\n(?=- )/gm, '$1\n').normalize('NFC');
  } finally {
    pdf.destroy();
  }
}

/** Lấy chữ từ Word, PDF hoặc tệp văn bản. */
export async function readText(blob, name) {
  if (/\.(txt|md)$/i.test(name)) return (await blob.text()).normalize('NFC').trim();
  if (isPdf(name)) {
    const text = await pdfText(blob);
    if (!text) throw new StoreError('Tệp PDF này là ảnh chụp nên không có chữ để lấy.', 'khong-chu');
    return text;
  }
  await loadScript('thu-vien/mammoth.min.js');
  try {
    const result = await window.mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }, { convertImage: window.mammoth.images.imgElement(async () => ({ src: '' })) });
    return htmlToText(result.value);
  } catch {
    throw new StoreError('Không đọc được tệp Word này. Hãy lưu lại dạng .docx.', 'word-loi');
  }
}
