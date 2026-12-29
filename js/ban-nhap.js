// Bản nháp đang soạn: hoàn tác, làm lại, tự lưu, giữ bản sao trên máy khi mất mạng.
import { debounce } from './chung.js';
import { normalize, publicCopy, usedPaths } from './du-lieu.js';

const LOCAL = 'cv-portfolio:nhap-chua-luu';
const STEPS = 150;
const text = (data) => JSON.stringify(normalize(data));

const STATUS = { 'da-luu': 'Đã lưu nháp', 'cho-luu': 'Đang lưu…', 'dang-luu': 'Đang lưu…' };

export class Draft {
  constructor(store, { draft, published }) {
    this.store = store;
    this.rev = draft?.rev || 0;
    this.data = normalize(draft?.data || published?.data);
    this.published = published && !published.data.off ? normalize(published.data) : null;
    this.undoSteps = [];
    this.redoSteps = [];
    this.version = 0;
    this.savedVersion = 0;
    this.status = 'da-luu';
    this.listeners = new Set();
    this.saveSoon = debounce(() => this.save(), 1200);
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

  get statusText() {
    return STATUS[this.status] || `${this.error?.code === 'mang' ? 'Mất mạng, chưa lưu' : 'Chưa lưu được'}. Bấm để thử lại`;
  }

  get unsaved() { return this.version !== this.savedVersion; }

  /** Có gì khác với bản đang công khai hay không. */
  get unpublished() {
    return !this.published || JSON.stringify(publicCopy(normalize(this.data))) !== JSON.stringify(publicCopy(this.published));
  }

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

  /** Thay cả bản nháp bằng bản khác; vẫn hoàn tác được. */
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

  /** Mọi tệp mà bản nháp, bản công khai hoặc các bước hoàn tác còn dùng tới. */
  pathsInUse({ steps = true } = {}) {
    const paths = usedPaths(this.data);
    usedPaths(this.published, paths);
    if (steps) [...this.undoSteps, ...this.redoSteps].forEach((step) => usedPaths(JSON.parse(step.text), paths));
    return paths;
  }

  touch() {
    this.version++;
    this.setStatus('cho-luu');
    this.backupSoon();
    this.saveSoon();
  }

  /** Lưu ngay. Trả về true khi bản trên máy chủ đã đúng với bản đang soạn. */
  save() {
    this.saveSoon.cancel();
    this.saving ||= this.saveLoop().finally(() => { this.saving = null; });
    return this.saving;
  }

  async saveLoop() {
    while (this.unsaved) {
      const { version } = this;
      const attempt = text(this.data);
      this.setStatus('dang-luu');
      try {
        this.rev = await this.store.saveDraft(JSON.parse(attempt), this.rev);
        this.savedVersion = version;
        this.lost = '';
      } catch (error) {
        if (error.code === 'xung-dot' && await this.adoptOwnSave(attempt, version)) continue;
        if (error.code === 'mang') this.lost = attempt; // có thể máy chủ đã ghi, chỉ là mình không nhận được trả lời
        this.setStatus('loi', error);
        this.emit({ type: 'loi-luu', error });
        return false;
      }
    }
    this.clearBackup();
    this.setStatus('da-luu');
    return true;
  }

  /** Mạng rớt đúng lúc máy chủ vừa ghi xong thì lần sau bị báo xung đột với chính mình: nhận ra và lưu tiếp. */
  async adoptOwnSave(attempt, version) {
    const lost = this.lost;
    this.lost = '';
    try {
      this.serverDraft = (await this.store.load()).draft;
    } catch {
      return false;
    }
    const onServer = this.serverDraft && text(this.serverDraft.data);
    if (!onServer || (onServer !== attempt && onServer !== lost)) return false;
    this.rev = this.serverDraft.rev;
    if (onServer === attempt) this.savedVersion = version;
    return true;
  }

  /** Giữ bản đang soạn, ghi đè bản trên máy chủ. */
  keepMine(server) {
    this.rev = server?.rev || 0;
    return this.save();
  }

  /** Bỏ bản đang soạn, lấy bản trên máy chủ (vẫn hoàn tác được). */
  takeServer(server) {
    this.pushStep({ label: 'Lấy bản trên máy chủ', text: JSON.stringify(this.data) });
    this.data = normalize(server.data);
    this.rev = server.rev;
    this.version++;
    this.savedVersion = this.version;
    this.clearBackup();
    this.setStatus('da-luu');
    this.emit({ type: 'thay', label: 'Lấy bản trên máy chủ' });
  }

  async publish() {
    if (!await this.save()) throw this.error;
    const row = await this.store.publish(this.data);
    this.published = normalize(row.data);
    this.emit({ type: 'da-dang' });
  }

  async unpublish() {
    await this.store.unpublish();
    this.published = null;
    this.emit({ type: 'da-dang' });
  }

  // --- Bản sao trên máy này, phòng khi đóng trang lúc chưa lưu kịp ---

  backup() {
    if (!this.unsaved) return;
    try {
      localStorage.setItem(LOCAL, JSON.stringify({ rev: this.rev, time: Date.now(), data: this.data }));
    } catch { /* hết chỗ thì thôi, bản nháp vẫn được lưu lên máy chủ */ }
  }

  clearBackup() {
    this.backupSoon.cancel();
    try { localStorage.removeItem(LOCAL); } catch { /* bỏ qua */ }
  }

  /** Bản sao còn sót từ lần trước, nếu nó khác bản trên máy chủ. */
  leftover() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL));
      if (saved?.data && text(saved.data) !== text(this.data)) return saved;
    } catch { /* bản sao hỏng */ }
    this.clearBackup();
    return null;
  }
}
