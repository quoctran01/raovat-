import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { put } from '@vercel/blob';
import { BLOB_PREFIX } from '../config.js';
import { rateLimit } from '../lib/rateLimit.js';
import { ash } from '../lib/ash.js';
import { requireVerified } from './auth.js';

export const router = express.Router();

/**
 * Giới hạn mỗi hình.
 *
 * Vercel chỉ cho thân yêu cầu tối đa 4,5 MB, tính cả bốn hình gộp lại. Vì vậy
 * trình duyệt thu nhỏ hình trước khi gửi (xem web/src/lib/anh.js) — sau khi
 * thu nhỏ thì mỗi hình thường vài trăm KB. Mức 4 MB dưới đây chỉ là lưới an
 * toàn cho trường hợp hình lọt qua mà chưa thu nhỏ.
 */
const MAX_BYTES = 4 * 1024 * 1024;
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/**
 * Mấy byte đầu của tệp có đúng là hình JPG, PNG hay WEBP không.
 * JPG: FF D8 FF | PNG: 89 50 4E 47 0D 0A 1A 0A | WEBP: "RIFF"…"WEBP"
 *
 * Trước đây đọc từ tệp đã nằm trên đĩa; giờ hình không còn chạm đĩa nữa nên
 * soi thẳng trong bộ nhớ.
 */
function laHinhThat(b) {
  if (!b || b.length < 12) return false;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return true;
  return false;
}

// Giữ hình trong bộ nhớ rồi đẩy sang Vercel Blob. Không ghi xuống đĩa nữa:
// hệ tệp trên Vercel là chỉ-đọc, mà dù ghi được thì lần triển khai sau cũng
// thay toàn bộ thư mục, nên hình của người dùng sẽ biến mất.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 4 },
  fileFilter: (req, file, cb) => {
    if (!EXT[file.mimetype]) {
      return cb(new Error('Chỉ nhận hình JPG, PNG hoặc WEBP.'));
    }
    cb(null, true);
  },
});

/** Chạy multer dưới dạng promise để dùng được với async/await. */
function nhanTep(req, res) {
  return new Promise((ok, loi) => {
    upload.array('images', 4)(req, res, (e) => (e ? loi(e) : ok()));
  });
}

/**
 * POST /api/uploads  (multipart, field "images", tối đa 4 tập tin)
 * Trả về { urls: ["https://….public.blob.vercel-storage.com/raovat/xxx.jpg", …] }
 */
router.post(
  '/uploads',
  // Chỉ người đã mở tài khoản và xác minh email mới tải hình lên được, đúng
  // như điều kiện để đăng tin. Mở cho khách lạ thì kho hình thành chỗ chứa
  // tập tin miễn phí cho bất kỳ ai trên mạng, và hoá đơn thì mình trả.
  requireVerified,
  rateLimit('upload', 60, 60 * 60 * 1000, 'Bạn vừa tải lên nhiều hình. Xin thử lại sau một giờ.'),
  ash(async (req, res) => {
    try {
      await nhanTep(req, res);
    } catch (err) {
      const code =
        err.code === 'LIMIT_FILE_SIZE' ? 'upload_size'
          : err.code === 'LIMIT_FILE_COUNT' ? 'upload_count'
            : 'upload_type';
      return res.status(400).json({ code, error: err.message || 'Khong tai duoc hinh len.' });
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) return res.status(400).json({ code: 'upload_none', error: 'Chua chon hinh nao.' });

    // Content-Type là do bên gửi tự khai, không phải sự thật về nội dung tệp.
    // Soi mấy byte đầu để biết đây có đúng là hình hay không; không kiểm thì
    // kho hình thành chỗ chứa tệp bất kỳ, phát tán dưới tên miền của mình.
    if (files.some((f) => !laHinhThat(f.buffer))) {
      return res.status(400).json({ code: 'upload_type', error: 'Tap tin khong phai hinh JPG, PNG hoac WEBP.' });
    }

    // Tên tệp do máy chủ đặt, không lấy theo tên người dùng gửi lên: tên gốc
    // có thể chứa dấu chấm, dấu gạch chéo hay ký tự lạ.
    const urls = await Promise.all(
      files.map(async (f) => {
        const ten = `${BLOB_PREFIX}/${crypto.randomBytes(12).toString('hex')}${EXT[f.mimetype]}`;
        const b = await put(ten, f.buffer, {
          access: 'public',
          contentType: f.mimetype,
          addRandomSuffix: false,
          cacheControlMaxAge: 60 * 60 * 24 * 365,
        });
        return b.url;
      }),
    );

    res.json({ urls });
  }),
);
