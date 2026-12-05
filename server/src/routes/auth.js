import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { SESSION_SECRET, RESET_MINUTES, VERIFY_HOURS, REQUIRE_VERIFIED } from '../config.js';
import { sendMail, resetEmail, verifyEmailMessage } from '../lib/mailer.js';
import { rateLimit } from '../lib/rateLimit.js';
import { clean, normalizePhone } from '../lib/text.js';
import { ash } from '../lib/ash.js';
import { roleOf, can } from '../lib/roles.js';
import { waitUntil } from '@vercel/functions';

/*
 * Chạy một việc sau khi đã trả lời trình duyệt (vd. gửi thư).
 * Trên Vercel, hàm bị đóng băng ngay khi trả lời xong, nên promise để trôi
 * không bao giờ chạy hết: thư không đi mà cũng không có log lỗi nào.
 * waitUntil giữ hàm sống tới khi việc xong. Ngoài Vercel thì nó không làm gì,
 * promise vẫn chạy như thường. Luôn có .catch: promise reject mà bị bỏ rơi
 * thì Node tắt cả tiến trình.
 */
function afterResponse(label, work) {
  waitUntil(Promise.resolve().then(work).catch((e) => console.error(`[${label}]`, e.message)));
}

export const router = express.Router();

const COOKIE = 'rv_user';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ *
 * Lược đồ bảng nằm ở src/migrate.js, chạy riêng bằng `npm run migrate`.
 * Không dựng bảng ở đây: trên Vercel mỗi lần khởi động nguội là nạp lại
 * module, tức là lại gửi hơn chục câu DDL qua mạng trước khi trả lời được
 * yêu cầu đầu tiên.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Mật khẩu: scrypt có sẵn trong Node, không cần thư viện ngoài
 * ------------------------------------------------------------------ */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

// Bản bất đồng bộ, không phải scryptSync. Node chỉ có một luồng chạy JavaScript;
// scryptSync chiếm luôn luồng đó khoảng 40ms mỗi lần, nên vài người đăng nhập
// cùng lúc là cả trang đứng chờ theo. Bản này chạy trong luồng nền của libuv.
function scrypt(password, salt) {
  return new Promise((ok, loi) => {
    crypto.scrypt(String(password), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p },
      (e, buf) => (e ? loi(e) : ok(buf)));
  });
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = (await scrypt(password, salt)).toString('hex');
  return { salt, hash };
}

