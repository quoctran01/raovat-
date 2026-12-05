import { ADMIN_EMAILS } from '../config.js';

/* ==========================================================================
   Phân quyền theo vai trò.

   Mỗi tài khoản có một vai trò (cột users.role). Quyền gắn vào vai trò chứ
   không gắn vào từng người, nên muốn thêm quyền cho cả nhóm chỉ sửa bảng
   QUYEN dưới đây.

     user  — người dùng thường: đăng tin, sửa tin của mình
     mod   — kiểm duyệt viên: xem/ẩn/xoá tin, xử lý báo cáo
     admin — quản trị viên: mọi quyền của mod, thêm quản lý người dùng

   Hai luật an toàn:
   - Chỉ tài khoản ĐÃ XÁC MINH email mới được hưởng vai trò trên `user`.
     Ai đó đăng ký trước bằng email của người khác (chưa chứng minh được là
     chủ hộp thư) thì không nhận được quyền gì.
   - Email trong ADMIN_EMAILS là "chủ trang": luôn là admin, không ai đổi
     được vai trò, kể cả admin khác. Nhờ vậy không thể tự khoá mình ra ngoài.
   ========================================================================== */

export const ROLES = ['user', 'mod', 'admin'];

const QUYEN = {
  'admin.access':  ['mod', 'admin'],   // vào được /quan-tri, xem thống kê
  'ads.moderate':  ['mod', 'admin'],   // ẩn/hiện, nổi bật, gia hạn, xoá tin
  'reports.view':  ['mod', 'admin'],   // xem và xử lý báo cáo
  'users.view':    ['admin'],          // xem danh sách tài khoản
  'users.manage':  ['admin'],          // đổi vai trò tài khoản
};

export const ALL_PERMISSIONS = Object.keys(QUYEN);

/** Chủ trang: email trong ADMIN_EMAILS và đã xác minh. */
export function isOwner(user) {
  return !!(user && user.email_verified && ADMIN_EMAILS.includes(String(user.email).toLowerCase()));
}

/** Vai trò đang có hiệu lực của một tài khoản (hàng trong bảng users). */
export function roleOf(user) {
  if (!user) return null;
  if (isOwner(user)) return 'admin';
  if (!user.email_verified) return 'user';
  return ROLES.includes(user.role) ? user.role : 'user';
}

export function can(user, perm) {
  const role = roleOf(user);
  return !!role && (QUYEN[perm] || []).includes(role);
}

export function permissionsOf(user) {
  return ALL_PERMISSIONS.filter((p) => can(user, p));
}
