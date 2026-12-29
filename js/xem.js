// Trang xem portfolio: công khai, không cần đăng nhập.
import { $, h, icon, sheet, closeLayer, safeUrl, prettyUrl, hostOf, formatSize } from './chung.js';
import { renderText, linkTo } from './van-ban.js';
import { normalize, publicCopy, hasMore, guideOf, palette, contrast, usesLevels, levelOf, LEVELS } from './du-lieu.js';
import { loadPublished, fileUrl, pageUrl } from './kho.js';
import { describeLink } from './lien-ket.js';
import { openZoom } from './phong-to.js';
import { mark } from './bieu-tuong.js';

const PREVIEW = new URLSearchParams(location.search).has('xemthu') && window.parent !== window;
const page = $('#trang');
// index.html là trang của người quản lý. Trang của mỗi người khác là xem?ten-nguoi; mạng xã hội hay gắn thêm đuôi nên phải lọc.
const shared = /\/xem(\.html)?$/.test(location.pathname);
const slug = shared ? location.search.slice(1).split('&').map((part) => part.replace(/^ten=|=$/g, '').toLowerCase()).find((part) => /^[a-z0-9-]{2,40}$/.test(part)) || '' : '';
let siteUrl = pageUrl(slug);
let data;

// --- Hình --------------------------------------------------------------------

const zoomList = (images) => images.map((image) => ({
  full: fileUrl(image), thumb: image.path ? fileUrl(image, { thumb: true }) : '', w: image.w, h: image.h, note: image.note,
}));

function pictureButton(images, index, title, { eager = false, full = false } = {}) {
  const image = images[index];
  return h('button', {
    class: 'the-hinh', type: 'button', 'aria-label': `Phóng to hình: ${image.note || title || 'hình minh họa'}`,
    onclick: () => openZoom(zoomList(images), index),
  },
  h('img', {
    src: fileUrl(image, { thumb: !full }), alt: image.note || '', loading: eager ? 'eager' : 'lazy', decoding: 'async',
    width: image.w || undefined, height: image.h || undefined,
  }),
  h('span', { class: 'kinh' }, icon('phongTo')));
}

// --- Phần đầu: khuôn bế hộp giấy có ảnh chân dung ở mặt trước -------------------

const CUT = 'M56 160V54H60V38Q60 22 76 22H236Q252 22 252 38V54H256V160L260 96Q261 84 273 84H340Q351 84 354 94L366 160H566L578 94Q581 84 592 84H659Q671 84 672 96L676 160V440L672 504Q671 516 659 516H592Q581 516 578 506L566 440V546H562V562Q562 578 546 578H386Q370 578 370 562V546H366V440L354 506Q351 516 340 516H273Q261 516 260 504L256 440H56L24 422V178Z';
const CREASE = 'M56 160V440M256 160V440M366 160V440M566 160V440M56 160H366M566 160H676M256 440H676M60 54H252M370 546H562';
const HANDLING = 'M284 200V176M276 184L284 175L292 184M311 200V176M303 184L311 175L319 184M338 200V176M330 184L338 175L346 184M280 208H342'
  + 'M294 240H328Q328 268 311 270Q294 268 294 240ZM311 270V292M299 293H323'
  + 'M311 322V356Q311 364 304 364Q298 364 298 358M285 342Q287 322 311 322Q335 322 337 342Q328 335 320 342Q311 335 302 342Q294 335 285 342Z';

