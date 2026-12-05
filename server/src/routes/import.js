import express from 'express';
import crypto from 'node:crypto';
import { put } from '@vercel/blob';
import { db } from '../db.js';
import { AD_DAYS, BLOB_PREFIX, IMPORT_TOKEN } from '../config.js';
import { validateAd } from '../lib/validate.js';
import { buildSearchText } from '../lib/text.js';
import { SUB_BY_ID } from '../lib/taxonomy.js';
import { ash } from '../lib/ash.js';

/* ==========================================================================
   POST /api/import/ads — nhận tin chuyển sang từ nguoivietraovat.com
   (source 'nvrv', mặc định) hoặc từ các nhóm Facebook (source 'fb').

   Do script tools/dong-bo-nvrv/dong_bo.py gọi mỗi ngày. Không dành cho
   người dùng: phải kèm header  Authorization: Bearer <IMPORT_TOKEN>.
   Chưa đặt IMPORT_TOKEN thì tuyến này coi như không tồn tại (404).

   Thân yêu cầu: { ads: [ { sourceId, cat, title, priceMode, price, unit,
                             city, descr, seller, phone, postedAt,
                             sourceUrl, imageUrls: [] }, … ] }

   - Mã tin tính cố định từ sourceId (giống script import-raovat.js), nên
     chạy lại bao nhiêu lần cũng chỉ cập nhật, không sinh tin trùng. Tin mẫu
     đã nạp trước đây (số điện thoại giả) cũng được thay bằng dữ liệu thật.
   - Tin quản trị viên đã ẩn thì vẫn ẩn: lúc cập nhật không đụng cột status.
   - Hình: máy chủ tự tải từ nguoivietraovat.com rồi đẩy sang Vercel Blob,
     để khi trang cũ đóng cửa hình vẫn còn. Tin đã có hình thì không tải lại.
   ========================================================================== */

export const router = express.Router();

const DAY_MS = 86_400_000;
const MAX_ADS = 25;
const MAX_IMG_BYTES = 4 * 1024 * 1024;
const EXT = { jpg: 'jpg', png: 'png', webp: 'webp' };

/** So sánh chuỗi không để lộ thời gian xử lý. */
function safeEqual(a, b) {
  const ba = crypto.createHash('sha256').update(String(a)).digest();
  const bb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ba, bb);
}

function requireImportToken(req, res, next) {
  if (!IMPORT_TOKEN) return res.status(404).json({ error: 'Không có tuyến API này.' });
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (!m || !safeEqual(m[1].trim(), IMPORT_TOKEN)) {
    return res.status(401).json({ code: 'bad_token', error: 'Sai mã nhập tin.' });
  }
  next();
}

/** Loại tệp theo mấy byte đầu. Trả 'jpg' | 'png' | 'webp' | null. */
function loaiHinh(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/**
 * Chỉ tải hình từ đúng thư mục /Upload/ của trang cũ. Nhận địa chỉ tuỳ ý thì
 * tuyến này thành công cụ cho người ngoài sai máy chủ mình đi gọi chỗ khác.
 */
function laHinhTrangCu(s) {
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:')
      && /^(www\.)?nguoivietraovat\.com$/i.test(u.hostname)
      && /^\/upload\//i.test(u.pathname)
      && !/\/tn\//i.test(u.pathname);
  } catch {
    return false;
  }
}

/** Hình từ máy chủ ảnh của Facebook (scontent-*.xx.fbcdn.net), chỉ https. */
function laHinhFacebook(s) {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && /(^|\.)fbcdn\.net$/i.test(u.hostname);
  } catch {
    return false;
  }
}

/*
 * Các nguồn được phép nhập. Mỗi nguồn có dấu riêng ở cột ip để lần chạy sau
 * chỉ cập nhật tin do chính nguồn đó nạp, không đụng tin người dùng tự đăng.
 *   nvrv — tools/dong-bo-nvrv/dong_bo.py (mặc định khi không ghi source)
 *   fb   — fb-group-watcher (bài trong các nhóm Facebook)
 */
const NGUON = {
  nvrv: { mark: 'import:nvrv', idRe: /^\d{1,12}$/, hinhOk: laHinhTrangCu },
  fb: { mark: 'import:fb', idRe: /^[A-Za-z0-9_-]{1,40}$/, hinhOk: laHinhFacebook },
};

