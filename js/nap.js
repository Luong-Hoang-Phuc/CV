// Nạp nội dung từ hình, tệp, link và chữ: nén hình, lấy chữ từ Word/PDF, nhận dạng link.
import { loadScript, slug } from './chung.js';
import { htmlToText } from './van-ban.js';
import { StoreError, MAX_FILE } from './kho.js';

const FULL = 2400; // cạnh dài của hình để phóng to
const THUMB = 900; // cạnh dài của hình trên thẻ

export const isImage = (file) => /^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.type) || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.name);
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
  const path = `${name}.${ext(fullBlob)}`;
  const thumb = `${name}-nho.${ext(smallBlob)}`;
  await Promise.all([store.upload(path, fullBlob, onProgress), store.upload(thumb, smallBlob)]);
  return { id: name.slice(0, 8), path, thumb, w: full.width, h: full.height, note };
}

/** Nén và lưu một hình. Hình được vẽ lại nên thông tin vị trí chụp (GPS) trong ảnh gốc bị bỏ. */
export async function storeImage(store, file, onProgress) {
  const bitmap = await decode(file);
  try {
    return await storeCanvas(store, bitmap, bitmap.width, bitmap.height, '', onProgress);
  } finally {
    bitmap.close?.();
  }
}

export async function storeFile(store, file, onProgress) {
  if (file.size > MAX_FILE) {
    throw new StoreError(`"${file.name}" lớn hơn 50 MB. Hãy đưa lên Google Drive rồi dán link vào đây.`, 'qua-lon');
  }
  const folder = crypto.randomUUID();
  const ext = extension(file.name) || 'bin';
  // Không cho kho trả về trang HTML hay SVG chạy được mã.
  const blob = /^(html?|svg|xml|xhtml|js|mjs)$/.test(ext) ? new Blob([file], { type: 'application/octet-stream' }) : file;
  const path = `${folder}/${slug(baseName(file.name))}.${ext}`;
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
