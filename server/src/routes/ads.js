import express from 'express';
import { db, rowToAd } from '../db.js';
import { AD_DAYS, RESET_MINUTES, VERIFY_HOURS, MAIL_ENABLED } from '../config.js';
import { CATEGORIES, CITIES, PRICE_UNITS, expandCat, isValidCity, SUB_BY_ID } from '../lib/taxonomy.js';
import { parseListQuery, validateAd, LIMITS } from '../lib/validate.js';
import { normalize, clean, slugify } from '../lib/text.js';
import { newAdId, newManageToken } from '../lib/auth.js';
import { rateLimit, rateLimitOnSuccess, clientIp } from '../lib/rateLimit.js';
import { requireUser, requireVerified } from './auth.js';
import { ash } from '../lib/ash.js';

export const router = express.Router();

const DAY_MS = 86_400_000;
const bool = (b) => (b ? 1 : 0);

// Tên người đăng dành riêng cho tin chính thức/đồng bộ của trang. Người dùng
// đặt trùng là mạo danh, nên chặn (so khớp sau khi bỏ dấu, không phân biệt hoa thường).
const SELLER_DANH_RIENG = new Set(['goc rao vat viet', 'nguoi viet rao vat']);
const sellerBiCam = (s) => SELLER_DANH_RIENG.has(normalize(s));

/* ------------------------------------------------------------------ *
 * Đếm lượt xem: mỗi người một tin chỉ tính một lần trong 30 phút.
 * Không có chỗ chặn này thì bấm F5 mấy cái là số lượt xem tự phồng lên,
 * và chính chủ tin mở lại tin mình cũng làm số đó sai.
 * ------------------------------------------------------------------ */
const XEM_MS = 30 * 60_000;
const daXem = new Map();

setInterval(() => {
  const han = Date.now() - XEM_MS;
  for (const [k, t] of daXem) if (t <= han) daXem.delete(k);
}, 5 * 60_000).unref?.();

function demLuotXem(adId, ip) {
  const key = `${adId}:${ip}`;
  const now = Date.now();
  const truoc = daXem.get(key);
  if (truoc && now - truoc < XEM_MS) return false;
  daXem.set(key, now);
  return true;
}

/* ------------------------------------------------------------------ *
 * Xây câu lệnh lọc dùng chung cho danh sách và cho phép đếm
 * ------------------------------------------------------------------ */
function buildWhere(f) {
  const where = ['a.status = ?', 'a.expires_at > ?'];
  const params = ['live', Date.now()];

  if (f.ids && f.ids.length) {
    where.push(`a.id IN (${f.ids.map(() => '?').join(',')})`);
    params.push(...f.ids);
  }

  // Mục hoặc thành phố không có thật thì phải ra danh sách rỗng, không phải
  // bỏ qua bộ lọc. Bỏ qua thì một đường dẫn gõ sai hay mục đã xoá sẽ hiện ra
  // TOÀN BỘ bảng tin như thể đó là kết quả đúng của mục đó.
  if (f.cat) {
    const cats = expandCat(f.cat);
    if (!cats || !cats.length) return { sql: '0', params: [] };
    where.push(`a.cat IN (${cats.map(() => '?').join(',')})`);
    params.push(...cats);
  }
  if (f.city) {
    if (!isValidCity(f.city)) return { sql: '0', params: [] };
    where.push('(a.city = ? OR a.city = ?)');
    params.push(f.city, 'Toàn nước Mỹ');
  }
  if (f.pmin != null) {
    where.push('a.price IS NOT NULL AND a.price >= ?');
    params.push(f.pmin);
  }
  if (f.pmax != null) {
    where.push('a.price IS NOT NULL AND a.price <= ?');
    params.push(f.pmax);
  }
  if (f.featured) where.push('a.featured = 1');
  if (f.photo) where.push("a.images <> '[]'");

  // Tìm kiếm: mỗi từ phải có trong search_text (đã bỏ dấu)
  const words = normalize(f.q).split(' ').filter((w) => w.length >= 2).slice(0, 6);
  for (const w of words) {
    where.push('a.search_text LIKE ?');
    params.push(`% ${w}%`);   // khop tu dau moi tieng
  }
  return { sql: where.join(' AND '), params };
}

