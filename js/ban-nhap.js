// Portfolio đang soạn: hoàn tác, làm lại, tự giữ bản đang soạn, và nút Lưu để trang xem đổi theo.
import { debounce } from './chung.js';
import { normalize, publicCopy, usedPaths } from './du-lieu.js';

const OLD_LOCAL = 'cv-portfolio:nhap-chua-luu';
const STEPS = 150;
const text = (data) => JSON.stringify(normalize(data));

export class Draft {
  /** `opened` là kết quả của store.open(). */
  constructor(store, { draft, rev, published }) {
    this.store = store;
    this.localKey = `${OLD_LOCAL}:${store.me.id}`;
    this.rev = rev;
    this.data = normalize(draft?.data || published?.data);
    this.published = published ? normalize(published.data) : null;
    this.savedAt = published?.time ? new Date(published.time) : null;
    // Chữ của bản đã bấm Lưu; bỏ trống nghĩa là bản đang soạn có chỗ mới hơn trang xem.
    const same = this.published && JSON.stringify(publicCopy(this.data)) === JSON.stringify(publicCopy(this.published));
    this.savedText = same ? text(this.data) : '';
    this.undoSteps = [];
    this.redoSteps = [];
    this.version = 0;
    this.keptVersion = 0;
    this.status = 'yen';
    this.listeners = new Set();
    this.keepSoon = debounce(() => this.save(), 1200);
    this.backupSoon = debounce(() => this.backup(), 400);
  }

