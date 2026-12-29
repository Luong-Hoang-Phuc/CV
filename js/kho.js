// Nơi lưu trữ: nội dung nằm trong bảng `portfolio`, hình và tệp nằm trong kho `tep` của Supabase.
import { loadScript } from './chung.js';
import { publicCopy } from './du-lieu.js';

const { supabaseUrl: BASE = '', supabaseKey: KEY = '' } = window.CAU_HINH || {};
const BUCKET = 'tep';
const CACHE_KEY = 'cv-portfolio:ban-cong-khai';
export const MAX_FILE = 50 * 1024 * 1024;
export const isConfigured = Boolean(BASE && KEY);

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

/** Địa chỉ mở được của một hình hoặc tệp. */
export function fileUrl(ref, { thumb = false, download = false } = {}) {
  const path = (thumb && ref.thumb) || ref.path;
  if (!path) return ref.url || '';
  const url = `${BASE}/storage/v1/object/public/${BUCKET}/${encodePath(path)}`;
  return download ? `${url}?download=${encodeURIComponent(ref.name || '')}` : url;
}

/** Bản đang công khai. Mất mạng thì dùng bản đã xem lần trước trên máy này. */
export async function loadPublished() {
  if (!isConfigured) return null;
  try {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    const response = await fetch(`${BASE}/rest/v1/portfolio?id=eq.cong-khai&select=data`, {
      headers: { apikey: KEY }, signal: abort.signal, cache: 'no-store',
    }).finally(() => clearTimeout(timer));
    if (response.status === 404) return null; // chưa chạy cai-dat.sql
    if (!response.ok) throw new Error(`Máy chủ trả về mã ${response.status}`);
    const [row] = await response.json();
    try {
      if (row && !row.data.off) localStorage.setItem(CACHE_KEY, JSON.stringify(row.data));
      else localStorage.removeItem(CACHE_KEY);
    } catch { /* máy người xem không cho lưu thì thôi */ }
    return row?.data.off ? null : row?.data || null;
  } catch (error) {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (cached) return cached;
    } catch { /* bỏ qua */ }
    throw error;
  }
}

export class StoreError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

const MESSAGES = {
  invalid_credentials: 'Email hoặc mật khẩu chưa đúng.',
  email_not_confirmed: 'Email này chưa được xác nhận. Mở thư xác nhận của Supabase hoặc bật Auto Confirm khi tạo tài khoản.',
  over_request_rate_limit: 'Thử quá nhiều lần. Đợi vài phút rồi đăng nhập lại.',
  over_email_send_rate_limit: 'Vừa gửi thư rồi. Đợi một giờ rồi thử lại.',
  same_password: 'Mật khẩu mới phải khác mật khẩu cũ.',
  weak_password: 'Mật khẩu quá yếu. Dùng ít nhất 8 ký tự, có chữ và số.',
};

function explain(error) {
  const code = error?.code || error?.error_code || '';
  const text = error?.message || String(error);
  if (code === 'PGRST205' || code === '42P01') return new StoreError('Supabase chưa có bảng dữ liệu. Cần chạy tệp supabase/cai-dat.sql một lần.', 'chua-cai');
  if (code === '42501' || /row-level security/i.test(text)) return new StoreError('Tài khoản này không có quyền sửa portfolio.', 'khong-quyen');
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt expired|session_not_found/i.test(text)) return new StoreError('Phiên đăng nhập đã hết hạn.', 'het-phien');
  if (/fetch|network|load failed|timeout/i.test(text)) return new StoreError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'mang');
  return new StoreError(MESSAGES[code] || text, code);
}

const check = ({ data, error }) => { if (error) throw explain(error); return data; };

