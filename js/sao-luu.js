// Bản sao lưu: một tệp có đủ chữ, hình và tệp đính kèm, nạp lại được cả khi kho trên mạng không còn.
import { h, sheet, closeLayer, confirmBox, toast, saveBlob } from './chung.js';
import { mergeSections, normalize, usedPaths } from './du-lieu.js';
import { fileUrl } from './kho.js';

function progressSheet(title) {
  const bar = h('progress', { max: '1', value: '0' });
  const text = h('p', { class: 'goi-y', 'aria-live': 'polite' }, 'Đang chuẩn bị…');
  const layer = sheet({ title, className: 'tam-nho', body: [text, bar] });
  return { set: (done, all) => { bar.value = all ? done / all : 0; text.textContent = `${done}/${all} tệp`; }, close: () => closeLayer(layer) };
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function exportBackup(app) {
  const { data } = app.draft;
  const paths = [...usedPaths(data)];
  const progress = progressSheet('Tải bản sao lưu');
  const parts = [`{"loai":"cv-portfolio","v":1,"luc":${JSON.stringify(new Date().toISOString())},"data":${JSON.stringify(data)},"tep":{`];
  let missing = 0;
  let saved = 0;
  for (const [i, path] of paths.entries()) {
    progress.set(i, paths.length);
    try {
      const response = await fetch(fileUrl({ path }));
      if (!response.ok) throw new Error(String(response.status));
      parts.push(`${saved++ ? ',' : ''}${JSON.stringify(path)}:${JSON.stringify(await toDataUrl(await response.blob()))}`);
    } catch { missing++; }
  }
  parts.push('}}');
  await progress.close();
  saveBlob(new Blob(parts, { type: 'application/json' }), `portfolio-sao-luu-${new Date().toISOString().slice(0, 10)}.json`);
  toast(missing ? `Đã tải bản sao lưu, thiếu ${missing} tệp không mở được.` : 'Đã tải bản sao lưu về máy.', missing ? { tone: 'loi' } : {});
}

/** Đưa các tệp trong bản sao lưu lên thư mục của tài khoản này. Trả về nội dung đã trỏ sang đường dẫn mới và số tệp hỏng. */
async function restoreFiles(app, data, files) {
  const { store } = app;
  const progress = progressSheet('Đang nạp hình và tệp');
  const moved = new Map();
  let failed = 0;
  try {
    const existing = new Set((await store.listFiles()).map((f) => f.path));
    for (const [i, [path, url]] of files.entries()) {
      progress.set(i, files.length);
      const target = existing.has(path) || store.me.old ? path : store.path(`nap/${path}`);
      moved.set(path, target);
      if (existing.has(target)) continue;
      try {
        if (!/^data:/.test(url)) throw new Error('Không phải dữ liệu tệp');
        await store.upload(target, await (await fetch(url)).blob());
      } catch (error) {
        if (['het-phien', 'mang', 'het-cho', 'khoa'].includes(error.code)) throw error;
        console.error(error);
        failed++;
      }
    }
  } finally {
    await progress.close();
  }
  const text = JSON.stringify(data);
  return { failed, data: JSON.parse(text, (key, value) => ((key === 'path' || key === 'thumb') && moved.get(value)) || value) };
}

/** Tệp chỉ có vài mục: thêm vào portfolio đang soạn, không đụng tới phần còn lại. */
async function importSections(app, raw) {
  const incoming = normalize({ v: 2, sections: raw.muc }).sections.filter((s) => s.items.length);
  if (!incoming.length) { toast('Tệp này không có nội dung nào.', { tone: 'loi' }); return; }
  const { data, added, replaced } = mergeSections(app.draft.data, incoming);
  const names = incoming.map((s) => `“${s.title}”`).join(', ');
  if (replaced && !await confirmBox({
    title: 'Thay chữ đã có?',
    message: `Mục ${names} đang có ${replaced} nội dung khác với trong tệp. Chữ sẽ được thay, hình và tệp đã thêm vẫn giữ. Hoàn tác được.`,
    ok: 'Thay chữ',
  })) return;
  app.draft.replace('Nạp từ tệp', data);
  toast(`Đã đưa ${added + replaced || 'đủ'} nội dung vào mục ${names}. Xem lại rồi bấm Lưu.`, { action: 'Hoàn tác', onAction: app.undo });
}

/** Nạp bản sao lưu của trang này, hoặc dữ liệu xuất từ trang cũ (Firebase). */
export async function importBackup(app, file) {
  let raw;
  try { raw = JSON.parse(await file.text()); } catch { raw = null; }
  if (raw?.loai === 'cv-portfolio-muc' && Array.isArray(raw.muc)) { await importSections(app, raw); return; }
  const content = raw?.portfolioData || (raw?.loai === 'cv-portfolio' ? raw.data : raw);
  if (!content || typeof content !== 'object' || !(content.profile || content.personal || content.sections)) {
    toast('Tệp này không phải bản sao lưu portfolio.', { tone: 'loi' });
    return;
  }
  let data = normalize(content);
  const count = data.sections.reduce((n, s) => n + s.items.length, 0);
  const current = app.draft.data;
  const hasWork = current.sections.some((s) => s.items.length) || current.profile.intro.trim();
  if (hasWork && !await confirmBox({
    title: 'Nạp tệp này?',
    message: `Nội dung đang soạn sẽ được thay bằng nội dung trong tệp (${count} nội dung). Hoàn tác được. Trang xem chỉ đổi khi bấm Lưu.`,
    ok: 'Nạp vào',
  })) return;
  let failed = 0;
  const needed = usedPaths(data);
  const files = Object.entries(raw.tep || {}).filter(([path]) => needed.has(path));
  try {
    if (files.length) ({ data, failed } = await restoreFiles(app, data, files));
  } catch (error) {
    app.onStoreError(error);
    toast(`${error.message} Chưa nạp gì vào portfolio.`, { tone: 'loi' });
    return;
  }
  app.draft.replace('Nạp từ tệp', data);
  if (failed) toast(`Đã nạp, nhưng ${failed} hình hoặc tệp bị lỗi.`, { tone: 'loi' });
  else toast('Đã nạp. Xem lại rồi bấm Lưu.', { action: 'Hoàn tác', onAction: app.undo });
}