  /** Nghe thay đổi; trả về hàm để thôi nghe. */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) { this.listeners.forEach((listener) => listener(event)); }

  setStatus(status, error = null) {
    this.status = status;
    this.error = error;
    this.emit({ type: 'trang-thai' });
  }

  /** Bản đang soạn đã nằm trên máy chủ chưa. */
  get unkept() { return this.version !== this.keptVersion; }

  /** Có thay đổi nào chưa bấm Lưu. */
  get dirty() { return text(this.data) !== this.savedText; }

  /**
   * Mọi thay đổi đều đi qua đây để hoàn tác được. Các lần gõ liên tiếp vào cùng một ô (cùng `key`)
   * gộp thành một bước.
   */
  change(label, mutate, { key = '' } = {}) {
    const before = JSON.stringify(this.data);
    try {
      mutate(this.data);
    } catch (error) {
      this.data = JSON.parse(before);
      throw error;
    }
    if (JSON.stringify(this.data) === before) return false;
    const now = Date.now();
    const { last } = this;
    const merge = key && last?.key === key && now - last.time < 1800 && now - last.start < 8000;
    if (!merge) this.pushStep({ label, text: before });
    this.redoSteps = [];
    this.last = { key, time: now, start: merge ? last.start : now };
    this.touch();
    this.emit({ type: 'sua', label, key });
    return true;
  }

  pushStep(step) {
    this.undoSteps.push(step);
    if (this.undoSteps.length > STEPS) this.undoSteps.shift();
  }

  /** Hai bước cuối triệt tiêu nhau (mở nội dung mới rồi bỏ trống) thì xóa cả hai khỏi danh sách hoàn tác. */
  dropCancelled() {
    if (this.undoSteps.at(-2)?.text === JSON.stringify(this.data)) this.undoSteps.splice(-2);
    this.emit({ type: 'trang-thai' });
  }

  /** Thay toàn bộ nội dung bằng bản khác; vẫn hoàn tác được. */
  replace(label, data) {
    this.pushStep({ label, text: JSON.stringify(this.data) });
    this.redoSteps = [];
    this.last = null;
    this.data = normalize(data);
    this.touch();
    this.emit({ type: 'thay', label });
  }

  undo() { return this.travel(this.undoSteps, this.redoSteps); }

  redo() { return this.travel(this.redoSteps, this.undoSteps); }

  travel(from, to) {
    const step = from.pop();
    if (!step) return '';
    to.push({ label: step.label, text: JSON.stringify(this.data) });
    this.data = JSON.parse(step.text);
    this.last = null;
    this.touch();
    this.emit({ type: 'thay', label: step.label });
    return step.label;
  }

  forgetSteps() {
    this.undoSteps = [];
    this.redoSteps = [];
    this.last = null;
    this.emit({ type: 'trang-thai' });
  }

  /** Mọi tệp mà bản đang soạn, trang xem hoặc các bước hoàn tác còn dùng tới. */
  pathsInUse({ steps = true } = {}) {
    const paths = usedPaths(this.data);
    usedPaths(this.published, paths);
    if (steps) [...this.undoSteps, ...this.redoSteps].forEach((step) => usedPaths(JSON.parse(step.text), paths));
    return paths;
  }

  touch() {
    this.version++;
    if (this.status !== 'dang-luu') this.setStatus('yen');
    this.backupSoon();
    this.keepSoon();
  }

  /**
   * Đưa bản đang soạn lên máy chủ. Mặc định chỉ giữ lại cho lần sau; `show` là bấm nút Lưu, trang xem đổi theo.
   * Trả về true khi xong.
   */
  save(show = false) {
    this.keepSoon.cancel();
    this.wantShow ||= show;
    this.saving ||= this.saveLoop().finally(() => { this.saving = null; });
    return this.saving;
  }

  async saveLoop() {
    while (this.unkept || this.wantShow) {
      const { version, wantShow: show } = this;
      const attempt = text(this.data);
      if (show) this.setStatus('dang-luu');
      try {
        this.rev = await this.store.save(JSON.parse(attempt), this.rev, show);
        this.keptVersion = version;
        this.lost = '';
        if (show) this.markSaved(attempt);
      } catch (error) {
        if (error.code === 'xung-dot' && await this.adoptOwnSave(attempt, version)) continue;
        if (error.code === 'mang') this.lost = attempt; // có thể máy chủ đã ghi, chỉ là mình không nhận được trả lời
        this.wantShow = false;
        this.setStatus('loi', error);
        this.emit({ type: 'loi-luu', error, show });
        return false;
      }
    }
    this.clearBackup();
    this.setStatus('yen');
    return true;
  }

  markSaved(attempt) {
    this.wantShow = false;
    this.savedText = attempt;
    this.savedAt = new Date();
    this.last = null; // chữ gõ sau khi lưu là một bước hoàn tác mới
    this.published = publicCopy(JSON.parse(attempt));
    this.emit({ type: 'da-luu' });
  }

  /** Mạng rớt đúng lúc máy chủ vừa ghi xong thì lần sau bị báo xung đột với chính mình: nhận ra và lưu tiếp. */
  async adoptOwnSave(attempt, version) {
    const lost = this.lost;
    this.lost = '';
    try {
      this.server = await this.store.open();
    } catch {
      return false;
    }
    const onServer = this.server?.draft && text(this.server.draft.data);
    if (!onServer || (onServer !== attempt && onServer !== lost)) return false;
    this.rev = this.server.rev;
    if (onServer === attempt) this.keptVersion = version;
    return true;
  }

  /** Giữ bản đang soạn, ghi đè bản trên máy chủ. */
  keepMine(server) {
    this.rev = server.rev;
    return this.save();
  }

  /** Bỏ bản đang soạn, lấy bản trên máy chủ (vẫn hoàn tác được). */
  takeServer(server) {
    this.pushStep({ label: 'Lấy bản trên máy chủ', text: JSON.stringify(this.data) });
    this.data = normalize(server.draft?.data);
    this.rev = server.rev;
    this.version++;
    this.keptVersion = this.version;
    this.clearBackup();
    this.setStatus('yen');
    this.emit({ type: 'thay', label: 'Lấy bản trên máy chủ' });
  }

  // --- Bản sao trên máy này, phòng khi đóng trang lúc chưa gửi kịp. Mỗi tài khoản một bản riêng. ---

  backup() {
    if (!this.unkept) return;
    try {
      localStorage.setItem(this.localKey, JSON.stringify({ rev: this.rev, time: Date.now(), data: this.data }));
    } catch { /* hết chỗ thì thôi, bản đang soạn vẫn được giữ trên máy chủ */ }
  }

  clearBackup() {
    this.backupSoon.cancel();
    try { localStorage.removeItem(this.localKey); } catch { /* bỏ qua */ }
  }

  /** Bản sao còn sót từ lần trước, nếu nó khác bản trên máy chủ. */
  leftover() {
    try {
      if (this.store.me.manager) { // bản sao của lần trước khi tách tài khoản
        const old = localStorage.getItem(OLD_LOCAL);
        if (old && !localStorage.getItem(this.localKey)) localStorage.setItem(this.localKey, old);
        localStorage.removeItem(OLD_LOCAL);
      }
      const saved = JSON.parse(localStorage.getItem(this.localKey));
      if (saved?.data && text(saved.data) !== text(this.data)) return saved;
    } catch { /* bản sao hỏng */ }
    this.clearBackup();
    return null;
  }
}