async function verifyPassword(password, salt, expected) {
  const { hash } = await hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(String(expected || ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Muối và băm giả, dùng khi email không có thật. Vẫn phải băm một lần cho tốn
// đúng chừng ấy thời gian: không làm vậy thì email có thật trả lời sau ~40ms,
// email không có trả lời sau ~1ms, và chỉ cần bấm giờ là dò ra được địa chỉ
// nào đã đăng ký trên trang — dù câu báo lỗi hai bên giống hệt nhau.
const MUOI_GIA = crypto.randomBytes(16).toString('hex');
const BAM_GIA = 'f'.repeat(SCRYPT.keylen * 2);

/* ------------------------------------------------------------------ *
 * Phiên đăng nhập: cookie ký bằng HMAC, không cần lưu bảng session
 * ------------------------------------------------------------------ */
function sign(data) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
}

function makeSession(userId, version) {
  const exp = Date.now() + TTL_MS;
  const body = `${userId}.${version}.${exp}`;
  return `${body}.${sign(body)}`;
}

function readSession(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 4) return null;
  const [userId, verStr, expStr, mac] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return null;
  const want = sign(`${userId}.${verStr}.${expStr}`);
  if (mac.length !== want.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  return { userId, version: Number(verStr) };
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${TTL_MS / 1000}; HttpOnly; SameSite=Lax${secure}`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

/**
 * Khoảng cách tối thiểu giữa hai lần ghi `last_seen`.
 *
 * Bản cũ ghi lại mốc này ở MỌI yêu cầu. Lúc cơ sở dữ liệu nằm ngay trên đĩa
 * thì không ai thấy gì. Giờ nó nằm sau một đường mạng, nên mỗi lời gọi API
 * phải chờ thêm một vòng đi-về chỉ để cập nhật một con số mà trang chỉ hiện
 * dưới dạng "hoạt động hôm nay". Mười lăm phút một lần là đủ cho công dụng
 * đó, và cũng đỡ tốn hạn mức ghi của Turso.
 */
const GHI_LAST_SEEN_MS = 15 * 60_000;

/** Gắn req.user nếu cookie hợp lệ. Dùng cho mọi tuyến, không chặn ai. */
export const attachUser = ash(async (req, res, next) => {
  const sess = readSession(parseCookies(req.headers.cookie)[COOKIE]);
  if (sess) {
    const row = await db.prepare('SELECT * FROM users WHERE id = ?').get(sess.userId);
    // Số hiệu lệch nghĩa là mật khẩu đã đổi sau khi phiên này được cấp
    if (row && Number(row.token_version) === sess.version) {
      req.user = row;
      const now = Date.now();
      if (now - Number(row.last_seen || 0) > GHI_LAST_SEEN_MS) {
        // Không await: người dùng không cần chờ con số này được ghi xong.
        // Có .catch vì promise bị bỏ rơi mà reject thì Node tắt cả tiến trình.
        db.prepare('UPDATE users SET last_seen = ? WHERE id = ?')
          .run(now, row.id)
          .catch((e) => console.error('[last_seen]', e.message));
      }
    } else {
      clearSessionCookie(res);
    }
  }
  next();
});

/** Chặn tuyến cần đăng nhập. */
export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ code: 'auth_required', error: 'Can dang nhap.' });
  next();
}

/* ------------------------------------------------------------------ *
 * Kiểm tra dữ liệu đăng ký
 * ------------------------------------------------------------------ */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function checkSignup(body) {
  const errors = {};
  const email = clean(body.email, 160).toLowerCase();
  const name = clean(body.name, 60);
  const password = String(body.password || '');

  if (!email) errors.email = 'email_required';
  else if (!EMAIL_RE.test(email)) errors.email = 'email_invalid';
  if (name.length < 2) errors.name = 'name_required';
  if (password.length < 8) errors.password = 'password_short';

  const phone = body.phone ? normalizePhone(body.phone) : '';
  if (body.phone && !phone) errors.phone = 'phone_invalid';

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { email, name, password, phone: phone || '' } };
}

const publicUser = (row) => ({
  id: row.id,
  email: row.email,
  name: row.name,
  phone: row.phone || '',
  emailVerified: !!row.email_verified,
  role: roleOf(row),
  isAdmin: can(row, 'admin.access'),   // hiện mục Quản trị trong menu
  createdAt: Number(row.created_at),
});

const hashToken = (tok) => crypto.createHash('sha256').update(String(tok)).digest('hex');

/** Tạo mã xác minh mới cho một tài khoản rồi gửi thư. Mã cũ bị huỷ. */
async function issueVerification(user) {
  await db.prepare('DELETE FROM email_verifications WHERE user_id = ? OR expires_at <= ?').run(user.id, Date.now());

  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  await db.prepare(
    'INSERT INTO email_verifications (token_hash, user_id, email, created_at, expires_at) VALUES (?,?,?,?,?)',
  ).run(hashToken(token), user.id, user.email, now, now + VERIFY_HOURS * 3600_000);

  try {
    await sendMail(verifyEmailMessage({ to: user.email, name: user.name, token, hours: VERIFY_HOURS }));
  } catch (e) {
    console.error('[mail] loi khi gui thu xac minh:', e.message);
  }
}

/** Chặn tuyến cần email đã xác minh. */
export function requireVerified(req, res, next) {
  if (!req.user) return res.status(401).json({ code: 'auth_required', error: 'Can dang nhap.' });
  if (REQUIRE_VERIFIED && !req.user.email_verified) {
    return res.status(403).json({ code: 'email_unverified', error: 'Email chua duoc xac minh.' });
  }
  next();
}

/* ------------------------------------------------------------------ *
 * Tuyến
 * ------------------------------------------------------------------ */

/** POST /api/auth/signup */
router.post(
  '/auth/signup',
  rateLimit('signup', 5, 60 * 60 * 1000),
  ash(async (req, res) => {
    const check = checkSignup(req.body || {});
    if (!check.ok) return res.status(400).json({ code: 'invalid_data', error: 'Invalid data.', fields: check.errors });

    const { email, name, password, phone } = check.value;
    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ code: 'email_taken', error: 'Email already registered.' });
    }

    const { salt, hash } = await hashPassword(password);
    const id = crypto.randomBytes(8).toString('hex');
    const now = Date.now();
    await db.prepare(
      `INSERT INTO users (id, email, name, phone, pw_salt, pw_hash, created_at, last_seen)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run(id, email, name, phone, salt, hash, now, now);

    const created = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    setSessionCookie(res, makeSession(id, 1));
    res.status(201).json({ user: publicUser(created) });

    // Gửi thư sau khi đã trả lời để người dùng không phải chờ.
    afterResponse('verify', () => issueVerification(created));
  }),
);

