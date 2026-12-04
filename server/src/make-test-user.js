// =============================================================================
// Tạo một tài khoản để thử trang. Chạy lại là đặt lại mật khẩu mới.
//
//   npm run test-user                          tạo tài khoản mặc định
//   npm run test-user -- --email a@b.test      đổi email
//   npm run test-user -- --no-ads              không tạo tin mẫu kèm theo
//   npm run test-user -- --xoa                 xoá tài khoản test và tin của nó
//
// Tài khoản được đánh dấu ĐÃ XÁC MINH EMAIL sẵn, để đăng tin được ngay cả khi
// máy chủ chưa khai báo SMTP. Mật khẩu sinh ngẫu nhiên mỗi lần chạy và được ghi
// vào TAI-KHOAN-TEST.md, không in ra màn hình để khỏi lọt vào log.
// =============================================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { ROOT, AD_DAYS } from './config.js';
import { SUB_BY_ID } from './lib/taxonomy.js';
import { buildSearchText } from './lib/text.js';

const DAY_MS = 86_400_000;
const GHI_CHU = path.join(ROOT, 'TAI-KHOAN-TEST.md');

const argv = process.argv.slice(2);
const co = (f) => argv.includes(f);
const lay = (f, mac) => {
  const i = argv.indexOf(f);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : mac;
};

const EMAIL = lay('--email', 'test@raovatviet.test').toLowerCase();
const TEN = lay('--name', 'Chị Tư (tài khoản thử)');
const PHONE = lay('--phone', '(714) 555-0100');

/* ------------------------------------------------------------------ *
 * Xoá
 * ------------------------------------------------------------------ */
if (co('--xoa')) {
  const u = await db.prepare('SELECT id FROM users WHERE email = ?').get(EMAIL);
  if (!u) {
    console.log('Khong co tai khoan', EMAIL);
    process.exit(0);
  }
  const n = (await db.prepare('DELETE FROM ads WHERE user_id = ?').run(u.id)).changes;
  await db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(u.id);
  await db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(u.id);
  await db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
  fs.rmSync(GHI_CHU, { force: true });
  console.log(`Da xoa tai khoan ${EMAIL} va ${n} tin cua no.`);
  process.exit(0);
}

/* ------------------------------------------------------------------ *
 * Mật khẩu ngẫu nhiên, dễ gõ: 4 nhóm 4 ký tự
 * ------------------------------------------------------------------ */
function sinhMatKhau() {
  const bang = 'abcdefghijkmnpqrstuvwxyz23456789';   // bỏ l, o, 0, 1 cho khỏi nhìn nhầm
  const b = crypto.randomBytes(16);
  let s = '';
  for (let i = 0; i < 16; i++) {
    if (i > 0 && i % 4 === 0) s += '-';
    s += bang[b[i] % bang.length];
  }
  return s;
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
function bam(matKhau, muoi = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(matKhau), muoi, SCRYPT.keylen, SCRYPT).toString('hex');
  return { muoi, hash };
}

/* ------------------------------------------------------------------ *
 * Tạo hoặc đặt lại tài khoản
 * ------------------------------------------------------------------ */
const matKhau = sinhMatKhau();
const { muoi, hash } = bam(matKhau);
const now = Date.now();

let user = await db.prepare('SELECT * FROM users WHERE email = ?').get(EMAIL);
let moi = false;

if (user) {
  // Đổi mật khẩu thì tăng số hiệu phiên, mọi phiên cũ hết hiệu lực
  await db.prepare(
    `UPDATE users SET name = ?, phone = ?, pw_salt = ?, pw_hash = ?,
                      email_verified = 1, token_version = token_version + 1, last_seen = ?
     WHERE id = ?`,
  ).run(TEN, PHONE, muoi, hash, now, user.id);
} else {
  moi = true;
  const id = crypto.randomBytes(8).toString('hex');
  await db.prepare(
    `INSERT INTO users (id, email, name, phone, pw_salt, pw_hash, created_at, last_seen,
                        token_version, email_verified)
     VALUES (?,?,?,?,?,?,?,?,1,1)`,
  ).run(id, EMAIL, TEN, PHONE, muoi, hash, now, now);
}
user = await db.prepare('SELECT * FROM users WHERE email = ?').get(EMAIL);

/* ------------------------------------------------------------------ *
 * Vài tin của riêng tài khoản này, để trang "Tin của tôi" có cái mà xem
 * ------------------------------------------------------------------ */
