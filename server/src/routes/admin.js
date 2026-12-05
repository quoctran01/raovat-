import express from 'express';
import { db, rowToAd } from '../db.js';
import { AD_DAYS } from '../config.js';
import {
  checkPassword, makeToken, setAdminCookie, clearAdminCookie, requireAdmin,
} from '../lib/auth.js';
import { rateLimit } from '../lib/rateLimit.js';
import { parseListQuery } from '../lib/validate.js';
import { normalize } from '../lib/text.js';
import { ash } from '../lib/ash.js';

export const router = express.Router();
const DAY_MS = 86_400_000;

/* POST /api/admin/login */
router.post(
  '/admin/login',
  rateLimit('admin-login', 10, 15 * 60 * 1000, 'Nhập sai nhiều lần. Xin thử lại sau 15 phút.'),
  (req, res) => {
    if (!checkPassword(req.body?.password)) {
      return res.status(401).json({ code: 'bad_password', error: 'Mật khẩu không đúng.' });
    }
    // Mã chỉ đi trong cookie HttpOnly, không trả vào thân câu trả lời. Trả ra
    // thì nó lọt vào nhật ký của máy chủ đệm, vào lịch sử công cụ gỡ lỗi, và
    // JavaScript của trang đọc được — mất hết ý nghĩa của HttpOnly.
    setAdminCookie(res, makeToken());
    res.json({ ok: true });
  },
);

/* POST /api/admin/logout */
router.post('/admin/logout', (req, res) => {
  clearAdminCookie(res);
  res.json({ ok: true });
});

/* GET /api/admin/me — kiểm tra phiên còn hiệu lực */
router.get('/admin/me', requireAdmin, (req, res) => res.json({ ok: true, via: req.adminVia }));

/* GET /api/admin/stats */
router.get('/admin/stats', requireAdmin, ash(async (req, res) => {
  const now = Date.now();
  const one = async (sql, ...p) => Number((await db.prepare(sql).get(...p))?.n || 0);

  // Tám con số này không phụ thuộc nhau, nên hỏi cùng lúc. Hỏi lần lượt thì
  // là tám vòng đi-về qua mạng xếp hàng nối đuôi, và trang quản trị tải lâu
  // gấp tám lần mà chẳng vì lý do gì.
  const [live, hidden, expired, featured, today, reported, openReports, views] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM ads WHERE status='live' AND expires_at > ?", now),
    one("SELECT COUNT(*) AS n FROM ads WHERE status='hidden'"),
    one("SELECT COUNT(*) AS n FROM ads WHERE status='live' AND expires_at <= ?", now),
    one("SELECT COUNT(*) AS n FROM ads WHERE status='live' AND featured=1 AND expires_at > ?", now),
    one('SELECT COUNT(*) AS n FROM ads WHERE created_at > ?', now - DAY_MS),
    one('SELECT COUNT(*) AS n FROM ads WHERE reports > 0'),
    one('SELECT COUNT(*) AS n FROM reports WHERE handled = 0'),
    one('SELECT COALESCE(SUM(views),0) AS n FROM ads'),
  ]);

  res.json({ live, hidden, expired, featured, today, reported, openReports, views });
}));

/* GET /api/admin/ads?status=all|live|hidden|expired|reported */
router.get('/admin/ads', requireAdmin, ash(async (req, res) => {
  const f = parseListQuery(req.query);
  const status = String(req.query.status || 'all');
  const now = Date.now();

  const where = [];
  const params = [];
  if (status === 'live') { where.push("status='live'", 'expires_at > ?'); params.push(now); }
  else if (status === 'hidden') where.push("status='hidden'");
  else if (status === 'expired') { where.push("status='live'", 'expires_at <= ?'); params.push(now); }
  else if (status === 'reported') where.push('reports > 0');

  const words = normalize(f.q).split(' ').filter((w) => w.length >= 2).slice(0, 4);
  for (const w of words) { where.push('search_text LIKE ?'); params.push(`% ${w}%`); }
  if (f.cat) { where.push('cat = ?'); params.push(f.cat); }

  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n FROM ads ${sql}`).get(...params))?.n || 0);
  const perPage = Math.min(48, f.perPage);

  const items = (await db
    .prepare(
      `SELECT a.*, u.email_verified AS poster_verified, u.email AS poster_email
       FROM ads a LEFT JOIN users u ON u.id = a.user_id
       ${sql.replace(/\b(status|expires_at|reports|search_text|cat)\b/g, 'a.$1')}
       ORDER BY a.reports DESC, a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, perPage, (f.page - 1) * perPage))
    .map((r) => {
      const ad = rowToAd(r, { includePrivate: true });
      ad.expired = Number(r.expires_at) <= now;
      ad.posterVerified = r.poster_verified === null ? null : !!r.poster_verified;
      ad.posterEmail = r.poster_email || '';
      return ad;
    });

  res.json({ items, total, page: f.page, perPage, hasMore: f.page * perPage < total });
}));

/* PATCH /api/admin/ads/:id — ẩn, hiện, đánh dấu nổi bật, gia hạn */
router.patch('/admin/ads/:id', requireAdmin, ash(async (req, res) => {
  const id = String(req.params.id);
  const row = await db.prepare('SELECT * FROM ads WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ code: 'ad_not_found', error: 'Không tìm thấy tin này.' });

  const sets = [];
  const params = [];
  if (req.body.status === 'live' || req.body.status === 'hidden') {
    sets.push('status = ?'); params.push(req.body.status);
  }
  if (typeof req.body.featured === 'boolean') {
    sets.push('featured = ?'); params.push(req.body.featured ? 1 : 0);
  }
  if (req.body.renew === true) {
    sets.push('expires_at = ?'); params.push(Math.max(Date.now(), Number(row.expires_at)) + AD_DAYS * DAY_MS);
  }
  if (req.body.clearReports === true) {
    sets.push('reports = 0');
    await db.prepare('UPDATE reports SET handled = 1 WHERE ad_id = ?').run(id);
  }
  if (!sets.length) return res.status(400).json({ error: 'Không có gì để cập nhật.' });

  sets.push('updated_at = ?'); params.push(Date.now());
  await db.prepare(`UPDATE ads SET ${sets.join(', ')} WHERE id = ?`).run(...params, id);

  res.json({ ad: rowToAd(await db.prepare('SELECT * FROM ads WHERE id = ?').get(id), { includePrivate: true }) });
}));

/* DELETE /api/admin/ads/:id */
router.delete('/admin/ads/:id', requireAdmin, ash(async (req, res) => {
  const id = String(req.params.id);
  const info = await db.prepare('DELETE FROM ads WHERE id = ?').run(id);
  await db.prepare('DELETE FROM reports WHERE ad_id = ?').run(id);
  if (!info.changes) return res.status(404).json({ code: 'ad_not_found', error: 'Không tìm thấy tin này.' });
  res.json({ ok: true });
}));

/* GET /api/admin/reports */
router.get('/admin/reports', requireAdmin, ash(async (req, res) => {
  const items = (await db
    .prepare(
      `SELECT r.id, r.ad_id AS adId, r.reason, r.note, r.handled, r.created_at AS createdAt,
              a.title, a.cat, a.city, a.status
       FROM reports r LEFT JOIN ads a ON a.id = r.ad_id
       ORDER BY r.handled ASC, r.created_at DESC LIMIT 200`,
    )
    .all())
    .map((r) => ({ ...r, handled: !!r.handled, createdAt: Number(r.createdAt) }));
  res.json({ items });
}));