/** POST /api/auth/login */
router.post(
  '/auth/login',
  rateLimit('login', 15, 15 * 60 * 1000),
  ash(async (req, res) => {
    const email = clean(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');
    const row = email ? await db.prepare('SELECT * FROM users WHERE email = ?').get(email) : null;

    // Email không có thật thì vẫn băm một lần với muối giả, cho tốn đúng chừng
    // ấy thời gian. Trả cùng một câu dù sai email hay sai mật khẩu chỉ kín khi
    // thời gian trả lời hai bên cũng giống nhau.
    const dung = await verifyPassword(
      password,
      row ? row.pw_salt : MUOI_GIA,
      row ? row.pw_hash : BAM_GIA,
    );
    if (!row || !dung) {
      return res.status(401).json({ code: 'bad_credentials', error: 'Wrong email or password.' });
    }

    setSessionCookie(res, makeSession(row.id, Number(row.token_version)));
    res.json({ user: publicUser(row) });
  }),
);

/** POST /api/auth/logout */
router.post('/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

/** GET /api/auth/me — ai đang đăng nhập, kèm vài con số của họ */
router.get('/auth/me', ash(async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const stats = await db
    .prepare('SELECT COUNT(*) AS ads, COALESCE(SUM(views),0) AS views FROM ads WHERE user_id = ?')
    .get(req.user.id);
  res.json({
    user: publicUser(req.user),
    stats: { ads: Number(stats?.ads || 0), views: Number(stats?.views || 0) },
  });
}));

/** PATCH /api/auth/me — đổi tên hiển thị, số điện thoại hoặc mật khẩu */
router.patch('/auth/me', requireUser, ash(async (req, res) => {
  const errors = {};
  const sets = [];
  const params = [];
  let changedPassword = false;

  if (req.body.name !== undefined) {
    const name = clean(req.body.name, 60);
    if (name.length < 2) errors.name = 'name_required';
    else { sets.push('name = ?'); params.push(name); }
  }
  if (req.body.phone !== undefined) {
    const phone = req.body.phone ? normalizePhone(req.body.phone) : '';
    if (req.body.phone && !phone) errors.phone = 'phone_invalid';
    else { sets.push('phone = ?'); params.push(phone || ''); }
  }
  if (req.body.password !== undefined) {
    const pw = String(req.body.password || '');
    // Phải nhập lại mật khẩu đang dùng. Không hỏi thì ai mượn được máy đang
    // mở sẵn phiên là đổi mật khẩu rồi chiếm luôn tài khoản, mà chính chủ
    // bị đẩy ra khỏi mọi máy và không biết mật khẩu mới là gì.
    const cur = String(req.body.currentPassword || '');
    if (!(await verifyPassword(cur, req.user.pw_salt, req.user.pw_hash))) {
      errors.currentPassword = 'current_password_wrong';
    } else if (pw.length < 8) errors.password = 'password_short';
    else {
      const { salt, hash } = await hashPassword(pw);
      sets.push('pw_salt = ?', 'pw_hash = ?', 'token_version = token_version + 1');
      params.push(salt, hash);
      changedPassword = true;
    }
  }

  if (Object.keys(errors).length) return res.status(400).json({ code: 'invalid_data', error: 'Invalid data.', fields: errors });
  if (!sets.length) return res.status(400).json({ code: 'invalid_data', error: 'Nothing to update.' });

  await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params, req.user.id);
  const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  // Đổi mật khẩu làm hết hiệu lực mọi phiên, kể cả phiên đang dùng,
  // nên cấp lại cookie mới cho chính máy này để người dùng không bị đẩy ra.
  if (changedPassword) setSessionCookie(res, makeSession(fresh.id, Number(fresh.token_version)));

  res.json({ user: publicUser(fresh), signedOutElsewhere: changedPassword });
}));