// Luôn có a.id ở cuối làm tiêu chí phụ: nhiều tin trùng mốc thời gian hoặc trùng giá,
// thiếu tiêu chí phụ thì thứ tự không cố định, lật trang sẽ thấy tin lặp và sót tin.
const ORDER = {
  new: 'a.created_at DESC, a.id DESC',
  old: 'a.created_at ASC, a.id ASC',
  asc: 'CASE WHEN a.price IS NULL THEN 1 ELSE 0 END ASC, a.price ASC, a.created_at DESC, a.id DESC',
  desc: 'CASE WHEN a.price IS NULL THEN 1 ELSE 0 END ASC, a.price DESC, a.created_at DESC, a.id DESC',
};

/* ------------------------------------------------------------------ *
 * GET /api/meta — mục rao vặt, thành phố và số tin từng mục
 * ------------------------------------------------------------------ */
router.get('/meta', ash(async (req, res) => {
  const now = Date.now();
  const rows = await db
    .prepare("SELECT cat, COUNT(*) AS n FROM ads WHERE status = 'live' AND expires_at > ? GROUP BY cat")
    .all(now);

  const bySub = {};
  for (const r of rows) bySub[r.cat] = Number(r.n);

  const byGroup = {};
  for (const g of CATEGORIES) {
    byGroup[g.id] = g.subs.reduce((sum, s) => sum + (bySub[s.id] || 0), 0);
  }

  const total = Object.values(bySub).reduce((a, b) => a + b, 0);
  const today = await db
    .prepare("SELECT COUNT(*) AS n FROM ads WHERE status = 'live' AND expires_at > ? AND created_at > ?")
    .get(now, now - DAY_MS);

  res.json({
    categories: CATEGORIES,
    cities: CITIES,
    units: PRICE_UNITS,
    limits: LIMITS,
    adDays: AD_DAYS,
    resetMinutes: RESET_MINUTES,
    verifyHours: VERIFY_HOURS,
    mailEnabled: MAIL_ENABLED,
    counts: { bySub, byGroup, total, today: Number(today?.n || 0), subCount: SUB_BY_ID.size },
  });
}));

/* ------------------------------------------------------------------ *
 * GET /api/ads — danh sách tin, có lọc và phân trang
 * ------------------------------------------------------------------ */
router.get('/ads', ash(async (req, res) => {
  const f = parseListQuery(req.query);
  const { sql, params } = buildWhere(f);

  const total = Number(
    (await db.prepare(`SELECT COUNT(*) AS n FROM ads a WHERE ${sql}`).get(...params))?.n || 0,
  );

  const items = (await db
    .prepare(
      `SELECT * FROM ads a WHERE ${sql} ORDER BY ${ORDER[f.sort]} LIMIT ? OFFSET ?`,
    )
    .all(...params, f.perPage, (f.page - 1) * f.perPage))
    .map((r) => rowToAd(r));

  res.json({ items, total, page: f.page, perPage: f.perPage, hasMore: f.page * f.perPage < total });
}));

/* ------------------------------------------------------------------ *
 * GET /api/ads/featured — tin nổi bật cho dải đầu trang
 * ------------------------------------------------------------------ */
router.get('/ads/featured', ash(async (req, res) => {
  const items = (await db
    .prepare(
      `SELECT * FROM ads WHERE status = 'live' AND expires_at > ? AND featured = 1
       ORDER BY created_at DESC, id DESC LIMIT 8`,
    )
    .all(Date.now()))
    .map((r) => rowToAd(r));
  res.json({ items });
}));

/* ------------------------------------------------------------------ *
 * GET /api/ads/:id — chi tiết một tin
 * ------------------------------------------------------------------ */
