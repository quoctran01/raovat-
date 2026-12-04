import { isValidCity, isValidSubCat, PRICE_UNITS, SUB_BY_ID } from './taxonomy.js';
import { buildSearchText, clean, normalizePhone } from './text.js';
import { BLOB_BASE_URL, BLOB_PREFIX } from '../config.js';

export const LIMITS = {
  title: { min: 12, max: 120 },
  descr: { min: 30, max: 4000 },
  seller: { min: 2, max: 60 },
  area: { max: 80 },
  email: { max: 120 },
  price: { max: 100_000_000 },
  images: { max: 4 },
};

/** Đường dẫn trong kho hình, đúng dạng tên do máy chủ tự đặt. */
const DUONG_DAN_HINH = new RegExp(`^/${BLOB_PREFIX}/[a-f0-9]{24}\\.(jpg|jpeg|png|webp)$`);

/** Tên miền kho hình khi chưa ghim BLOB_BASE_URL. */
const KHO_BLOB = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;

/**
 * Đường dẫn hình này có đúng do trang mình phát ra hay không.
 *
 * Phải ghim cả tên miền, không chỉ kiểm hình dạng đường dẫn. Chỉ kiểm hình
 * dạng thì ai cũng gửi lên được địa chỉ hình nằm trong kho Blob của riêng họ,
 * và tin rao trên trang mình đi hiện hình từ kho người khác — họ thay hình
 * lúc nào mình không hay, kể cả thay bằng thứ không nên hiện ra ở đây.
 *
 * Bỏ bước kiểm tệp có thật hay không (trước đây là fs.existsSync). Bước đó
 * chưa bao giờ là một chốt an ninh — hình nào đang có cũng qua được, kể cả
 * hình của người khác. Nó chỉ tránh được tin rao có hình hỏng, mà cái giá
 * bây giờ là thêm một vòng đi-về qua mạng cho mỗi hình.
 */
function laHinhCuaTrang(s) {
  let u;
  try {
    u = new URL(s);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.search || u.hash || u.username || u.password) return false;
  if (BLOB_BASE_URL) {
    let ghim;
    try {
      ghim = new URL(BLOB_BASE_URL);
    } catch {
      return false;
    }
    if (u.host !== ghim.host) return false;
  } else if (!KHO_BLOB.test(u.host)) {
    return false;
  }
  return DUONG_DAN_HINH.test(u.pathname);
}

/**
 * Đọc giá người dùng nhập. Trả về số nguyên đô la, hoặc null nếu không đọc được.
 *
 * Chỉ bỏ dấu đô, dấu phẩy ngàn và khoảng trắng, rồi đòi phần còn lại đúng là
 * MỘT con số. Không được gom hết chữ số lại với nhau: làm vậy thì "1800-2000"
 * thành 18.002.000, "1.5" thành 15, "-500" thành 500 — sai mà không ai báo.
 * Thà bắt người ta nhập lại một con số còn hơn đăng lên một cái giá bịa.
 */
export function readPrice(input) {
  const s = String(input == null ? '' : input).replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Kiểm tra và làm sạch dữ liệu một tin rao.
 * Trả về { ok:true, value } hoặc { ok:false, errors:{ field: 'ma_loi' } }.
 * Lỗi trả về dưới dạng mã, giao diện tự dịch sang thứ tiếng người dùng chọn.
 */
export function validateAd(body) {
  const errors = {};
  const v = {};

  // Mục rao vặt
  v.cat = String(body.cat || '').trim();
  if (!isValidSubCat(v.cat)) errors.cat = 'cat_required';

  // Tiêu đề
  v.title = clean(body.title, LIMITS.title.max);
  if (v.title.length < LIMITS.title.min) errors.title = 'title_short';

  // Giá: null = thoả thuận, 0 = miễn phí, số > 0 = giá cụ thể
  const priceMode = String(body.priceMode || 'num');
  if (priceMode === 'ask') {
    v.price = null;
  } else if (priceMode === 'free') {
    v.price = 0;
  } else {
    const n = readPrice(body.price);
    if (n === null) errors.price = 'price_required';
    else if (n > LIMITS.price.max) errors.price = 'price_too_big';
    else v.price = n;
  }

  // Đơn vị giá
  v.unit = String(body.unit || '');
  if (!PRICE_UNITS.includes(v.unit)) v.unit = '';
  if (v.price === null || v.price === 0) v.unit = '';

  // Khu vực
  v.city = String(body.city || '').trim();
  if (!isValidCity(v.city)) errors.city = 'city_required';
  v.area = clean(body.area, LIMITS.area.max);

  // Mô tả
  v.descr = clean(body.descr, LIMITS.descr.max);
  if (v.descr.length < LIMITS.descr.min) errors.descr = 'descr_short';

  // Người đăng
  v.seller = clean(body.seller, LIMITS.seller.max);
  if (v.seller.length < LIMITS.seller.min) errors.seller = 'seller_required';

  const phone = normalizePhone(body.phone);
  if (!phone) errors.phone = 'phone_invalid';
  else v.phone = phone;

  v.email = clean(body.email, LIMITS.email.max);
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) {
    errors.email = 'email_invalid';
  }

  // Hình: chỉ nhận đường dẫn do chính kho hình của trang này phát ra
  const raw = Array.isArray(body.images) ? body.images : [];
  v.images = raw
    .map((s) => String(s || '').trim())
    .filter(laHinhCuaTrang)
    .slice(0, LIMITS.images.max);

  v.featured = body.featured === true || body.featured === 'true' || body.featured === 1;

  if (Object.keys(errors).length) return { ok: false, errors };

  const catName = SUB_BY_ID.get(v.cat)?.sub.name || '';
  v.searchText = buildSearchText(v, catName);
  return { ok: true, value: v };
}

/** Kiểm tra tham số lọc của danh sách tin. */
export function parseListQuery(q) {
  const toInt = (x, def = null) => {
    // Không còn chữ số nào (vd "abc") thì coi như không lọc, đừng hiểu thành 0
    const d = String(x == null ? '' : x).replace(/[^\d]/g, '');
    const n = Number(d);
    return d !== '' && Number.isFinite(n) ? n : def;
  };
  const page = Math.max(1, Math.min(500, toInt(q.page, 1) || 1));
  const perPage = Math.max(1, Math.min(48, toInt(q.perPage, 12) || 12));
  const sort = ['new', 'old', 'asc', 'desc'].includes(q.sort) ? q.sort : 'new';
  // Danh sách mã tin, dùng cho bộ lọc "tin tôi đã lưu" vì danh sách lưu nằm ở máy người dùng
  const ids = String(q.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9]{1,24}$/i.test(s))
    .slice(0, 300);

  return {
    q: clean(q.q, 80),
    ids,
    cat: String(q.cat || '').trim(),
    city: String(q.city || '').trim(),
    pmin: toInt(q.pmin),
    pmax: toInt(q.pmax),
    featured: q.featured === '1' || q.featured === 'true',
    photo: q.photo === '1' || q.photo === 'true',
    sort,
    page,
    perPage,
  };
}
