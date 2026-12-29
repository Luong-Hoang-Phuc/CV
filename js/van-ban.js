// Chữ có định dạng đơn giản, dùng chung cho trang xem, trang tạo và tệp PDF:
//   ## Tiêu đề nhỏ     - gạch đầu dòng     1. đánh số     **đậm**     *nghiêng*     [chữ](link)
import { h, safeUrl, prettyUrl } from './chung.js';

const INLINE = /\*\*(.+?)\*\*|\*(?!\s)([^*\n]+?)\*(?![\w*])|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}])|([^\s<>"'@:/]+@[^\s<>"'@]+\.[a-zA-Z]{2,})/gu;

/** Tách một dòng thành các đoạn { text, bold, italic, href }. */
export function parseInline(line, base = {}) {
  const runs = [];
  let last = 0;
  let from = 0;
  const push = (text, extra) => { if (text) runs.push({ ...base, ...extra, text }); };
  for (;;) {
    INLINE.lastIndex = from;
    const m = INLINE.exec(line);
    if (!m) break;
    // Dấu * dính sau chữ (ΔE*00, L*a*b*) không phải chữ nghiêng.
    if (m[2] && /[\w*]/.test(line[m.index - 1] || '')) { from = m.index + 1; continue; }
    push(line.slice(last, m.index));
    last = m.index + m[0].length;
    from = last;
    if (m[1]) runs.push(...parseInline(m[1], { ...base, bold: true }));
    else if (m[2]) runs.push(...parseInline(m[2], { ...base, italic: true }));
    else if (m[3]) {
      const href = safeUrl(m[4]);
      push(href ? m[3] : m[0], href ? { href } : {});
    } else if (m[5]) push(prettyUrl(m[5]), { href: safeUrl(m[5]) });
    else push(m[6], { href: safeUrl(m[6]) });
  }
  push(line.slice(last));
  return runs;
}

/** Tách toàn văn thành các khối: { type: 'h' | 'p' | 'ul' | 'ol', ... }. */
export function parseText(source) {
  const blocks = [];
  let current = null;
  const lines = String(source || '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { current = null; continue; }
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    const bullet = line.match(/^[-*•–+]\s+(.+)$/);
    const number = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
    if (heading) {
      blocks.push({ type: 'h', runs: parseInline(heading[1]) });
      current = null;
    } else if (bullet) {
      if (current?.type !== 'ul') blocks.push(current = { type: 'ul', items: [] });
      current.items.push(parseInline(bullet[1]));
    } else if (number) {
      if (current?.type !== 'ol') blocks.push(current = { type: 'ol', start: Number(number[1]), items: [] });
      current.items.push(parseInline(number[2]));
    } else if (current?.type === 'p') {
      current.lines.push(parseInline(line));
    } else {
      blocks.push(current = { type: 'p', lines: [parseInline(line)] });
    }
  }
  return blocks;
}

export const plainText = (source) => parseText(source)
  .flatMap((b) => (b.type === 'h' ? [b.runs] : b.lines || b.items))
  .map((runs) => runs.map((r) => r.text).join('')).join(' ');

function renderRuns(runs) {
  return runs.map((run) => {
    let node = document.createTextNode(run.text);
    if (run.italic) node = h('em', {}, node);
    if (run.bold) node = h('strong', {}, node);
    if (run.href) node = linkTo(run.href, node);
    return node;
  });
}

export function linkTo(href, ...children) {
  const web = href.startsWith('http');
  return h('a', { href, target: web && '_blank', rel: web && 'noopener noreferrer' }, ...children);
}

export function renderText(source) {
  return parseText(source).map((block) => {
    if (block.type === 'h') return h('h3', {}, renderRuns(block.runs));
    if (block.type === 'p') {
      return h('p', {}, block.lines.map((runs, i) => [i > 0 && h('br'), renderRuns(runs)]));
    }
    return h(block.type, { start: block.type === 'ol' && block.start !== 1 && block.start },
      block.items.map((runs) => h('li', {}, renderRuns(runs))));
  });
}

/** Đổi nội dung HTML (dán từ Word, Google Docs, tệp .docx, dữ liệu trang cũ) về dạng chữ ở trên. */
export function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,head,meta,title,template').forEach((el) => el.remove());
  const isBold = (el) => /^(B|STRONG)$/.test(el.tagName) ? !/font-weight:\s*(normal|400)/.test(el.getAttribute('style') || '')
    : /font-weight:\s*(bold|[6-9]00)/.test(el.getAttribute('style') || '');

  const wrap = (text, mark) => {
    const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return m[2] && !m[2].includes('\n') ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : text;
  };
  const inline = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.data.replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.tagName === 'BR') return '\n';
    if (node.tagName === 'IMG') return '';
    const text = Array.from(node.childNodes, inline).join('');
    if (node.tagName === 'A') {
      const href = safeUrl(node.getAttribute('href'));
      const label = text.trim();
      if (!href || !label) return text;
      return prettyUrl(href) === label || href === label ? href : `[${label.replace(/[[\]\n]/g, ' ')}](${href})`;
    }
    if (isBold(node) && !text.includes('**')) return wrap(text, '**');
    if (/^(I|EM)$/.test(node.tagName) && !text.includes('*')) return wrap(text, '*');
    return text;
  };

  const out = [];
  const BLOCK = 'P,DIV,H1,H2,H3,H4,H5,H6,UL,OL,LI,TABLE,TR,SECTION,ARTICLE,BLOCKQUOTE,HEADER,FOOTER,FIGURE,MAIN,BODY';
  const isBlock = (node) => node.nodeType === Node.ELEMENT_NODE && node.matches(BLOCK);
  const walk = (parent, listMark = '') => {
    let buffer = '';
    const flush = () => {
      const text = buffer.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
      if (text) out.push(listMark ? `${listMark}${text.replace(/\n+/g, ' ')}` : text);
      buffer = '';
    };
    for (const node of parent.childNodes) {
      if (!isBlock(node) && !(node.nodeType === Node.ELEMENT_NODE && node.querySelector(BLOCK))) {
        buffer += inline(node);
        continue;
      }
      flush();
      if (/^H[1-6]$/.test(node.tagName)) {
        const text = inline(node).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
        if (text) out.push(`## ${text}`);
      } else if (node.tagName === 'UL' || node.tagName === 'OL') {
        let n = Number(node.getAttribute('start')) || 1;
        for (const li of node.children) walk(li, node.tagName === 'OL' ? `${n++}. ` : '- ');
      } else if (node.tagName === 'TR') {
        const cells = Array.from(node.cells, (c) => inline(c).replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (cells.length) out.push(`- ${cells.join(' | ')}`);
      } else walk(node, listMark);
    }
    flush();
  };
  walk(doc.body);

  // Các dòng cùng một danh sách đứng sát nhau, còn lại cách nhau một dòng trống.
  const isItem = (t) => /^(- |\d+\. )/.test(t);
  return out.reduce((all, line, i) => all + (i ? (isItem(line) && isItem(out[i - 1]) ? '\n' : '\n\n') : '') + line, '').normalize('NFC');
}