/** Phần dành cho trang tạo: đăng nhập, lưu nháp, đăng, tải tệp lên. */
export async function openStore() {
  await loadScript('thu-vien/supabase.js');
  const client = window.supabase.createClient(BASE, KEY, { auth: { storageKey: 'cv-portfolio:phien' } });
  const table = () => client.from('portfolio');
  // Đã đăng xuất ở thẻ khác hoặc phiên hết hạn hẳn thì báo ngay, không ghi với quyền người lạ.
  const needSession = async () => {
    const { session } = check(await client.auth.getSession());
    if (!session) throw new StoreError('Phiên đăng nhập đã hết hạn.', 'het-phien');
    return session;
  };

  return {
    onAuth: (handler) => client.auth.onAuthStateChange((event, session) => setTimeout(() => handler(event, session), 0)),
    session: async () => check(await client.auth.getSession()).session,
    signIn: async (email, password) => check(await client.auth.signInWithPassword({ email, password })),
    signOut: async () => { await client.auth.signOut({ scope: 'local' }); },
    sendReset: async (email) => check(await client.auth.resetPasswordForEmail(email, { redirectTo: location.href.split(/[?#]/)[0] })),
    setPassword: async (password) => check(await client.auth.updateUser({ password })),
    isOwner: async () => check(await client.rpc('la_chu_trang')) === true,

    async load() {
      const rows = check(await table().select('id,data,rev,updated_at'));
      const find = (id) => rows.find((row) => row.id === id) || null;
      return { draft: find('nhap'), published: find('cong-khai') };
    },

    /** Lưu bản nháp. Nếu bản trên máy chủ đã bị sửa ở nơi khác thì báo mã `xung-dot`, không ghi đè. */
    async saveDraft(data, rev) {
      await needSession();
      const row = { data, rev: rev + 1, updated_at: new Date().toISOString() };
      const query = rev === 0
        ? table().insert({ id: 'nhap', ...row }).select('rev')
        : table().update(row).eq('id', 'nhap').eq('rev', rev).select('rev');
      const { data: rows, error } = await query;
      if (error?.code === '23505' || (!error && !rows.length)) {
        throw new StoreError('Bản nháp vừa được sửa ở cửa sổ hoặc máy khác.', 'xung-dot');
      }
      if (error) throw explain(error);
      return rows[0].rev;
    },

    async publish(data) {
      await needSession();
      const row = { id: 'cong-khai', data: publicCopy(data), updated_at: new Date().toISOString() };
      check(await table().upsert(row).select('id'));
      return row;
    },

    /** Tạm gỡ trang xem: người xem thấy lời báo đang cập nhật. */
    async unpublish() {
      await needSession();
      check(await table().upsert({ id: 'cong-khai', data: { v: 1, off: true }, updated_at: new Date().toISOString() }).select('id'));
    },

    async upload(path, blob, onProgress) {
      const session = await needSession();
      return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', `${BASE}/storage/v1/object/${BUCKET}/${encodePath(path)}`);
        request.setRequestHeader('apikey', KEY);
        request.setRequestHeader('authorization', `Bearer ${session.access_token}`);
        request.setRequestHeader('content-type', blob.type || 'application/octet-stream');
        request.setRequestHeader('cache-control', 'max-age=31536000');
        request.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
        request.onerror = () => reject(explain(new Error('network')));
        request.onload = () => {
          if (request.status < 300) return resolve(path);
          let body = {};
          try { body = JSON.parse(request.responseText); } catch { /* không phải JSON */ }
          if (request.status === 413 || body.statusCode === '413') return reject(new StoreError('Tệp quá lớn (tối đa 50 MB).', 'qua-lon'));
          if (body.error === 'Bucket not found') return reject(new StoreError('Supabase chưa có kho tệp. Cần chạy tệp supabase/cai-dat.sql một lần.', 'chua-cai'));
          return reject(explain({ message: body.message || `Máy chủ trả về mã ${request.status}`, code: body.error }));
        };
        request.send(blob);
      });
    },

    /** Mọi tệp trong kho: [{ path, size, created }]. */
    async listFiles() {
      const files = [];
      const visit = async (folder) => {
        for (let offset = 0; ; offset += 1000) {
          const rows = check(await client.storage.from(BUCKET).list(folder, { limit: 1000, offset }));
          for (const row of rows) {
            const path = folder ? `${folder}/${row.name}` : row.name;
            if (row.id === null) await visit(path);
            else files.push({ path, size: row.metadata?.size || 0, created: new Date(row.created_at).getTime() });
          }
          if (rows.length < 1000) return;
        }
      };
      await visit('');
      return files;
    },

    async removeFiles(paths) {
      await needSession();
      for (let i = 0; i < paths.length; i += 100) {
        check(await client.storage.from(BUCKET).remove(paths.slice(i, i + 100)));
      }
    },
  };
}