function dieline(profile) {
  const initials = profile.name.trim().split(/\s+/).map((w) => w[0]).slice(-2).join('').toUpperCase() || 'CV';
  const holder = document.createElement('template');
  holder.innerHTML = `
    <svg class="khuon" viewBox="6 6 690 590" preserveAspectRatio="xMinYMin slice" role="img">
      <path class="bong" d="${CUT}" transform="translate(9 11)"/>
      <path class="bia" d="${CUT}"/>
      <text x="156" y="122" text-anchor="middle" font-size="35">Portfolio</text>
      <g><path d="M32 196h18v22H32z" fill="#00aeef"/><path d="M32 222h18v22H32z" fill="#ec008c"/><path d="M32 248h18v22H32z" fill="#fff200"/><path d="M32 274h18v22H32z" fill="#111"/>
      <path d="M32 300h18v22H32z" fill="#7fd6f7"/><path d="M32 326h18v22H32z" fill="#f57fc5"/><path d="M32 352h18v22H32z" fill="#fff87f"/><path d="M32 378h18v22H32z" fill="#888"/></g>
      <rect class="nen-anh" x="67" y="171" width="178" height="258" fill="#111"/>
      <text class="chu-tat" x="156" y="322" text-anchor="middle" font-size="76"></text>
      <path class="net" d="${HANDLING}"/>
      <g class="chi-rong"><text class="doc" x="0" y="0" text-anchor="middle" font-size="25" transform="translate(630 300) rotate(-90)"></text><g class="o-qr"></g></g>
      <path class="can" d="${CREASE}"/><path class="cat" d="${CUT}"/>
      <path class="dau-cat" d="M8 160H18M8 440H18M56 8V16M256 8V16M366 8V16M566 8V16M676 8V16M682 160H694M682 440H694"/>
    </svg>`;
  const svg = holder.content.querySelector('svg');
  svg.setAttribute('aria-label', `Khuôn bế hộp giấy trải phẳng, ${profile.avatar ? 'ảnh chân dung' : 'chữ viết tắt tên'} ở mặt trước`);
  const mark = svg.querySelector('.chu-tat');
  mark.textContent = initials;
  mark.style.fill = 'var(--nen)';
  const name = svg.querySelector('.doc');
  name.textContent = profile.name;
  if (profile.name.length > 18) name.setAttribute('font-size', String(Math.max(13, 450 / profile.name.length)));
  if (profile.avatar) {
    const picture = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    for (const [key, value] of Object.entries({ href: fileUrl(profile.avatar), x: 67, y: 171, width: 178, height: 258, preserveAspectRatio: 'xMidYMin slice' })) picture.setAttribute(key, value);
    mark.replaceWith(picture);
  }
  import('./ma-qr.js').then(({ qrElement }) => {
    const qr = qrElement(siteUrl);
    for (const [key, value] of Object.entries({ x: 386, y: 206, width: 160, height: 160 })) qr.setAttribute(key, value);
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    for (const [key, value] of Object.entries({ x: 466, y: 388, 'text-anchor': 'middle', 'font-size': 13 })) label.setAttribute(key, value);
    label.textContent = 'Quét để mở trang này';
    svg.querySelector('.o-qr').append(qr, label);
  });
  const alt = `Ảnh chân dung ${profile.name}`.trim();
  return profile.avatar
    ? h('button', { class: 'khuon-khung khuon-nut the-hinh-khuon', type: 'button', 'aria-label': `Phóng to ${alt.toLowerCase()}`, onclick: () => openZoom(zoomList([{ ...profile.avatar, note: alt }])) }, svg)
    : h('div', { class: 'khuon-khung' }, svg);
}

const contactList = (profile) => [
  profile.phone.trim() && { icon: 'goi', label: 'Gọi điện', text: profile.phone, href: `tel:${profile.phone.replace(/[^\d+]/g, '')}` },
  profile.email.trim() && { icon: 'thu', label: 'Gửi email', text: profile.email, href: `mailto:${profile.email.trim()}` },
  ...profile.links.map((l) => ({ icon: 'ngoai', mark: l.icon, label: l.label || hostOf(safeUrl(l.url)), text: l.label || prettyUrl(safeUrl(l.url)), href: safeUrl(l.url) })),
].filter(Boolean);

