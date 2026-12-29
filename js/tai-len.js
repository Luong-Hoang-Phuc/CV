// Hàng đợi tải tệp lên: hiện tiến độ, thử lại khi hỏng, giữ đúng thứ tự hình đã chọn.
import { uid } from './chung.js';

const PARALLEL = 2;

export class Uploads {
  constructor() {
    this.jobs = [];
    this.running = 0;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(target) { this.listeners.forEach((listener) => listener(target)); }

  of(target) { return this.jobs.filter((job) => job.target === target); }

  get busy() { return this.jobs.some((job) => !job.error); }

  /** Đợi mọi tệp đang tải xong; tệp hỏng thì không đợi. */
  async finish() {
    while (this.busy) await new Promise((resolve) => { const stop = this.subscribe(() => { stop(); resolve(); }); });
  }

  /**
   * @param {{ target: string, name: string, preview?: string, run: (onProgress: (n: number) => void) => Promise<any>, done: (result: any) => void }} job
   * `target` là id của nội dung (hoặc "anh", "cv") nhận tệp này.
   */
  add(job) {
    const entry = { id: uid(), progress: 0, state: 'cho', error: null, ...job };
    this.jobs.push(entry);
    this.emit(entry.target);
    this.next();
    return entry;
  }

  retry(job) {
    Object.assign(job, { state: 'cho', error: null, progress: 0 });
    this.emit(job.target);
    this.next();
  }

  drop(job) {
    this.jobs = this.jobs.filter((other) => other !== job);
    if (job.preview) URL.revokeObjectURL(job.preview);
    this.emit(job.target);
  }

  async next() {
    if (this.running >= PARALLEL) return;
    const job = this.jobs.find((j) => j.state === 'cho');
    if (!job) return;
    this.running++;
    job.state = 'chay';
    try {
      const result = await job.run((n) => { job.progress = n; job.onProgress?.(n); });
      job.done(result);
      this.drop(job);
    } catch (error) {
      console.error(error);
      job.state = 'hong';
      job.error = error.message || 'Không tải lên được.';
      this.onError?.(error);
      this.emit(job.target);
    }
    this.running--;
    this.next();
  }
}
