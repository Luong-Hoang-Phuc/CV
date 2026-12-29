// Nơi lưu trữ trên Supabase: mỗi tài khoản có một dòng trong bảng `trang` và một thư mục riêng trong kho `tep`.
// Ai được đọc, sửa gì do cơ sở dữ liệu quyết định (supabase/cai-dat.sql), không dựa vào mã ở đây.
import { loadScript, formatSize } from './chung.js';
import { publicCopy } from './du-lieu.js';

const { supabaseUrl: BASE = '', supabaseKey: KEY = '' } = window.CAU_HINH || {};
const BUCKET = 'tep';
const CACHE_KEY = 'cv-portfolio:ban-cong-khai';
export const MAX_FILE = 50 * 1024 * 1024;
export const isConfigured = Boolean(BASE && KEY);
/** Địa chỉ một trang trong bảng điều khiển Supabase của dự án này. */
export const dashboardUrl = (page) => `https://supabase.com/dashboard/project/${BASE.match(/\/\/([^.]+)/)?.[1]}/${page}`;

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

/** Địa chỉ mở được của một hình hoặc tệp. */
export function fileUrl(ref, { thumb = false, download = false } = {}) {
  const path = (thumb && ref.thumb) || ref.path;
  if (!path) return ref.url || '';
  const url = `${BASE}/storage/v1/object/public/${BUCKET}/${encodePath(path)}`;
  return download ? `${url}?download=${encodeURIComponent(ref.name || '')}` : url;
}

/** Địa chỉ trang xem của một tài khoản; bỏ trống `slug` là trang của người quản lý. */
export const pageUrl = (slug) => new URL(slug ? `xem?${slug}` : './', location.href.split(/[?#]/)[0]).href;

async function get(path) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  const response = await fetch(BASE + path, { headers: { apikey: KEY }, signal: abort.signal, cache: 'no-store' }).finally(() => clearTimeout(timer));
  if (!response.ok && response.status !== 404) throw new Error(`Máy chủ trả về mã ${response.status}`);
  return response;
}

/**
 * Bản mà người xem được thấy. Trả về { data }, { an: true } khi trang đang ẩn, hoặc null khi không có trang này.
 * Mất mạng thì dùng bản đã xem lần trước trên máy này.
 */
export async function loadPublished(slug = '') {
  if (!isConfigured) return null;
  const key = `${CACHE_KEY}:${slug}`;
  try {
    let page = null;
    const response = await get(`/rest/v1/rpc/xem_trang?ten=${encodeURIComponent(slug)}`);
    if (response.ok) page = await response.json();
    else if (!slug) {
      // Chưa chạy bản cài đặt nhiều tài khoản: chỉ có một trang, nằm ở bảng cũ.
      const old = await get('/rest/v1/portfolio?id=eq.cong-khai&select=data');
      const row = old.ok && (await old.json())[0]?.data;
      page = row && !row.off ? row : { an: true };
    }
    const data = page && !page.an ? page : null;
    try {
      if (data) localStorage.setItem(key, JSON.stringify(data));
      else localStorage.removeItem(key);
    } catch { /* máy người xem không cho lưu thì thôi */ }
    return data ? { data } : page;
  } catch (error) {
    try {
      const cached = JSON.parse(localStorage.getItem(key));
      if (cached) return { data: cached };
    } catch { /* bỏ qua */ }
    throw error;
  }
}

export class StoreError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

const EXISTS = 'Email này đã có tài khoản. Chuyển sang Đăng nhập.';
const MESSAGES = {
  invalid_credentials: 'Email hoặc mật khẩu chưa đúng.',
  email_not_confirmed: 'Email này chưa được xác nhận. Nhờ người quản lý mở Supabase, mục Users, xóa tài khoản này rồi đăng ký lại bằng link mời.',
  email_address_invalid: 'Email này không dùng được. Kiểm tra lại từng chữ.',
  email_address_not_authorized: 'Supabase đang đòi xác nhận bằng thư mà thư không tới được email này. Nhắn người quản lý tắt “Confirm email” trong Supabase.',
  user_already_exists: EXISTS,
  email_exists: EXISTS,
  signup_disabled: 'Đang tắt đăng ký. Nhắn người gửi link mở lại giúp.',
  over_request_rate_limit: 'Nhiều người đang đăng ký hoặc đăng nhập cùng lúc. Đợi khoảng 5 phút rồi thử lại.',
  over_email_send_rate_limit: 'Vừa gửi thư rồi. Đợi một giờ rồi thử lại.',
  same_password: 'Mật khẩu mới phải khác mật khẩu cũ.',
  weak_password: 'Mật khẩu quá yếu. Dùng ít nhất 8 ký tự, có chữ và số.',
  'sai-ma': 'Mã lớp chưa đúng hoặc đã hết hạn. Xin lại link của người quản lý.',
  23505: 'Đường dẫn này đã có người dùng.',
  23514: 'Nội dung chữ quá dài so với mức cho phép.',
};

const isMissing = (error) => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(error?.code);

function explain(error) {
  if (error instanceof StoreError) return error;
  const text = error?.message || String(error);
  const code = text === 'sai-ma' ? text : error?.code || error?.error_code || '';
  if (isMissing(error)) return new StoreError('Supabase chưa có bảng dữ liệu. Cần chạy tệp supabase/cai-dat.sql một lần.', 'chua-cai');
  if (code === '42501' || /row-level security/i.test(text)) return new StoreError('Tài khoản này không có quyền làm việc đó.', 'khong-quyen');
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt expired|session_not_found/i.test(text)) return new StoreError('Phiên đăng nhập đã hết hạn.', 'het-phien');
  if (/fetch|network|load failed|timeout/i.test(text)) return new StoreError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'mang');
  return new StoreError(MESSAGES[code] || text, code);
}