const TIN_MAU = [
  {
    cat: 'phong-thue',
    title: 'Phòng cho thuê nữ ở Westminster, bao điện nước, giờ tự do',
    price: 780, unit: '/tháng', city: 'Westminster, CA', area: 'gần Bolsa và Magnolia',
    descr: 'Phòng riêng có cửa sổ, dùng chung bath với một người nữ.\nBao điện nước, internet, chỗ đậu xe trong driveway.\nGiờ tự do, nhà sạch, không khói thuốc.\nDeposit 400 đô, dọn vào được ngay.',
    featured: true,
  },
  {
    cat: 'viec-nail',
    title: 'Tiệm nail ở Garden Grove cần thợ bột và chân tay nước',
    price: 950, unit: '/tuần', city: 'Garden Grove, CA', area: 'Brookhurst',
    descr: 'Cần 2 thợ làm full time hoặc cuối tuần, tiệm khu Mỹ trắng, tip khá.\nYêu cầu biết bột, gel, dip, chân tay nước và có license California.\nBao lương trong 2 tháng đầu, sau đó ăn chia 6/4, tip riêng.',
    featured: false,
  },
  {
    cat: 'ban-khac',
    title: 'Thanh lý bàn ghế và kệ gỗ, dọn nhà nên bán rẻ',
    price: null, unit: '', city: 'Santa Ana, CA', area: 'First St',
    descr: 'Bàn ăn 6 ghế gỗ còn chắc, kệ sách 4 tầng, tủ giày nhỏ.\nDùng khoảng 3 năm, không gãy hỏng, chỉ xước nhẹ.\nBán cả lô hoặc bán lẻ, giá thương lượng. Người mua tự chở.',
    featured: false,
  },
];

let soTin = 0;
if (!co('--no-ads')) {
  await db.prepare('DELETE FROM ads WHERE user_id = ?').run(user.id);
  const them = db.prepare(
    `INSERT INTO ads (id, cat, title, price, unit, city, area, descr, seller, phone, email,
                      images, featured, status, search_text, manage_token, ip, user_id,
                      created_at, updated_at, expires_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  TIN_MAU.forEach((tin, i) => {
    const entry = SUB_BY_ID.get(tin.cat);
    if (!entry) return;
    const taoLuc = now - (i + 1) * 3600_000;
    them.run(
      crypto.randomBytes(6).toString('hex'),
      tin.cat, tin.title, tin.price, tin.unit, tin.city, tin.area, tin.descr,
      TEN, PHONE, '', '[]', tin.featured ? 1 : 0, 'live',
      buildSearchText(tin, entry.sub.name),
      crypto.randomBytes(24).toString('hex'), 'test-user', user.id,
      taoLuc, taoLuc, taoLuc + AD_DAYS * DAY_MS,
    );
    soTin++;
  });
}

/* ------------------------------------------------------------------ *
 * Ghi ra tập tin, không in mật khẩu ra màn hình
 * ------------------------------------------------------------------ */
const noiDung = `# Tài khoản thử

> Tập tin này do \`npm run test-user\` sinh ra, chỉ dùng để thử trang trên máy mình.
> Nó nằm trong .gitignore nên không bị đẩy lên kho mã. Đừng dùng mật khẩu này ở đâu khác.

| | |
| --- | --- |
| Trang | http://localhost:4000/dang-nhap |
| Email | \`${EMAIL}\` |
| Mật khẩu | \`${matKhau}\` |
| Tên hiển thị | ${TEN} |
| Số điện thoại | ${PHONE} |
| Xác minh email | đã xác minh sẵn, đăng tin được ngay |
| Tin của tài khoản | ${soTin} |

Sinh lúc ${new Date(now).toLocaleString('vi-VN')}.

## Thử được những gì

- Đăng tin: http://localhost:4000/dang-tin
- Tin của tôi — sửa, gia hạn, xoá: http://localhost:4000/tin-cua-toi
- Hồ sơ, đổi mật khẩu, đăng xuất: http://localhost:4000/tai-khoan
- Quên mật khẩu: http://localhost:4000/quen-mat-khau
  (chưa có SMTP thì đường dẫn nằm trong \`server/data/emails.log\`)

## Chạy lại

\`\`\`bash
cd server
npm run test-user            # đặt lại mật khẩu mới, tạo lại 3 tin
npm run test-user -- --xoa   # xoá tài khoản và tin của nó
\`\`\`
`;

fs.writeFileSync(GHI_CHU, noiDung, 'utf8');

const giti = path.join(ROOT, '.gitignore');
let gi = fs.existsSync(giti) ? fs.readFileSync(giti, 'utf8') : '';
if (!gi.includes('TAI-KHOAN-TEST.md')) {
  fs.writeFileSync(giti, gi.replace(/\s*$/, '\n') + 'TAI-KHOAN-TEST.md\n', 'utf8');
}

console.log(`${moi ? 'Da tao' : 'Da dat lai'} tai khoan thu: ${EMAIL}`);
console.log(`Tin cua tai khoan: ${soTin}`);
console.log('');
console.log('Email va MAT KHAU nam trong:');
console.log(`  ${GHI_CHU}`);
console.log('');
console.log('Dang nhap tai: http://localhost:4000/dang-nhap');