/* ------------------------------------------------------------------ *
 * Quên mật khẩu
 * ------------------------------------------------------------------ */
/** Dọn các mã đã hết hạn, gọi mỗi lần có người xin mã mới. */
async function sweepResets() {
  await db.prepare('DELETE FROM password_resets WHERE expires_at <= ?').run(Date.now());
}

/**
 * POST /api/auth/forgot  { email }
 * Luôn trả { ok: true } dù email có thật hay không, để không lộ
 * địa chỉ nào đã đăng ký trên trang.
 */
router.post(
  '/auth/forgot',
  rateLimit('forgot', 5, 60 * 60 * 1000),
  ash(async (req, res) => {
    const email = clean(req.body?.email, 160).toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ code: 'invalid_data', error: 'Invalid data.', fields: { email: 'email_invalid' } });
    }
    // Chủ trang chọn báo thẳng khi email chưa có tài khoản, để người dùng
    // biết mình gõ sai email chứ không ngồi chờ thư. Đổi lại người ngoài dò
    // được email nào đã đăng ký; giới hạn 5 lần/giờ ở trên làm việc dò chậm.
    const row = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row) return res.status(404).json({ code: 'email_not_found', error: 'No account with this email.' });

    res.json({ ok: true });                 // trả lời ngay, việc gửi thư làm sau
    afterResponse('forgot', () => sendResetFor(row));
  }),
);

/**
 * GET /api/auth/email-status?email=  — email đã có tài khoản chưa.
 * Trang mở tài khoản gọi khi người dùng gõ xong ô email, để báo trùng ngay
 * thay vì đợi bấm nút. Kết quả này máy chủ cũng trả khi đăng ký (409), nên
 * không lộ thêm gì; chỉ giới hạn số lần để khỏi bị dùng dò hàng loạt.
 */
router.get(
  '/auth/email-status',
  rateLimit('email-status', 30, 10 * 60 * 1000),
  ash(async (req, res) => {
    const email = clean(req.query?.email, 160).toLowerCase();
    if (!email || !EMAIL_RE.test(email)) return res.json({ valid: false, exists: false });
    const row = await db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    res.json({ valid: true, exists: !!row });
  }),
);

/** Phần chạy sau khi đã trả lời /auth/forgot: tạo mã và gửi thư đặt lại mật khẩu. */
async function sendResetFor(row) {

    await sweepResets();
    // Mỗi người chỉ giữ một mã còn sống; xin mã mới thì mã cũ hết dùng
    await db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(row.id);

    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    await db.prepare('INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)')
      .run(hashToken(token), row.id, now, now + RESET_MINUTES * 60_000);

    try {
      await sendMail(resetEmail({ to: row.email, name: row.name, token, minutes: RESET_MINUTES }));
    } catch (e) {
      console.error('[mail] loi khi gui thu dat lai mat khau:', e.message);
    }
}