/** Tải một hình và đẩy sang Blob. Tên tệp cố định theo địa chỉ gốc. Lỗi thì trả null. */
async function chuyenHinh(src) {
  try {
    const r = await fetch(src, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_IMG_BYTES) return null;
    const loai = loaiHinh(buf);
    if (!loai) return null;
    const ten = crypto.createHash('sha256').update(src).digest('hex').slice(0, 24);
    const b = await put(`${BLOB_PREFIX}/${ten}.${EXT[loai]}`, buf, {
      access: 'public',
      contentType: loai === 'jpg' ? 'image/jpeg' : `image/${loai}`,
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    return b.url;
  } catch (e) {
    console.warn('[import] khong chuyen duoc hinh', src, e.message);
    return null;
  }
}

const upsert = `
  INSERT INTO ads (id, cat, title, price, unit, city, area, descr, seller, phone, email,
                   images, featured, status, search_text, manage_token, ip, user_id,
                   created_at, updated_at, expires_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET
    cat = excluded.cat, title = excluded.title, price = excluded.price, unit = excluded.unit,
    city = excluded.city, descr = excluded.descr, seller = excluded.seller,
    phone = excluded.phone, images = excluded.images, search_text = excluded.search_text,
    created_at = excluded.created_at, updated_at = excluded.updated_at,
    expires_at = excluded.expires_at
  WHERE ads.ip = excluded.ip`;

async function nhapMotTin(raw, voHinh) {
  const tenNguon = String(raw?.source || 'nvrv');
  const nguon = Object.hasOwn(NGUON, tenNguon) ? NGUON[tenNguon] : null;
  const sourceId = String(raw?.sourceId || '').trim();
  if (!nguon) return { sourceId, ketQua: 'loi', loi: { source: 'invalid' } };
  if (!nguon.idRe.test(sourceId)) return { sourceId, ketQua: 'loi', loi: { sourceId: 'invalid' } };

  const id = crypto.createHash('sha256').update(`${tenNguon}:${sourceId}`).digest('hex').slice(0, 12);
  const cu = await db.prepare('SELECT ip, images FROM ads WHERE id = ?').get(id);
  if (cu && cu.ip !== nguon.mark) return { sourceId, id, ketQua: 'bo-qua', lyDo: 'tin khong do script nap' };

  const kt = validateAd({ ...raw, images: [] });
  if (!kt.ok) return { sourceId, id, ketQua: 'loi', loi: kt.errors };
  const v = kt.value;

  // Hình: giữ hình đã chuyển từ lần trước, chưa có thì tải về.
  let images = [];
  try { images = JSON.parse(cu?.images || '[]'); } catch { images = []; }
  if (!images.length && !voHinh) {
    const nguonHinh = (Array.isArray(raw.imageUrls) ? raw.imageUrls : [])
      .map(String).filter(nguon.hinhOk).slice(0, 4);
    images = (await Promise.all(nguonHinh.map(chuyenHinh))).filter(Boolean);
  }

  const searchText = buildSearchText(v, SUB_BY_ID.get(v.cat)?.sub.name || '');
  const now = Date.now();
  const posted = Number(raw.postedAt);
  const createdAt = Number.isFinite(posted) && posted > 0 && posted <= now ? posted : now;

  await db.prepare(upsert).run(
    id, v.cat, v.title, v.price, v.unit, v.city, v.area, v.descr, v.seller, v.phone, '',
    // status chỉ áp dụng lúc thêm mới; lúc cập nhật không đụng tới (tin admin đã ẩn vẫn ẩn)
    JSON.stringify(images), 0, raw.status === 'hidden' ? 'hidden' : 'live', searchText,
    crypto.randomBytes(24).toString('hex'), nguon.mark, '',
    createdAt, now, createdAt + AD_DAYS * DAY_MS,
  );
  return { sourceId, id, ketQua: cu ? 'cap-nhat' : 'them', soHinh: images.length };
}

router.post('/import/ads', requireImportToken, ash(async (req, res) => {
  const ads = Array.isArray(req.body?.ads) ? req.body.ads : null;
  if (!ads || !ads.length) return res.status(400).json({ error: 'Thieu danh sach ads.' });
  if (ads.length > MAX_ADS) return res.status(400).json({ error: `Toi da ${MAX_ADS} tin moi lan.` });
  const voHinh = req.query.khongHinh === '1';

  const ketQua = await Promise.all(ads.map(async (a) => {
    try {
      return await nhapMotTin(a, voHinh);
    } catch (e) {
      console.error('[import]', a?.sourceId, e);
      return { sourceId: String(a?.sourceId || ''), ketQua: 'loi', loi: { server: e.message } };
    }
  }));
  res.json({ ketQua });
}));

/* GET /api/import/ping — kiểm mã trước khi chạy cả lượt dài */
router.get('/import/ping', requireImportToken, (req, res) => res.json({ ok: true }));
