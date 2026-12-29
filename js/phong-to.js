// Xem hình phóng to: chụm hai ngón, chạm hai lần, lăn chuột, kéo để di chuyển, vuốt để đổi hình.
import { h, icon, openLayer, closeLayer } from './chung.js';

export function openZoom(images, start = 0) {
  let index = start;
  let scale = 1, x = 0, y = 0;
  const pointers = new Map();
  let gesture = null, lastTap = null;

  const img = h('img', { alt: '', draggable: 'false' });
  const stage = h('div', { class: 'pt-san' }, img);
  const count = h('span', { class: 'pt-dem', 'aria-live': 'polite' });
  const note = h('p', { class: 'pt-chu' });
  const button = (name, label, onclick, cls = '') => h('button', { class: `nut-tron ${cls}`, type: 'button', 'aria-label': label, title: label, onclick }, icon(name));
  const prev = button('trai', 'Hình trước', () => show(index - 1), 'pt-truoc');
  const next = button('phai', 'Hình sau', () => show(index + 1), 'pt-sau');
  const dialog = h('dialog', { class: 'pt', 'aria-label': 'Xem hình phóng to' },
    stage, prev, next, note,
    h('div', { class: 'pt-thanh' }, count,
      button('tru', 'Thu nhỏ', () => zoomAt(scale / 1.6, 0, 0, true)),
      button('cong', 'Phóng to', () => zoomAt(scale * 1.6, 0, 0, true)),
      button('dong', 'Đóng', () => closeLayer(layer))));

  const maxScale = () => Math.min(10, Math.max(4, ((images[index].w || 0) / (img.offsetWidth || 1)) * 2));

  function apply(smooth = false) {
    img.style.transition = smooth ? 'transform .2s ease-out' : 'none';
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    stage.classList.toggle('dang-phong', scale > 1.01);
  }

  function clamp() {
    const limitX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const limitY = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    x = Math.min(limitX, Math.max(-limitX, x));
    y = Math.min(limitY, Math.max(-limitY, y));
  }

  /** Đổi độ phóng mà giữ nguyên điểm (px, py), tính từ giữa khung. */
  function zoomAt(target, px, py, smooth) {
    const nextScale = Math.min(maxScale(), Math.max(1, target));
    x = px - (px - x) * (nextScale / scale);
    y = py - (py - y) * (nextScale / scale);
    scale = nextScale;
    clamp();
    apply(smooth);
  }

  function show(i) {
    if (i < 0 || i >= images.length) { x = 0; y = 0; apply(true); return; }
    index = i;
    const image = images[index];
    scale = 1; x = 0; y = 0;
    apply();
    img.alt = image.note || '';
    if (image.w && image.h) { img.width = image.w; img.height = image.h; } else { img.removeAttribute('width'); img.removeAttribute('height'); }
    img.src = image.thumb || image.full;
    if (image.thumb && image.thumb !== image.full) {
      const full = new Image();
      full.onload = () => { if (images[index] === image) img.src = image.full; };
      full.src = image.full;
    }
    count.textContent = images.length > 1 ? `${index + 1} / ${images.length}` : '';
    note.textContent = image.note || '';
    note.hidden = !image.note;
    prev.hidden = index === 0;
    next.hidden = index === images.length - 1;
    [images[index + 1], images[index - 1]].forEach((near) => { if (near) new Image().src = near.full; });
  }

  const local = (e) => {
    const box = stage.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  stage.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) gesture = { type: 'pinch', ...pinch(), scale };
    else if (pointers.size === 1) gesture = { type: 'drag', from: local(e), x, y, moved: false, touch: e.pointerType !== 'mouse' };
  });

  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, local(e));
    if (gesture.type === 'pinch' && pointers.size === 2) {
      const now = pinch();
      x += now.x - gesture.x;
      y += now.y - gesture.y;
      zoomAt(gesture.scale * (now.distance / gesture.distance), now.x, now.y);
      gesture.x = now.x; gesture.y = now.y;
      return;
    }
    if (gesture.type !== 'drag') return;
    const now = local(e);
    const dx = now.x - gesture.from.x, dy = now.y - gesture.from.y;
    if (Math.hypot(dx, dy) > 8) gesture.moved = true;
    x = gesture.x + dx;
    y = gesture.y + dy;
    if (scale > 1.01) clamp();
    else if (Math.abs(dx) > Math.abs(dy)) y = 0;
    else { x = 0; y = Math.max(0, y); }
    apply();
  });

  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    const ended = gesture;
    if (pointers.size === 1) {
      const [rest] = pointers.values();
      gesture = { type: 'drag', from: rest, x, y, moved: true };
      return;
    }
    gesture = null;
    if (ended?.type !== 'drag') return;
    if (!ended.moved && e.type === 'pointerup') {
      const tap = { time: e.timeStamp, ...local(e) };
      if (lastTap && tap.time - lastTap.time < 320 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
        lastTap = null;
        zoomAt(scale > 1.01 ? 1 : 2.6, tap.x, tap.y, true);
      } else lastTap = tap;
      return;
    }
    if (scale > 1.01) return;
    if (x < -60) show(index + 1);
    else if (x > 60) show(index - 1);
    else if (y > 110) closeLayer(layer);
    else { x = 0; y = 0; apply(true); }
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const at = local(e);
    zoomAt(scale * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)), at.x, at.y);
  }, { passive: false });

  dialog.addEventListener('keydown', (e) => {
    const action = {
      ArrowLeft: () => show(index - 1), ArrowRight: () => show(index + 1),
      '+': () => zoomAt(scale * 1.6, 0, 0, true), '=': () => zoomAt(scale * 1.6, 0, 0, true),
      '-': () => zoomAt(scale / 1.6, 0, 0, true), 0: () => zoomAt(1, 0, 0, true),
    }[e.key];
    if (action) { e.preventDefault(); action(); }
  });
  const onResize = () => { clamp(); apply(); };
  window.addEventListener('resize', onResize);

  const layer = openLayer({ dialog, onClose: () => window.removeEventListener('resize', onResize) });
  show(index);
  return layer;
}
