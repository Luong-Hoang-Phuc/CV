import { safeUrl, hostOf } from './chung.js';

/** Nhận dạng link để biết cách hiển thị: video nhúng, hình trực tiếp hay link thường. */
export function describeLink(raw) {
  const url = safeUrl(raw);
  if (!url.startsWith('http')) return { kind: 'link', url };
  const u = new URL(url);
  const host = u.hostname.replace(/^(www|m)\./, '');
  const youtube = host === 'youtu.be' ? u.pathname.slice(1)
    : /^(youtube|youtube-nocookie)\.com$/.test(host) ? u.searchParams.get('v') || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] : '';
  if (/^[\w-]{11}$/.test(youtube || '')) {
    return { kind: 'video', url, embed: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&rel=0`, cover: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg` };
  }
  const vimeo = host === 'vimeo.com' && u.pathname.match(/^\/(\d+)/)?.[1];
  if (vimeo) return { kind: 'video', url, embed: `https://player.vimeo.com/video/${vimeo}?autoplay=1` };
  const drive = host === 'drive.google.com' && (u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || u.searchParams.get('id'));
  if (drive) return { kind: 'video', url, embed: `https://drive.google.com/file/d/${drive}/preview`, drive: true };
  if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) return { kind: 'media', url };
  if (/\.(jpe?g|png|webp|gif|avif)$/i.test(u.pathname)) return { kind: 'image', url };
  return { kind: 'link', url, host: hostOf(url) };
}