function renderHero({ profile }) {
  const contacts = contactList(profile);
  const facts = [...profile.facts.map((f) => [f.label, f.value]), profile.place.trim() && ['Khu vực', profile.place]].filter(Boolean);
  return h('header', { class: 'dau' }, h('div', { class: 'khung' },
    h('div', { class: 'dau-a' },
      h('h1', { class: 'ten' }, profile.name || 'Portfolio'),
      profile.headline && h('p', { class: 'nghe' }, profile.headline)),
    dieline(profile),
    h('div', { class: 'dau-b' },
      profile.intro.trim() && h('div', { class: 'gioi-thieu van-ban' }, renderText(profile.intro)),
      (profile.cv || contacts.length > 0) && h('div', { class: 'lien-he' },
        profile.cv && h('a', { class: 'nut', href: fileUrl(profile.cv, { download: true }) }, icon('tai'), 'Tải CV'),
        contacts.map((c) => {
          const link = linkTo(c.href, mark(c.mark, c.icon), c.label);
          link.className = `nut ${profile.cv ? 'nut-vien' : ''}`;
          return link;
        })),
      facts.length > 0 && h('dl', { class: 'thong-tin' }, facts.map(([label, value]) => [h('dt', {}, label), h('dd', {}, value)])))));
}

// --- Các mục -------------------------------------------------------------------

function countText(item) {
  const videos = item.links.filter((l) => ['video', 'media'].includes(describeLink(l.url).kind)).length;
  return [
    item.images.length > 1 && `${item.images.length} hình`,
    videos && `${videos} video`,
    item.files.length && `${item.files.length} tệp`,
    item.links.length - videos > 0 && `${item.links.length - videos} link`,
  ].filter(Boolean).join(', ');
}

const eyeButton = (section, item) => hasMore(item) && h('button', {
  class: 'nut mat', type: 'button', 'aria-label': `Xem toàn văn: ${item.title || section.title}`, title: 'Xem toàn văn',
  onclick: () => openDetail(section, item),
}, icon('mat'), h('span', {}, 'Xem'));

/** Biểu tượng riêng của một nội dung, ví dụ logo phần mềm. Không chọn thì không hiện gì. */
const itemMark = (item) => item.icon && h('span', { class: 'o-bt', 'aria-hidden': 'true' }, mark(item.icon));

/** Mức thành thạo hiện thành thang năm nấc, đậm dần như thang tầng thứ trên tờ in. Các mục khác hiện chữ thường. */
function whenLine(section, item) {
  if (!item.when) return null;
  const level = usesLevels(section) && levelOf(item.when);
  if (!level) return h('p', { class: 'luc' }, item.when);
  return h('p', { class: 'luc muc-do' },
    h('span', { class: 'nac', role: 'img', 'aria-label': `Mức ${level} trên ${LEVELS.length}` }, LEVELS.map((_, i) => h('i', { class: i < level ? 'co' : '' }))),
    item.when);
}

function renderCard(section, item) {
  return h('article', { class: 'the', dataset: { noi: item.id } },
    item.images.length > 0 && pictureButton(item.images, 0, item.title),
    h('div', { class: 'the-chu' },
      whenLine(section, item),
      (item.title || item.icon) && h('div', { class: 'the-ten' }, itemMark(item), item.title && h('h3', {}, item.title)),
      item.caption && h('p', { class: 'chu-thich' }, item.caption),
      hasMore(item) && h('div', { class: 'the-cuoi' }, eyeButton(section, item), h('span', { class: 'dem' }, countText(item)))));
}

function renderRow(section, item) {
  const when = whenLine(section, item);
  const title = item.title && h('h3', {}, item.title);
  return h('article', { class: 'dong', dataset: { noi: item.id } },
    itemMark(item),
    h('div', { class: 'dong-chu' },
      section.layout === 'moc' ? [when, title] : [title, when],
      item.caption && h('p', { class: 'chu-thich' }, item.caption)),
    item.images.length > 0 && pictureButton(item.images, 0, item.title),
    eyeButton(section, item));
}