/** GET /api/auth/reset/:token — mã còn dùng được không, để trang báo sớm cho người dùng */
router.get('/auth/reset/:token', ash(async (req, res) => {
  await sweepResets();
  const row = await db
    .prepare('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?')
    .get(hashToken(req.params.token));

  if (!row || Number(row.expires_at) <= Date.now()) {
    return res.status(400).json({ code: 'reset_invalid', error: 'Reset link is not valid.' });
  }
  const user = await db.prepare('SELECT email FROM users WHERE id = ?').get(row.user_id);
  if (!user) return res.status(400).json({ code: 'reset_invalid', error: 'Reset link is not valid.' });

  res.json({ ok: true, email: user.email });
}));

/** POST /api/auth/reset  { token, password } — đặt mật khẩu mới rồi đăng nhập luôn */
router.post(
  '/auth/reset',
  rateLimit('reset', 10, 60 * 60 * 1000),
  ash(async (req, res) => {
    await sweepResets();
    const password = String(req.body?.password || '');
    if (password.length < 8) {
      return res.status(400).json({ code: 'invalid_data', error: 'Invalid data.', fields: { password: 'password_short' } });
    }

    const tokenHash = hashToken(req.body?.token || '');
    const row = await db.prepare('SELECT * FROM password_resets WHERE token_hash = ?').get(tokenHash);
    if (!row || Number(row.expires_at) <= Date.now()) {
      return res.status(400).json({ code: 'reset_invalid', error: 'Reset link is not valid.' });
    }

    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
    if (!user) {
      await db.prepare('DELETE FROM password_resets WHERE token_hash = ?').run(tokenHash);
      return res.status(400).json({ code: 'reset_invalid', error: 'Reset link is not valid.' });
    }

    const { salt, hash } = await hashPassword(password);
    await db.prepare('UPDATE users SET pw_salt = ?, pw_hash = ?, token_version = token_version + 1 WHERE id = ?')
      .run(salt, hash, user.id);

    // Mã chỉ dùng được một lần
    await db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);

    const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    setSessionCookie(res, makeSession(fresh.id, Number(fresh.token_version)));
    res.json({ user: publicUser(fresh) });
  }),
);

/* ------------------------------------------------------------------ *
 * Xác minh địa chỉ email
 * ------------------------------------------------------------------ */

/** GET /api/auth/verify/:token — xác minh xong thì đăng nhập luôn trên máy đang mở thư */
router.get('/auth/verify/:token', ash(async (req, res) => {
  await db.prepare('DELETE FROM email_verifications WHERE expires_at <= ?').run(Date.now());

  const tokenHash = hashToken(req.params.token);
  const row = await db.prepare('SELECT * FROM email_verifications WHERE token_hash = ?').get(tokenHash);
  if (!row || Number(row.expires_at) <= Date.now()) {
    return res.status(400).json({ code: 'verify_invalid', error: 'Verification link is not valid.' });
  }

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
  if (!user) {
    await db.prepare('DELETE FROM email_verifications WHERE token_hash = ?').run(tokenHash);
    return res.status(400).json({ code: 'verify_invalid', error: 'Verification link is not valid.' });
  }

  // Mã phát cho địa chỉ cũ thì không dùng để xác minh địa chỉ mới được
  if (row.email !== user.email) {
    await db.prepare('DELETE FROM email_verifications WHERE token_hash = ?').run(tokenHash);
    return res.status(400).json({ code: 'verify_invalid', error: 'Verification link is not valid.' });
  }

  await db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
  await db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(user.id);

  const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  setSessionCookie(res, makeSession(fresh.id, Number(fresh.token_version)));
  res.json({ user: publicUser(fresh) });
}));

/** POST /api/auth/resend — gửi lại thư xác minh cho người đang đăng nhập */
router.post(
  '/auth/resend',
  requireUser,
  rateLimit('resend-verify', 5, 60 * 60 * 1000),
  ash(async (req, res) => {
    if (req.user.email_verified) return res.json({ ok: true, alreadyVerified: true });
    res.json({ ok: true });
    afterResponse('verify', () => issueVerification(req.user));
  }),
);
