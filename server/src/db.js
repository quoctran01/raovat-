import { createClient } from '@libsql/client';
import { TURSO } from './config.js';

/* ==========================================================================
   Tầng cơ sở dữ liệu: Turso (libSQL) thay cho node:sqlite.
   Câu SQL giữ nguyên vì libSQL vẫn là SQLite; chỉ có đường truyền là mạng,
   nên mọi lần gọi đều bất đồng bộ và chỗ gọi phải có await.

   Vì sao không còn node:sqlite: Vercel cho hàm chạy trên hệ tệp chỉ-đọc,
   mà SQLite ghi thẳng vào tệp. Ngay dòng "PRAGMA journal_mode = WAL" đã là
   một lệnh ghi, nên bản cũ chết từ lúc khởi động, chưa kịp nhận yêu cầu nào.
   ========================================================================== */

/**
 * Khởi tạo trễ, không tạo ngay lúc nạp module.
 *
 * Nạp module mà đã ném lỗi thì toàn bộ hàm chết theo, kể cả /api/health —
 * tức là lúc đi tìm nguyên nhân thì không còn tuyến nào trả lời để mà hỏi.
 * Để trễ thì máy chủ vẫn lên, /api/health vẫn báo còn sống, và chỉ những
 * tuyến thật sự cần cơ sở dữ liệu mới báo lỗi, kèm đúng câu cần đọc.
 */
let _client = null;

function layClient() {
  if (_client) return _client;
  if (!TURSO.url) {
    throw new Error(
      'Thieu TURSO_DATABASE_URL. Tren Vercel: them bien trong phan Environment Variables. '
      + 'Tren may minh: chay "vercel env pull .env.local" hoac dat bien trong server/.env.',
    );
  }
  _client = createClient({ url: TURSO.url, authToken: TURSO.authToken });
  return _client;
}

/** Đóng kết nối. Chỉ dùng cho mấy script chạy một lần rồi thoát. */
export function dongKetNoi() {
  _client?.close();
  _client = null;
}

/**
 * Dọn tham số trước khi gửi đi.
 *
 * libSQL từ chối `undefined`, còn mã gọi thì có chỗ truyền thiếu đối số hoặc
 * truyền `req.body.x` chưa kiểm. Đổi sang null ngay tại đây để một chỗ gọi
 * cẩu thả không thành lỗi 500 khó tìm. Boolean cũng đổi sang 0/1 cho đúng
 * cách SQLite lưu.
 */
function sachThamSo(args) {
  return args.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

/**
 * Hàng trả về của libSQL là đối tượng vừa truy cập được theo tên vừa theo chỉ
 * số. Trải nó bằng spread (`{...row}`) thì lẫn cả khoá số, nên dựng lại thành
 * đối tượng thuần theo đúng danh sách cột — mã phía trên có chỗ dùng spread.
 */
function thanhDoiTuong(kq) {
  const cot = kq.columns || [];
  return kq.rows.map((hang) => {
    const o = {};
    for (let i = 0; i < cot.length; i += 1) o[cot[i]] = hang[i];
    return o;
  });
}

async function thucThi(sql, args) {
  return layClient().execute({ sql, args: sachThamSo(args) });
}

/**
 * Giữ nguyên hình dạng API của node:sqlite — `db.prepare(sql).get(...)` —
 * để chỗ gọi chỉ phải thêm `await`, không phải viết lại từng câu truy vấn.
 */
export const db = {
  prepare(sql) {
    return {
      async get(...args) {
        const kq = await thucThi(sql, args);
        return thanhDoiTuong(kq)[0];
      },
      async all(...args) {
        return thanhDoiTuong(await thucThi(sql, args));
      },
      async run(...args) {
        const kq = await thucThi(sql, args);
        return {
          changes: Number(kq.rowsAffected || 0),
          lastInsertRowid:
            kq.lastInsertRowid === undefined || kq.lastInsertRowid === null
              ? null
              : Number(kq.lastInsertRowid),
        };
      },
    };
  },

  /** Nhiều câu lệnh cách nhau bằng dấu chấm phẩy. Dùng cho bước migrate. */
  async exec(sql) {
    await layClient().executeMultiple(sql);
  },
};

/**
 * Hàng trong cơ sở dữ liệu -> đối tượng cho API (ẩn các trường nội bộ).
 *
 * includePhone: trang hứa với người đăng là số điện thoại chỉ hiện sau khi
 * người xem bấm nút. Giữ được lời hứa đó thì danh sách tin KHÔNG được kèm số,
 * nếu không một lần gọi /api/ads là kéo được số của bốn tám người một lúc.
 * Chỉ trang chi tiết một tin, tin của chính mình, và trang quản trị mới kèm số.
 */
export function rowToAd(row, { includePrivate = false, includePhone = false } = {}) {
  if (!row) return null;
  const ad = {
    id: row.id,
    cat: row.cat,
    title: row.title,
    price: row.price === null || row.price === undefined ? null : Number(row.price),
    unit: row.unit || '',
    city: row.city,
    area: row.area || '',
    descr: row.descr,
    seller: row.seller,
    images: safeParse(row.images),
    featured: !!row.featured,
    status: row.status,
    views: Number(row.views || 0),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    expiresAt: Number(row.expires_at),
  };
  if (includePhone || includePrivate) ad.phone = row.phone;
  if (includePrivate) {
    ad.email = row.email || '';
    ad.reports = Number(row.reports || 0);
    ad.ip = row.ip || '';
    ad.manageToken = row.manage_token;
  }
  return ad;
}

function safeParse(json) {
  try {
    const v = JSON.parse(json || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
