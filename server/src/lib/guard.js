// Kiểm tra cấu hình lúc khởi động.
//
// Lý do có tập tin này: `.env.example` nằm trong kho mã nguồn, nên giá trị mẫu
// trong đó ai cũng đọc được. Chép `.env.example` thành `.env` rồi quên sửa là
// trang chạy bằng một khoá ký mà cả thiên hạ biết — lúc đó người ngoài tự ký
// được cookie đăng nhập của bất kỳ ai, và vào thẳng trang quản trị. Thà không
// cho máy chủ chạy còn hơn chạy mà tưởng là an toàn.

import crypto from 'node:crypto';

/** Các giá trị mẫu trong .env.example. Dùng nguyên si thì coi như chưa đặt. */
const GIA_TRI_MAU = new Set([
  'doi-mat-khau-nay',
  'doi-thanh-chuoi-ngau-nhien-that-dai',
  'mat-khau-cua-ban',
  'mot-chuoi-ngau-nhien-that-dai',
  'thay-bang-chuoi-ngau-nhien',
  'changeme',
  'change-me',
  'secret',
  'password',
]);

export const laGiaTriMau = (v) => GIA_TRI_MAU.has(String(v || '').trim().toLowerCase());

/** Gợi ý một khoá ngẫu nhiên để người dùng chép vào .env. */
export const khoaNgauNhien = () => crypto.randomBytes(48).toString('base64url');

/**
 * @param {{ADMIN_PASSWORD:string, SESSION_SECRET:string, secretTuSinh:boolean, production:boolean, trustProxy:boolean}} c
 * @returns {{loi:string[], canhBao:string[]}}
 */
export function kiemTraCauHinh(c) {
  const loi = [];
  const canhBao = [];

  if (laGiaTriMau(c.SESSION_SECRET)) {
    loi.push(
      'SESSION_SECRET dang la gia tri mau cua .env.example.\n' +
      '  Gia tri do nam san trong kho ma nguon, ai cung doc duoc. Biet no thi\n' +
      '  nguoi ngoai tu ky duoc cookie dang nhap cua BAT KY tai khoan nao,\n' +
      '  va vao thang trang quan tri. Phai doi truoc khi chay.',
    );
  } else if (!c.secretTuSinh && String(c.SESSION_SECRET).length < 32) {
    loi.push('SESSION_SECRET qua ngan (can it nhat 32 ky tu).');
  }

  if (c.ADMIN_PASSWORD && laGiaTriMau(c.ADMIN_PASSWORD)) {
    loi.push(
      'ADMIN_PASSWORD dang la gia tri mau cua .env.example.\n' +
      '  Ai doc kho ma nguon cung dang nhap duoc trang quan tri.',
    );
  } else if (c.ADMIN_PASSWORD && c.ADMIN_PASSWORD.length < 12) {
    canhBao.push('ADMIN_PASSWORD ngan duoi 12 ky tu, nen dat dai hon.');
  }

  if (c.production) {
    if (c.secretTuSinh) {
      loi.push('Chay that ma khong dat SESSION_SECRET: khoi dong lai la moi nguoi bi dang xuat.');
    }
    if (!c.trustProxy) {
      canhBao.push(
        'NODE_ENV=production ma TRUST_PROXY=0. Chay sau Nginx/Cloudflare thi moi\n' +
        '       nguoi se chung mot dia chi IP, nen gioi han so lan goi tinh sai.\n' +
        '       Dat TRUST_PROXY=1 khi da chac chan co may chu dem phia truoc.',
      );
    }
  } else if (c.secretTuSinh) {
    canhBao.push('Chua dat SESSION_SECRET nen dang dung khoa tam; khoi dong lai se phai dang nhap lai.');
  }

  return { loi, canhBao };
}

/** In kết quả ra màn hình, và dừng hẳn nếu có lỗi nặng. */
export function ganhCong(ketQua) {
  for (const w of ketQua.canhBao) console.log('Luu y: ' + w);

  if (!ketQua.loi.length) return;

  console.error('');
  console.error('==========================================================');
  console.error(' KHONG KHOI DONG DUOC — cau hinh khong an toan');
  console.error('==========================================================');
  for (const e of ketQua.loi) console.error(' * ' + e);
  console.error('');
  console.error(' Sua trong server/.env roi chay lai. Lay chuoi ngau nhien:');
  console.error('');
  console.error('   SESSION_SECRET=' + khoaNgauNhien());
  console.error('');
  console.error(' Doi SESSION_SECRET se dang xuat tat ca phien hien co.');
  console.error('==========================================================');
  console.error('');
  process.exit(1);
}
