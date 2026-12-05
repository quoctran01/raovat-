import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { kiemTraCauHinh, ganhCong } from './lib/guard.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

export const PORT = Number(process.env.PORT || 4000);
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
export const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'raovat.db');
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, 'uploads');

/** Thư mục chứa bản build của frontend. Có thì máy chủ phục vụ luôn trang web. */
export const WEB_DIST = process.env.WEB_DIST || path.resolve(ROOT, '..', 'web', 'dist');

/** Số ngày tin hiển thị trước khi hết hạn. */
export const AD_DAYS = Number(process.env.AD_DAYS || 30);

/** Mật khẩu trang quản trị. Bắt buộc đặt trong .env khi chạy thật. */
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// Tài khoản người dùng có quyền quản trị, ngăn bằng dấu phẩy. Chỉ có hiệu lực
// khi email của tài khoản đã xác minh (xem isAdminUser trong lib/auth.js).
export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

/** Khoá ký phiên quản trị. Không đặt thì sinh tạm, khởi động lại là phải đăng nhập lại. */
export const SECRET_TU_SINH = !process.env.SESSION_SECRET;
export const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

/** Nguồn được phép gọi API khi chạy tách frontend/backend. */
export const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const TRUST_PROXY = process.env.TRUST_PROXY === '1';

/** Địa chỉ công khai của trang, dùng để dựng đường dẫn trong email. */
export const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');

/** Thư đi. Chưa khai báo thì email chỉ được ghi vào data/emails.log. */
export const MAIL = {
  host: process.env.SMTP_HOST || '',
  port: Number(process.env.SMTP_PORT || 587),
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  from: process.env.MAIL_FROM || 'Goc Rao Vat Viet <no-reply@gocraovatviet.com>',
};

/** Đã khai báo đủ để gửi thư thật hay chưa. Chưa thì thư chỉ ghi vào data/emails.log. */
export const MAIL_ENABLED = !!(process.env.SMTP_HOST && process.env.SMTP_USER);

/** Số phút đường dẫn đặt lại mật khẩu còn hiệu lực. */
export const RESET_MINUTES = Number(process.env.RESET_MINUTES || 60);

/** Số giờ đường dẫn xác minh email còn hiệu lực. */
export const VERIFY_HOURS = Number(process.env.VERIFY_HOURS || 48);

/** Bắt xác minh email trước khi cho đăng tin. Đặt 0 để tắt. */
export const REQUIRE_VERIFIED = process.env.REQUIRE_VERIFIED !== '0';

export const PRODUCTION = process.env.NODE_ENV === 'production';

/** Đang chạy trên Vercel hay trên máy mình. Quyết định nhiều thứ bên dưới. */
export const TREN_VERCEL = !!process.env.VERCEL;

/**
 * Cơ sở dữ liệu Turso (libSQL). Trên Vercel do tích hợp Turso tự đặt biến.
 * Chấp nhận vài cách gọi tên vì tích hợp từng đổi tiền tố.
 */
export const TURSO = {
  url: process.env.TURSO_DATABASE_URL || process.env.TURSO_URL || process.env.LIBSQL_URL || '',
  authToken:
    process.env.TURSO_AUTH_TOKEN || process.env.TURSO_TOKEN || process.env.LIBSQL_AUTH_TOKEN || '',
};

/**
 * Kho hình Vercel Blob.
 *
 * BLOB_BASE_URL ghim đúng tên miền của kho hình của trang này. Không ghim thì
 * ai cũng gửi lên được đường dẫn tới kho Blob của chính họ, và trang mình đi
 * hiện hình từ kho người khác — họ đổi hình lúc nào mình không biết.
 */
export const BLOB_BASE_URL = (process.env.BLOB_BASE_URL || '').replace(/\/+$/, '');

/**
 * Mã cho script chuyển tin từ nguoivietraovat.com (POST /api/import/ads).
 * Để trống thì tuyến đó tắt hẳn. Đặt một chuỗi ngẫu nhiên dài:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */
export const IMPORT_TOKEN = (process.env.IMPORT_TOKEN || '').trim();

/** Tiền tố đường dẫn trong kho Blob. */
export const BLOB_PREFIX = 'raovat';

// Hệ tệp của Vercel là chỉ-đọc, nên mkdir ở đây sẽ ném EROFS ngay lúc nạp
// module và hàm chết trước khi nhận được yêu cầu nào. Trên máy mình thì vẫn
// cần hai thư mục này, nên cứ thử rồi bỏ qua nếu không tạo được.
for (const dir of [DATA_DIR, UPLOAD_DIR]) {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* he tep chi-doc, khong sao */
  }
}

// Chặn ngay tại đây, trước khi bất kỳ tuyến nào được nạp: chạy với khoá ký mẫu
// thì toàn bộ phần đăng nhập chỉ là hình thức.
const kq = kiemTraCauHinh({
  ADMIN_PASSWORD,
  SESSION_SECRET,
  secretTuSinh: SECRET_TU_SINH,
  production: PRODUCTION,
  trustProxy: TRUST_PROXY,
});
ganhCong(kq);