const check = ({ data, error }) => { if (error) throw explain(error); return data; };
const CONFLICT = () => new StoreError('Portfolio vừa được sửa ở cửa sổ hoặc máy khác.', 'xung-dot');

/** Phần dành cho trang tạo: đăng nhập, lưu, tải tệp lên. */
export async function openStore() {
  await loadScript('thu-vien/supabase.js');
  const client = window.supabase.createClient(BASE, KEY, { auth: { storageKey: 'cv-portfolio:phien' } });
  /** Tài khoản đang mở: { id, email, slug, manager, visible, locked, old }. */
  let me = null;
  const mine = () => client.from('trang');
  const currentSession = async () => check(await client.auth.getSession()).session;
  // Phiên hết hạn, đã đăng xuất hoặc thẻ khác vừa đăng nhập tài khoản khác thì dừng, không ghi lẫn sang người khác.
  const needSession = async () => {
    const session = await currentSession();
    if (!session) throw new StoreError('Phiên đăng nhập đã hết hạn.', 'het-phien');
    if (me && session.user.id !== me.id) throw new StoreError('Một thẻ khác của trình duyệt này vừa đăng nhập tài khoản khác.', 'het-phien');
    return session;
  };

  const store = {
    get me() { return me; },
    onAuth: (handler) => client.auth.onAuthStateChange((event, session) => setTimeout(() => handler(event, session), 0)),
    session: currentSession,

    async signIn(email, password) {
      const { user } = check(await client.auth.signInWithPassword({ email, password }));
      if (me && user.id !== me.id) throw new StoreError(`Đây là tài khoản khác. Đăng nhập lại bằng ${me.email}.`, 'khac-nguoi');
    },
    signOut: async () => { await client.auth.signOut({ scope: 'local' }); me = null; },
    sendReset: async (email) => check(await client.auth.resetPasswordForEmail(email, { redirectTo: location.href.split(/[?#]/)[0] })),
    setPassword: async (password) => check(await client.auth.updateUser({ password })),

    /** Mã lớp còn dùng được không. */
    codeWorks: async (code) => check(await client.rpc('dung_ma_lop', { ma: code })) === true,
    /** Supabase có đang cho lập tài khoản mới không; không hỏi được thì coi như có. */
    async signUpOpen() {
      try { return !(await (await get('/auth/v1/settings')).json()).disable_signup; } catch { return true; }
    },
    async signUp({ name, email, password, code }) {
      if (!await store.codeWorks(code)) throw new StoreError(MESSAGES['sai-ma'], 'sai-ma');
      const { user, session } = check(await client.auth.signUp({ email, password, options: { data: { ten: name, ma_lop: code } } }));
      if (session) return;
      if (!user?.identities?.length) throw new StoreError(EXISTS, 'user_already_exists');
      await store.signIn(email, password);
    },

    /** Vào lớp bằng mã mời: lập trang cho tài khoản đang đăng nhập. Tài khoản đầu tiên của dự án không cần mã. */
    join: async (code, slug) => check(await client.rpc('vao_lop', { ma: code, ten: slug })),

    /** Mở tài khoản đang đăng nhập. Trả về { draft, published } hoặc null khi tài khoản chưa có trang. */
    async open() {
      const { user } = await needSession();
      const { data: rows, error } = await mine().select('duong_dan,quan_ly,khoa,hien,nhap,rev,nhap_luc,cong_khai,cong_khai_luc').eq('id', user.id);
      if (isMissing(error)) return openOld(user);
      if (error) throw explain(error);
      const [row] = rows;
      if (!row) return null;
      me = { id: user.id, email: user.email, slug: row.duong_dan, manager: row.quan_ly, visible: row.hien, locked: row.khoa };
      return {
        draft: row.nhap && { data: row.nhap, rev: row.rev, time: row.nhap_luc }, rev: row.rev,
        published: row.cong_khai && { data: row.cong_khai, time: row.cong_khai_luc },
      };
    },

    /**
     * Giữ bản đang soạn; `show` thì trang xem đổi theo luôn. Trả về số thứ tự mới.
     * Nếu bản trên máy chủ đã bị sửa ở nơi khác thì báo mã `xung-dot`, không ghi đè.
     */
    async save(data, rev, show) {
      await needSession();
      if (me.old) return saveOld(data, rev, show);
      const row = { nhap: data, rev: rev + 1, ...(show && { cong_khai: publicCopy(data) }) };
      const rows = check(await mine().update(row).eq('id', me.id).eq('rev', rev).select('rev'));
      if (rows.length) return rows[0].rev;
      const [now] = check(await mine().select('khoa').eq('id', me.id));
      if (now?.khoa) throw new StoreError('Người quản lý đang khóa trang này nên không lưu được.', 'khoa');
      throw CONFLICT();
    },

    /** Tạm ẩn hoặc hiện lại trang xem. */
    async setVisible(on) {
      await needSession();
      if (me.old) { if (!on) await hideOld(); } else check(await mine().update({ hien: on }).eq('id', me.id).select('hien'));
      me.visible = on;
    },

    async rename(slug) {
      await needSession();
      const { data, error } = await client.rpc('doi_duong_dan', { moi: slug });
      if (error?.code === '23514') throw new StoreError('Đường dẫn chỉ gồm chữ thường không dấu, số và gạch nối, từ 2 đến 40 ký tự.', '23514');
      if (error) throw explain(error);
      me.slug = data;
    },

    // --- Hình và tệp ---

    /** Đường dẫn trong thư mục của tài khoản này. */
    path: (name) => (me.old ? name : `${me.id}/${name}`),

    /** Đã dùng bao nhiêu trong mức được cấp: { used, limit }. */
    async usage() {
      if (me.old) return { used: (await store.listFiles()).reduce((sum, file) => sum + file.size, 0), limit: 1024 ** 3 };
      const [row] = check(await client.rpc('dung_luong_cua_toi'));
      return { used: row.dang_dung, limit: row.han_muc };
    },

    async upload(path, blob, onProgress) {
      const session = await needSession();
      return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', `${BASE}/storage/v1/object/${BUCKET}/${encodePath(path)}`);
        request.setRequestHeader('apikey', KEY);
        request.setRequestHeader('authorization', `Bearer ${session.access_token}`);
        request.setRequestHeader('content-type', /^(image|video|audio)\/|^(application\/pdf|text\/plain)$/.test(blob.type) ? blob.type : 'application/octet-stream');
        request.setRequestHeader('cache-control', 'max-age=31536000');
        request.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
        request.onerror = () => reject(explain(new Error('network')));
        request.onload = async () => {
          if (request.status < 300) { resolve(path); return; }
          let body = {};
          try { body = JSON.parse(request.responseText); } catch { /* không phải JSON */ }
          const error = explain({ message: body.message || `Máy chủ trả về mã ${request.status}`, code: body.error });
          if (request.status === 413 || body.statusCode === '413') reject(new StoreError('Tệp quá lớn (tối đa 50 MB).', 'qua-lon'));
          else if (error.code === 'khong-quyen') reject(await whyRefused(error));
          else reject(error);
        };
        request.send(blob);
      });
    },

    /** Mọi tệp trong thư mục của tài khoản này: [{ path, size, created }]. */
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
      await visit(me.old ? '' : me.id);
      return files;
    },

    async removeFiles(paths) {
      await needSession();
      for (let i = 0; i < paths.length; i += 100) {
        check(await client.storage.from(BUCKET).remove(paths.slice(i, i + 100)));
      }
    },

    // --- Dành cho người quản lý ---

    classroom: async () => check(await client.rpc('xem_lop')),
    setClass: async ({ open = null, newCode = false }) => check(await client.rpc('sua_lop', { nhan_them: open, doi_ma: newCode })),
    lock: async (id, on) => check(await client.rpc('khoa_trang', { nguoi: id, dang_khoa: on })),
    newPassword: async (id) => check(await client.rpc('cap_mat_khau', { nguoi: id })),
  };

  /** Kho từ chối tệp: vì hết dung lượng hay vì trang bị khóa. */
  async function whyRefused(error) {
    if (me.old) return error;
    try {
      const { used, limit } = await store.usage();
      if (used >= limit) return new StoreError(`Đã dùng hết ${formatSize(limit)} dành cho mỗi tài khoản. Bỏ bớt hình, tệp hoặc đưa tệp lên Google Drive rồi dán link.`, 'het-cho');
    } catch { /* không hỏi được thì dùng lời chung */ }
    return new StoreError('Người quản lý đang khóa trang này nên không tải lên được.', 'khoa');
  }

  // --- Dự án chưa chạy bản cài đặt nhiều tài khoản: một chủ trang, hai dòng trong bảng `portfolio` ---

  const oldTable = () => client.from('portfolio');

  async function openOld(user) {
    if (check(await client.rpc('la_chu_trang')) !== true) throw new StoreError('Tài khoản cho lớp chưa mở. Nhắn người gửi link cho mình.', 'chua-mo');
    const rows = check(await oldTable().select('id,data,rev,updated_at'));
    const find = (id) => { const row = rows.find((r) => r.id === id); return row && { data: row.data, rev: row.rev, time: row.updated_at }; };
    const [draft, published] = [find('nhap'), find('cong-khai')];
    me = { id: user.id, email: user.email, slug: '', manager: true, visible: !published?.data.off, locked: false, old: true };
    return { draft, rev: draft?.rev || 0, published: published && !published.data.off ? published : null };
  }

  async function saveOld(data, rev, show) {
    const row = { data, rev: rev + 1, updated_at: new Date().toISOString() };
    const { data: rows, error } = await (rev === 0
      ? oldTable().insert({ id: 'nhap', ...row }).select('rev')
      : oldTable().update(row).eq('id', 'nhap').eq('rev', rev).select('rev'));
    if (error?.code === '42501') throw new StoreError('Đã mở tài khoản cho lớp. Đang mở lại trang.', 'da-nang-cap');
    if (error?.code === '23505' || (!error && !rows.length)) throw CONFLICT();
    if (error) throw explain(error);
    if (show) check(await oldTable().upsert({ id: 'cong-khai', data: publicCopy(data), updated_at: row.updated_at }).select('id'));
    return rows[0].rev;
  }

  async function hideOld() {
    check(await oldTable().upsert({ id: 'cong-khai', data: { v: 1, off: true }, updated_at: new Date().toISOString() }).select('id'));
  }

  return store;
}
