// Biểu tượng của mục, nội dung và link liên hệ: có sẵn hoặc do người dùng tải lên.
import { h, icon } from './chung.js';
import { fileUrl } from './kho.js';

/** Biểu tượng có sẵn để chọn: tên trong mã và tên đọc cho người dùng. */
export const SYMBOLS = {
  nguoi: 'Người', doan: 'Đoạn chữ', thu: 'Thư', kyNang: 'Kỹ năng', huyChuong: 'Huy chương', nhaMay: 'Nhà máy', hop: 'Hộp giấy', lich: 'Lịch',
  bieuDo: 'Biểu đồ', loiNoi: 'Lời nói', thuMuc: 'Thư mục', giay: 'Tờ giấy', mayIn: 'Máy in', mau: 'Giọt mực', thuoc: 'Thước', maVach: 'Mã vạch',
  mayTinh: 'Máy tính', totNghiep: 'Tốt nghiệp', diaCau: 'Địa cầu', sao: 'Ngôi sao', hinh: 'Hình', phim: 'Video', link: 'Link', goi: 'Điện thoại',
};

/** Phần tử hiển thị: hình đã tải lên, hoặc biểu tượng có sẵn, hoặc biểu tượng mặc định của chỗ đó. */
export const mark = (ref, fallback) => (ref?.path
  ? h('img', { class: 'bt-hinh', src: fileUrl(ref), alt: '', decoding: 'async' })
  : icon(ref?.ten || fallback));