function renderSection(section) {
  const cards = section.layout === 'the';
  const list = h('div', { class: cards ? `luoi ${section.items.length === 1 ? 'luoi-mot' : ''}` : `ds ${section.layout === 'moc' ? 'moc' : ''}` },
    section.items.map((item) => (cards ? renderCard : renderRow)(section, item)));
  return h('section', { class: 'muc', id: `muc-${section.id}`, 'aria-labelledby': `ten-${section.id}` },
    h('div', { class: 'khung' },
      h('div', { class: 'muc-dau' },
        h('span', { class: 'o-bt', 'aria-hidden': 'true' }, mark(section.icon, guideOf(section.id).icon)),
        h('h2', { id: `ten-${section.id}` }, section.title),
        h('button', { class: 'nut-pdf', type: 'button', 'aria-label': `Tải PDF mục ${section.title}`, onclick: () => pdfDialog(section.id) }, icon('tai'), 'PDF')),
      list));
}

const pdfDialog = async (only) => (await import('./pdf.js')).openPdfDialog(data, { only, site: siteUrl });

function renderNav(sections) {
  const goTo = (event, id) => {
    event.preventDefault();
    document.getElementById(id).scrollIntoView();
    history.replaceState(history.state, '', `#${id}`);
  };
  return h('nav', { class: 'muc-luc', 'aria-label': 'Các mục' }, h('div', { class: 'khung' },
    h('div', { class: 'muc-luc-ds' }, sections.map((s) => h('a', { href: `#muc-${s.id}`, onclick: (e) => goTo(e, `muc-${s.id}`) }, s.title)),
      h('a', { href: '#lien-he', onclick: (e) => goTo(e, 'lien-he') }, 'Liên hệ')),
    h('button', { class: 'nut', type: 'button', 'aria-label': 'Tải PDF', onclick: () => pdfDialog() }, icon('tai'), h('span', {}, 'Tải PDF'))));
}