router.get('/ads/:id', ash(async (req, res) => {
  const row = await db.prepare('SELECT * FROM ads WHERE id = ?').get(String(req.params.id));
  if (!row || row.status !== 'live' || Number(row.expires_at) <= Date.now()) {
    return res.status(404).json({ code: 'ad_not_found', error: 'Tin này không còn hiển thị. Có thể tin đã hết hạn hoặc được xoá.' });
  }

  const ad = rowToAd(row, { includePhone: true });
  if (demLuotXem(row.id, clientIp(req))) {
    await db.prepare('UPDATE ads SET views = views + 1 WHERE id = ?').run(row.id);
    ad.views += 1;
  }
  ad.slug = slugify(ad.title);

  const sameCat = (await db
    .prepare(
      `SELECT * FROM ads WHERE status = 'live' AND expires_at > ? AND cat = ? AND id <> ?
       ORDER BY created_at DESC LIMIT 6`,
    )
    .all(Date.now(), ad.cat, ad.id))
    .map((r) => rowToAd(r));

  res.json({ ad, related: sameCat });
}));

/* ------------------------------------------------------------------ *
 * POST /api/ads — đăng tin mới
 * ------------------------------------------------------------------ */
router.post(
  '/ads',
  requireVerified,
  rateLimitOnSuccess('post-ad', 5, 60 * 60 * 1000),
  ash(async (req, res) => {
    const check = validateAd(req.body || {});
    if (!check.ok) return res.status(400).json({ code: 'invalid_data', error: 'Dữ liệu chưa hợp lệ.', fields: check.errors });

    const v = check.value;
    if (sellerBiCam(v.seller)) {
      return res.status(400).json({ code: 'invalid_data', error: 'Dữ liệu chưa hợp lệ.', fields: { seller: 'seller_reserved' } });
    }
    const now = Date.now();
    const id = newAdId();
    const manageToken = newManageToken();

    await db.prepare(
      `INSERT INTO ads (id, cat, title, price, unit, city, area, descr, seller, phone, email,
                        images, featured, status, search_text, manage_token, ip, user_id,
                        created_at, updated_at, expires_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id, v.cat, v.title, v.price, v.unit, v.city, v.area, v.descr, v.seller, v.phone, v.email,
      // featured do quản trị đặt, không nhận từ người đăng: tin mới luôn 0.
      JSON.stringify(v.images), 0, 'live', v.searchText, manageToken, clientIp(req),
      req.user.id,
      now, now, now + AD_DAYS * DAY_MS,
    );

    req.tinhMotLan();          // chỉ tin đăng được mới tính vào hạn mức mỗi giờ

    const ad = rowToAd(await db.prepare('SELECT * FROM ads WHERE id = ?').get(id), { includePhone: true });
    res.status(201).json({ ad });
  }),
);

/* ------------------------------------------------------------------ *
 * Chỉ chủ tin mới sửa, xoá hoặc gia hạn được. Quyền gắn với tài khoản.
 * ------------------------------------------------------------------ */
async function ownedAd(req, res) {
  if (!req.user) {
    res.status(401).json({ code: 'auth_required', error: 'Can dang nhap.' });
    return null;
  }
  const row = await db.prepare('SELECT * FROM ads WHERE id = ?').get(String(req.params.id));
  if (!row) {
    res.status(404).json({ code: 'ad_not_found', error: 'Khong tim thay tin nay.' });
    return null;
  }
  if (row.user_id !== req.user.id) {
    res.status(403).json({ code: 'not_your_ad', error: 'Tin nay khong phai cua ban.' });
    return null;
  }
  return row;
}

/* PATCH /api/ads/:id — sửa tin */
router.patch('/ads/:id', rateLimit('edit-ad', 40, 60 * 60 * 1000), ash(async (req, res) => {
  const row = await ownedAd(req, res);
  if (!row) return;

  const merged = {
    cat: req.body.cat ?? row.cat,
    title: req.body.title ?? row.title,
    priceMode: req.body.priceMode ?? (row.price === null ? 'ask' : row.price === 0 ? 'free' : 'num'),
    price: req.body.price ?? row.price,
    unit: req.body.unit ?? row.unit,
    city: req.body.city ?? row.city,
    area: req.body.area ?? row.area,
    descr: req.body.descr ?? row.descr,
    seller: req.body.seller ?? row.seller,
    phone: req.body.phone ?? row.phone,
    email: req.body.email ?? row.email,
    images: req.body.images ?? JSON.parse(row.images || '[]'),
    // featured do quản trị đặt: giữ nguyên giá trị hiện có, không nhận từ người đăng.
    featured: !!row.featured,
  };

  const check = validateAd(merged);
  if (!check.ok) return res.status(400).json({ code: 'invalid_data', error: 'Dữ liệu chưa hợp lệ.', fields: check.errors });

  const v = check.value;
  if (sellerBiCam(v.seller)) {
    return res.status(400).json({ code: 'invalid_data', error: 'Dữ liệu chưa hợp lệ.', fields: { seller: 'seller_reserved' } });
  }
  await db.prepare(
    `UPDATE ads SET cat=?, title=?, price=?, unit=?, city=?, area=?, descr=?, seller=?, phone=?,
                    email=?, images=?, featured=?, search_text=?, updated_at=?
     WHERE id = ?`,
  ).run(
    v.cat, v.title, v.price, v.unit, v.city, v.area, v.descr, v.seller, v.phone, v.email,
    JSON.stringify(v.images), bool(v.featured), v.searchText, Date.now(), row.id,
  );

  res.json({ ad: rowToAd(await db.prepare('SELECT * FROM ads WHERE id = ?').get(row.id), { includePhone: true }) });
}));

/* DELETE /api/ads/:id — xoá tin */
router.delete('/ads/:id', ash(async (req, res) => {
  const row = await ownedAd(req, res);
  if (!row) return;
  await db.prepare('DELETE FROM ads WHERE id = ?').run(row.id);
  await db.prepare('DELETE FROM reports WHERE ad_id = ?').run(row.id);
  res.json({ ok: true });
}));

/* POST /api/ads/:id/renew — gia hạn thêm AD_DAYS ngày */
router.post('/ads/:id/renew', rateLimit('renew', 20, 60 * 60 * 1000), ash(async (req, res) => {
  const row = await ownedAd(req, res);
  if (!row) return;
  const base = Math.max(Date.now(), Number(row.expires_at));
  await db.prepare('UPDATE ads SET expires_at = ?, updated_at = ? WHERE id = ?')
    .run(base + AD_DAYS * DAY_MS, Date.now(), row.id);
  res.json({ ad: rowToAd(await db.prepare('SELECT * FROM ads WHERE id = ?').get(row.id), { includePhone: true }) });
}));

/* ------------------------------------------------------------------ *
 * GET /api/my-ads — các tin của người đang đăng nhập
 * ------------------------------------------------------------------ */
router.get('/my-ads', requireUser, ash(async (req, res) => {
  const items = (await db
    .prepare('SELECT * FROM ads WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id))
    .map((r) => {
      const ad = rowToAd(r, { includePhone: true });
      ad.expired = Number(r.expires_at) <= Date.now();
      return ad;
    });
  res.json({ items });
}));

/* ------------------------------------------------------------------ *
 * POST /api/ads/:id/report — báo tin xấu
 * ------------------------------------------------------------------ */
const REASONS = ['lua-dao', 'sai-muc', 'trung-lap', 'ban-roi', 'khac'];

router.post(
  '/ads/:id/report',
  rateLimit('report', 10, 60 * 60 * 1000, 'Bạn đã báo nhiều tin liên tiếp. Xin thử lại sau.'),
  ash(async (req, res) => {
    const row = await db.prepare('SELECT id FROM ads WHERE id = ?').get(String(req.params.id));
    if (!row) return res.status(404).json({ code: 'ad_not_found', error: 'Không tìm thấy tin này.' });

    const ip = clientIp(req);

    // Một người báo đi báo lại cùng một tin thì vẫn chỉ là một lời báo.
    // Không chặn thì ai cũng tự tay đẩy số lần bị báo của tin người khác
    // lên cao, và ban quản trị đọc con số đó tưởng là nhiều người cùng báo.
    const daBao = await db
      .prepare('SELECT id FROM reports WHERE ad_id = ? AND ip = ? LIMIT 1')
      .get(row.id, ip);
    if (daBao) return res.json({ ok: true, daBaoRoi: true });

    const reason = REASONS.includes(req.body?.reason) ? req.body.reason : 'khac';
    await db.prepare('INSERT INTO reports (ad_id, reason, note, ip, created_at) VALUES (?,?,?,?,?)')
      .run(row.id, reason, clean(req.body?.note, 500), ip, Date.now());
    await db.prepare('UPDATE ads SET reports = reports + 1 WHERE id = ?').run(row.id);

    res.json({ ok: true });
  }),
);
