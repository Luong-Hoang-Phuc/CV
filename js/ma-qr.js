// Mã QR dạng nét vẽ (SVG), in lớn bao nhiêu cũng không vỡ.
import qrcode from '../thu-vien/qrcode.js';

const QUIET = 4; // vùng trắng quanh mã, tính bằng số ô

export function qrMatrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  let d = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!qr.isDark(row, col)) continue;
      let run = 1;
      while (col + run < count && qr.isDark(row, col + run)) run++;
      d += `M${col + QUIET} ${row + QUIET}h${run}v1h-${run}z`;
      col += run - 1;
    }
  }
  return { size: count + QUIET * 2, d };
}

export function qrSvgText(text) {
  const { size, d } = qrMatrix(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 10}" height="${size * 10}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

const NS = 'http://www.w3.org/2000/svg';
export function qrElement(text, label = 'Mã QR mở trang này') {
  const { size, d } = qrMatrix(text);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

/** Ảnh PNG của mã QR, mỗi ô là số điểm ảnh nguyên để cạnh luôn sắc. */
export async function qrPng(text, pixels = 1200) {
  const { size, d } = qrMatrix(text);
  const unit = Math.ceil(pixels / size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * unit;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(unit, unit);
  context.fillStyle = '#000';
  context.fill(new Path2D(d));
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
