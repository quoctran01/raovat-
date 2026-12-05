import crypto from 'node:crypto';
import { ADMIN_PASSWORD, ADMIN_EMAILS, SESSION_SECRET } from '../config.js';
import { can } from './roles.js';

const COOKIE = 'rv_admin';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Khoá ký phiên quản trị trộn thêm mật khẩu quản trị đang dùng. Nhờ vậy đổi
// ADMIN_PASSWORD là mọi cookie quản trị đã phát hết hiệu lực ngay — nếu không
// thì mã cũ còn sống đủ 7 ngày, và cách duy nhất để thu hồi là đổi cả
// SESSION_SECRET, tức là đá luôn mọi người dùng thường ra ngoài.
const KHOA_QUAN_TRI = crypto
  .createHash('sha256')
  .update(`${SESSION_SECRET}\u0000admin\u0000${ADMIN_PASSWORD}`)
  .digest();

function sign(payload) {
  return crypto.createHmac('sha256', KHOA_QUAN_TRI).update(payload).digest('hex');
}

/** So sánh chuỗi không để lộ thời gian xử lý. */
function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function checkPassword(input) {
  if (!ADMIN_PASSWORD) return false;
  return safeEqual(input || '', ADMIN_PASSWORD);
}

export function makeToken() {
  const exp = Date.now() + TTL_MS;
  return `${exp}.${sign(String(exp))}`;
}

export function verifyToken(token) {
  const [expStr, mac] = String(token || '').split('.');
  if (!expStr || !mac) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return safeEqual(mac, sign(expStr));
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function setAdminCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${TTL_MS / 1000}; HttpOnly; SameSite=Lax${secure}`,
  );
}

export function clearAdminCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

/**
 * Chặn tuyến quản trị theo quyền (xem lib/roles.js). Qua được khi:
 *   - tài khoản đang đăng nhập có quyền `perm`, hoặc
 *   - có cookie của mật khẩu quản trị (ADMIN_PASSWORD) — đường dự phòng,
 *     được toàn quyền như admin.
 * Đã đăng nhập bằng tài khoản có vào được khu quản trị nhưng thiếu đúng quyền
 * này (vd. kiểm duyệt viên mở mục người dùng) thì trả 403 chứ không 401, để
 * trang không bật ra ô nhập mật khẩu.
 */
export function requirePermission(perm) {
  return (req, res, next) => {
    if (can(req.user, perm)) {
      req.adminVia = 'account';
      return next();
    }
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE] || req.headers['x-admin-token'];
    if (ADMIN_PASSWORD && verifyToken(token)) {
      req.adminVia = 'password';
      return next();
    }
    if (!ADMIN_PASSWORD && !ADMIN_EMAILS.length) {
      return res.status(503).json({
        code: 'admin_disabled',
        error: 'Chua dat ADMIN_PASSWORD trong tap tin .env cua may chu.',
      });
    }
    if (can(req.user, 'admin.access')) {
      return res.status(403).json({ code: 'forbidden', error: 'Ban khong co quyen lam viec nay.' });
    }
    return res.status(401).json({ code: 'admin_auth_required', error: 'Can dang nhap quan tri.' });
  };
}

/** Vào khu quản trị (kiểm duyệt viên trở lên). */
export const requireAdmin = requirePermission('admin.access');

/** Mã quản lý tin, người đăng dùng để sửa hoặc xoá tin của mình. */
export const newManageToken = () => crypto.randomBytes(24).toString('hex');

/** Mã tin. */
export const newAdId = () => crypto.randomBytes(6).toString('hex');