/** Tô đậm mục đang đọc trên thanh mục lục và cuộn thanh ngang tới mục đó. */
function followScroll() {
  const strip = $('.muc-luc-ds');
  const links = [...strip.querySelectorAll('a')];
  links.forEach((a) => a.removeAttribute('aria-current'));
  const targets = links.map((a) => document.getElementById(a.hash.slice(1)));
  let active = null;
  let queued = false;
  const update = () => {
    queued = false;
    const line = 120;
    let current = null;
    targets.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) current = links[i]; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = links.at(-1);
    if (current === active) return;
    active?.removeAttribute('aria-current');
    active = current;
    if (!active) { strip.scrollTo({ left: 0 }); return; }
    active.setAttribute('aria-current', 'true');
    strip.scrollTo({ left: active.offsetLeft - strip.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' });
  };
  followScroll.stop?.();
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  followScroll.stop = () => window.removeEventListener('scroll', onScroll);
  update();
}

function renderFooter({ profile }) {
  const qr = h('div', { class: 'ma-qr' });
  import('./ma-qr.js').then(({ qrElement }) => qr.append(qrElement(siteUrl), h('p', {}, 'Quét mã để mở portfolio này trên điện thoại.')));
  return h('footer', { class: 'cuoi', id: 'lien-he' }, h('div', { class: 'khung' },
    h('div', {},
      h('h2', {}, 'Liên hệ'),
      h('ul', {}, contactList(profile).map((c) => h('li', {}, linkTo(c.href, mark(c.mark, c.icon), h('span', {}, c.text)))),
        profile.place.trim() && h('li', {}, h('a', {}, icon('viTri'), profile.place)))),
    qr));
}

// --- Khung toàn văn ---------------------------------------------------------------

function renderVideo(link) {
  const info = describeLink(link.url);
  if (info.kind === 'media') return h('div', { class: 'phim' }, h('video', { src: info.url, controls: true, playsinline: true, preload: 'metadata' }));
  const box = h('button', { class: 'phim', type: 'button', 'aria-label': `Mở ${link.label || 'video'}` },
    h('span', { class: 'phim-nut' }, icon(info.drive ? 'mat' : 'phim'), link.label || (info.drive ? 'Xem tệp trên Drive' : 'Phát video')));
  if (info.cover) box.style.backgroundImage = `url("${info.cover}")`;
  box.addEventListener('click', () => {
    const frame = h('div', { class: 'phim' }, h('iframe', { src: info.embed, title: link.label || 'Video', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true }));
    if (info.drive) frame.style.aspectRatio = '4 / 5';
    box.replaceWith(frame);
  });
  return box;
}

const OPENABLE = /^(pdf|png|jpe?g|webp|gif|mp4|webm|txt|mp3)$/i;

function renderFile(file) {
  const open = OPENABLE.test(file.type);
  return h('div', { class: 'kem-dong' }, icon('tep'),
    h('span', {}, file.name, file.size > 0 && h('small', {}, formatSize(file.size))),
    open && h('a', { class: 'nut nut-vien', href: fileUrl(file), target: '_blank', rel: 'noopener' }, 'Mở'),
    h('a', { class: `nut ${open ? 'nut-tron-tai' : ''}`, href: fileUrl(file, { download: true }), 'aria-label': `Tải ${file.name}` }, icon('tai'), !open && 'Tải'));
}

function detailBody(section, item) {
  const links = item.links.map((l) => ({ ...l, info: describeLink(l.url) }));
  const embeds = links.filter((l) => ['video', 'media'].includes(l.info.kind));
  const plain = links.filter((l) => !['video', 'media'].includes(l.info.kind));
  return [
    whenLine(section, item),
    item.caption && h('p', { class: 'dan' }, item.caption),
    item.images.length > 0 && h('div', { class: 'bo-hinh' }, item.images.map((image, i) => h('figure', {},
      pictureButton(item.images, i, item.title, { eager: i === 0, full: i === 0 }),
      image.note && h('figcaption', {}, image.note)))),
    embeds.map(renderVideo),
    item.body.trim() && h('div', { class: 'van-ban' }, renderText(item.body)),
    (item.files.length > 0 || plain.length > 0) && h('div', { class: 'kem' },
      h('h3', {}, 'Đính kèm'),
      item.files.map(renderFile),
      plain.map((l) => {
        const row = linkTo(l.info.url, icon('link'), h('span', {}, l.label || prettyUrl(l.info.url), l.label && h('small', {}, hostOf(l.info.url))), icon('ngoai'));
        row.className = 'kem-dong';
        return row;
      })),
  ];
}

let detail = null; // khung toàn văn đang mở: { id, refresh, close }

function openDetail(section, first, quiet = false) {
  let items = section.items.filter(hasMore);
  const footer = h('div', { class: 'chuyen' });
  const layer = sheet({
    title: first.title || section.title, className: 'chi-tiet', hash: `xem-${first.id}`,
    body: '', footer: items.length > 1 && footer, quiet, onClose: () => { detail = null; },
  });
  const show = (item) => {
    const index = items.indexOf(item);
    const same = detail?.id === item.id;
    const old = [...layer.body.children];
    $('.tam-dau h2', layer.dialog).textContent = item.title || section.title;
    layer.body.replaceChildren(...detailBody(section, item).flat().filter(Boolean));
    if (same) keepPictures(old, layer.body);
    else layer.body.scrollTop = 0;
    detail = { id: item.id, refresh, close: () => closeLayer(layer) };
    history.replaceState(history.state, '', `#xem-${item.id}`);
    const step = (to, name, label) => (items[to]
      ? h('button', { class: 'nut nut-vien', type: 'button', 'aria-label': `${label}: ${items[to].title}`, onclick: () => show(items[to]) },
        name === 'trai' && icon('trai'), h('span', {}, label), name === 'phai' && icon('phai'))
      : h('span'));
    footer.replaceChildren(step(index - 1, 'trai', 'Trước'), step(index + 1, 'phai', 'Sau'));
  };
  /** Trang tạo vừa đổi nội dung: vẽ lại tại chỗ và cuộn tới đoạn vừa đổi. */
  const refresh = (nextSection, item) => {
    section = nextSection;
    items = section.items.filter(hasMore);
    const words = () => [...layer.body.querySelectorAll('.van-ban > *, .kem-dong, .phim, figure')];
    const before = words().map((el) => el.textContent);
    const top = layer.body.scrollTop;
    show(item);
    layer.body.scrollTop = top;
    const after = words();
    const changed = after.find((el, i) => el.textContent !== before[i]) || (after.length < before.length && after.at(-1));
    if (changed) changed.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  show(first);
}

function openFromAddress() {
  const id = location.hash.slice(1);
  if (id.startsWith('xem-')) {
    for (const section of data.sections) {
      const item = section.items.find((it) => `xem-${it.id}` === id);
      if (!item) continue;
      history.replaceState(null, '', location.pathname + location.search);
      document.getElementById(`muc-${section.id}`).scrollIntoView({ behavior: 'instant' });
      if (hasMore(item)) openDetail(section, item);
      return;
    }
  } else if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
}

// --- Vẽ trang ----------------------------------------------------------------------

function applyTheme(theme) {
  const { bg, text, btn, btnText } = palette(theme);
  const root = document.documentElement;
  for (const [name, value] of Object.entries({ '--nen': bg, '--chu': text, '--nut': btn, '--chu-nut': btnText })) root.style.setProperty(name, value);
  root.classList.toggle('nen-sang', contrast(bg, '#ffffff') < 1.15); // nền gần trắng: thẻ trắng cần viền
  root.classList.toggle('nut-chim', contrast(bg, btn) < 1.4); // nút gần trùng màu nền: nút cần viền
  $('meta[name=theme-color]').content = bg;
}

/** Dùng lại các thẻ <img> đã tải để hình không chớp khi vẽ lại. */
function keepPictures(oldNodes, fresh) {
  const loaded = new Map(oldNodes.flatMap((node) => [...(node.querySelectorAll?.('img') || [])]).map((img) => [img.getAttribute('src'), img]));
  fresh.querySelectorAll('img').forEach((img) => {
    const old = loaded.get(img.getAttribute('src'));
    if (!old) return;
    loaded.delete(img.getAttribute('src'));
    for (const { name, value } of img.attributes) old.setAttribute(name, value);
    img.replaceWith(old);
  });
}

const blocks = new Map();
/** Một khối của trang: nội dung không đổi thì giữ nguyên khối cũ. */
function block(key, content, build) {
  const print = JSON.stringify(content);
  const old = blocks.get(key);
  if (old?.print === print) return old.el;
  const el = build();
  if (old) keepPictures([old.el], el);
  blocks.set(key, { print, el });
  return el;
}

/** Đặt đúng các khối vào khung, không động tới khối đã nằm đúng chỗ. */
function place(parent, children) {
  children.forEach((child, i) => { if (parent.children[i] !== child) parent.insertBefore(child, parent.children[i] || null); });
  while (parent.children.length > children.length) parent.lastElementChild.remove();
}

function render(raw) {
  data = publicCopy(normalize(raw));
  applyTheme(data.theme);
  const { profile, sections } = data;
  if (profile.name) document.title = [profile.name, profile.headline || 'Portfolio ngành In'].join(' | ');
  const main = block('than', '', () => h('main'));
  place(main, sections.map((section) => block(`muc-${section.id}`, section, () => renderSection(section))));
  place(page, [
    block('thang-mau', '', () => h('div', { class: 'thang-mau', 'aria-hidden': 'true' }, ['#00aeef', '#ec008c', '#fff200', '#111111', '#7fd6f7', '#f57fc5', '#fff87f', '#8a8a8a', '#00aeef', '#ec008c', '#fff200', '#111111'].map((c) => h('i', { style: { background: c } })))),
    block('dau', [profile, siteUrl], () => renderHero(data)),
    block('muc-luc', sections.map((s) => [s.id, s.title]), () => renderNav(sections)),
    main,
    block('cuoi', [profile, siteUrl], () => renderFooter(data)),
  ]);
  followScroll();
}

const findItem = (id) => {
  for (const section of data.sections) {
    const item = section.items.find((it) => it.id === id);
    if (item) return { section, item };
  }
  return null;
};

// --- Khung xem kế bên của trang tạo ---------------------------------------------------

let looking = {}; // chỗ đang soạn: { part, section, item, full }

/** Viền chỗ đang soạn, cuộn tới đó (một lần cho mỗi lần đổi chỗ) và mở toàn văn khi đang soạn phần nằm sau con mắt. */
/** Cuộn trong trang này thôi: scrollIntoView sẽ kéo theo cả trang tạo ở ngoài khung. */
function bring(target, center) {
  const box = target.getBoundingClientRect();
  const bar = $('.muc-luc')?.offsetHeight || 0;
  const spare = window.innerHeight - bar - box.height;
  const above = center && spare > 0 ? bar + spare / 2 : bar + (center ? 12 : -1);
  window.scrollTo({ top: box.top + window.scrollY - above, behavior: 'instant' });
}

function follow() {
  document.querySelectorAll('.dang-soan').forEach((el) => el.classList.remove('dang-soan'));
  const found = looking.item && findItem(looking.item);
  const card = found && $(`[data-noi="${CSS.escape(looking.item)}"]`);
  card?.classList.add('dang-soan');
  if (found && looking.full && hasMore(found.item)) {
    if (detail?.id === looking.item) detail.refresh(found.section, found.item);
    else if (!looking.closed) { detail?.close(); openDetail(found.section, found.item, true); }
    looking.closed = true; // người dùng tự đóng thì để yên, đến lần đổi chỗ sau
  } else if (detail && looking.item) { detail.close(); looking.closed = false; }
  const part = { 'gioi-thieu': '.gioi-thieu', 'lien-he': '.dau .lien-he' }[looking.part];
  const target = card || (looking.section && document.getElementById(`muc-${looking.section}`)) || (part ? $(part) || $('.dau-b') : null);
  if (looking.done || (looking.item && !card)) return; // nội dung mới chưa có gì để hiện: đợi lần vẽ sau
  looking.done = true;
  if (target) bring(target, Boolean(card || part));
  else if (looking.part === 'anh') window.scrollTo({ top: 0, behavior: 'instant' });
}

function startPreview() {
  // Trang tạo gửi bản đang soạn sang để xem trước; bản đó không được tải từ mạng về đây.
  window.addEventListener('message', ({ origin, source, data: message }) => {
    if (origin !== location.origin || source !== window.parent || message?.type !== 'xem-thu') return;
    if (message.site) siteUrl = message.site;
    if (message.look) {
      if (detail && detail.id !== message.look.item) detail.close();
      looking = { ...message.look };
    }
    if (message.data) render(message.data);
    if (data) follow();
  });
  window.parent.postMessage({ type: 'xem-thu-san-sang' }, location.origin);
}

// --- Khởi động ---------------------------------------------------------------------

function showMessage(title, text, retry) {
  page.replaceChildren(h('main', { class: 'trang-thai' }, h('h1', {}, title), h('p', {}, text),
    retry && h('button', { class: 'nut', type: 'button', onclick: retry }, 'Thử lại')));
}

async function start() {
  if (shared && !slug) return showMessage('Link này còn thiếu', 'Link xem portfolio có tên người ở cuối. Hỏi lại người gửi hoặc quét lại mã QR.');
  try {
    const found = await loadPublished(slug);
    if (!found) return showMessage('Không có portfolio ở địa chỉ này', 'Kiểm tra lại link hoặc quét lại mã QR. Có thể chủ trang vừa đổi địa chỉ.');
    if (found.an) return showMessage(shared ? 'Portfolio đang tạm ẩn' : document.title.split(' | ')[0], 'Portfolio đang được cập nhật. Mời quay lại sau.');
    page.replaceChildren();
    render(found.data);
    openFromAddress();
  } catch (error) {
    console.error(error);
    showMessage('Chưa mở được portfolio', 'Kiểm tra kết nối mạng rồi thử lại.', start);
  }
}

if (PREVIEW) startPreview();
else start();
