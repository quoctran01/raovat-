// Giới hạn số lần gọi theo địa chỉ IP, lưu trong bộ nhớ của tiến trình.
// Đủ cho một máy chủ. Nếu chạy nhiều máy chủ thì nên chuyển sang Redis.

const buckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
}, 60_000).unref?.();

/**
 * Địa chỉ IP của người gọi.
 *
 * Chỉ đọc X-Forwarded-For khi đã bật TRUST_PROXY, vì header đó do người gọi
 * tự đặt. Tin nó lúc chạy trực tiếp thì ai cũng đổi được một dòng header là
 * thoát hết mọi giới hạn số lần gọi, và cột ip lưu trong cơ sở dữ liệu cũng
 * thành số liệu bịa.
 *
 * Bật TRUST_PROXY thì Express đã tự đọc X-Forwarded-For và bỏ vào req.ip rồi,
 * nên vẫn không cần tự đọc header.
 */
export function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function layO(name, req, windowMs) {
  const key = `${name}:${clientIp(req)}`;
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  return b;
}

function traLoiQuaNhanh(res, b, message) {
  const mins = Math.max(1, Math.ceil((b.resetAt - Date.now()) / 60_000));
  res.setHeader('Retry-After', String(Math.ceil((b.resetAt - Date.now()) / 1000)));
  res.status(429).json({
    code: 'rate_limited',
    retryMinutes: mins,
    error: message || `Ban thao tac qua nhanh. Xin thu lai sau ${mins} phut.`,
  });
}

/**
 * @param {string} name   tên nhóm giới hạn
 * @param {number} max    số lần tối đa trong một cửa sổ
 * @param {number} windowMs độ dài cửa sổ, tính bằng milli giây
 * @param {string} message câu thông báo khi vượt giới hạn
 */
export function rateLimit(name, max, windowMs, message) {
  return (req, res, next) => {
    const b = layO(name, req, windowMs);
    b.count += 1;
    if (b.count > max) return traLoiQuaNhanh(res, b, message);
    next();
  };
}

/**
 * Giống rateLimit nhưng chưa tính lần này vào hạn mức: chỉ chặn khi hạn mức
 * đã đầy, còn việc cộng thêm thì để tuyến tự gọi req.tinhMotLan() sau khi
 * làm xong việc.
 *
 * Dùng cho đăng tin. Đếm cả những lần gửi lên bị lỗi dữ liệu thì người điền
 * nhầm biểu mẫu năm lần là bị cấm đăng suốt một tiếng, dù chưa đăng được tin
 * nào — mà điền nhầm năm lần thì không khó.
 */
export function rateLimitOnSuccess(name, max, windowMs, message) {
  return (req, res, next) => {
    const b = layO(name, req, windowMs);
    if (b.count >= max) return traLoiQuaNhanh(res, b, message);
    req.tinhMotLan = () => { b.count += 1; };
    next();
  };
}
