/* ==========================================================================
   Chuyển dữ liệu từ SQLite trên đĩa sang Turso, và hình từ thư mục uploads
   sang Vercel Blob.

       npm run migrate          # dựng bảng trước
       npm run migrate:data     # rồi chuyển dữ liệu

   Chạy lại nhiều lần được: tin dùng INSERT OR REPLACE theo id, hình giữ
   nguyên tên nên đẩy lại là ghi đè đúng chỗ cũ.

   KHÔNG chuyển hai bảng email_verifications và password_resets: chúng chỉ
   chứa mã dùng một lần, sống vài giờ. Chuyển sang cũng vô nghĩa, mà còn
   mang theo mã cũ sang môi trường mới.
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { put } from '@vercel/blob';
import { DB_FILE, UPLOAD_DIR, TURSO, BLOB_PREFIX } from './config.js';

const CHI_THU = process.argv.includes('--chi-thu');   // chay thu, khong ghi gi

if (!CHI_THU && (!TURSO.url || TURSO.url.startsWith('file:'))) {
  console.error('TURSO_DATABASE_URL phai tro tai Turso that (libsql://...), khong phai tep cuc bo.');
  console.error('Hien tai:', TURSO.url || '(trong)');
  process.exit(1);
}
if (!fs.existsSync(DB_FILE)) {
  console.error('Khong thay co so du lieu cu:', DB_FILE);
  process.exit(1);
}

const nguon = createClient({ url: `file:${DB_FILE.replace(/\\/g, '/')}` });
const dich = createClient({ url: TURSO.url, authToken: TURSO.authToken });

const doiTuong = (kq) => kq.rows.map((h) => {
  const o = {};
  kq.columns.forEach((c, i) => { o[c] = h[i]; });
  return o;
});

/* ------------------------------------------------------------------ *
 * 1. Hình: đẩy từ thư mục uploads sang Blob
 * ------------------------------------------------------------------ */
async function chuyenHinh(dsTin) {
  const can = new Set();
  for (const t of dsTin) {
    let ds = [];
    try { ds = JSON.parse(t.images || '[]'); } catch { ds = []; }
    for (const u of Array.isArray(ds) ? ds : []) {
      if (typeof u === 'string' && u.startsWith('/uploads/')) can.add(path.basename(u));
    }
  }
  console.log(`\nHinh: ${can.size} tep duoc tin rao tro tai.`);

  const banDo = new Map();
  let xong = 0, thieu = 0;
  for (const ten of can) {
    const duongDan = path.join(UPLOAD_DIR, ten);
    if (!fs.existsSync(duongDan)) {
      thieu += 1;
      console.log(`  ! khong thay tep: ${ten} (tin se mat hinh nay)`);
      continue;
    }
    const duoi = path.extname(ten).toLowerCase();
    const loai = duoi === '.png' ? 'image/png' : duoi === '.webp' ? 'image/webp' : 'image/jpeg';
    if (CHI_THU) {
      banDo.set(`/uploads/${ten}`, `(chay thu) ${BLOB_PREFIX}/${ten}`);
      xong += 1;
      continue;
    }
    const b = await put(`${BLOB_PREFIX}/${ten}`, fs.readFileSync(duongDan), {
      access: 'public',
      contentType: loai,
      addRandomSuffix: false,
      allowOverwrite: true,            // de chay lai duoc nhieu lan
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    banDo.set(`/uploads/${ten}`, b.url);
    xong += 1;
    if (xong % 10 === 0) console.log(`  ... ${xong}/${can.size}`);
  }
  console.log(`Hinh: da day ${xong} tep, thieu ${thieu} tep.`);
  return banDo;
}

/** Đổi danh sách hình của một tin sang địa chỉ mới. */
function doiDanhSachHinh(json, banDo) {
  let ds = [];
  try { ds = JSON.parse(json || '[]'); } catch { ds = []; }
  if (!Array.isArray(ds)) ds = [];
  const moi = ds
    .map((u) => (typeof u === 'string' && banDo.has(u) ? banDo.get(u) : u))
    .filter((u) => typeof u === 'string' && u.startsWith('https://'));
  return JSON.stringify(moi);
}

/* ------------------------------------------------------------------ *
 * 2. Hàng: đẩy sang Turso theo lô
 * ------------------------------------------------------------------ */
async function dayLo(cauLenh) {
  const LO = 40;
  for (let i = 0; i < cauLenh.length; i += LO) {
    await dich.batch(cauLenh.slice(i, i + LO), 'write');
    process.stdout.write(`\r  ... ${Math.min(i + LO, cauLenh.length)}/${cauLenh.length}`);
  }
  if (cauLenh.length) process.stdout.write('\n');
}

function cauChen(bang, cot, hang) {
  return {
    sql: `INSERT OR REPLACE INTO ${bang} (${cot.join(', ')}) VALUES (${cot.map(() => '?').join(',')})`,
    args: cot.map((c) => (hang[c] === undefined ? null : hang[c])),
  };
}

async function chay() {
  console.log('Nguon :', DB_FILE);
  console.log('Dich  :', TURSO.url);
  if (CHI_THU) console.log('>>> CHAY THU, khong ghi gi <<<');

  const dsTin = doiTuong(await nguon.execute('SELECT * FROM ads'));
  const dsNguoi = doiTuong(await nguon.execute('SELECT * FROM users'));
  const dsBao = doiTuong(await nguon.execute('SELECT * FROM reports'));
  console.log(`\nDoc duoc: ${dsTin.length} tin, ${dsNguoi.length} tai khoan, ${dsBao.length} luot bao.`);

  const banDo = await chuyenHinh(dsTin);

  // Tài khoản đi trước: tin có cột user_id trỏ tới tài khoản.
  const COT_NGUOI = ['id', 'email', 'name', 'phone', 'pw_salt', 'pw_hash', 'created_at', 'last_seen', 'token_version', 'email_verified'];
  const COT_TIN = ['id', 'cat', 'title', 'price', 'unit', 'city', 'area', 'descr', 'seller', 'phone', 'email',
    'images', 'featured', 'status', 'views', 'reports', 'search_text', 'manage_token', 'ip', 'user_id',
    'created_at', 'updated_at', 'expires_at'];
  const COT_BAO = ['id', 'ad_id', 'reason', 'note', 'ip', 'handled', 'created_at'];

  let doiHinh = 0;
  for (const t of dsTin) {
    const truoc = t.images;
    t.images = doiDanhSachHinh(t.images, banDo);
    if (t.images !== truoc) doiHinh += 1;
  }
  console.log(`Doi dia chi hinh trong ${doiHinh} tin.`);

  if (CHI_THU) {
    console.log('\nChay thu xong, khong ghi gi vao Turso.');
    const m = dsTin.find((t) => JSON.parse(t.images || '[]').length);
    if (m) console.log('Vi du mot tin sau khi doi:', m.id, JSON.parse(m.images)[0]);
    return;
  }

  console.log('\nDay tai khoan...');
  await dayLo(dsNguoi.map((h) => cauChen('users', COT_NGUOI, h)));
  console.log('Day tin rao...');
  await dayLo(dsTin.map((h) => cauChen('ads', COT_TIN, h)));
  console.log('Day luot bao...');
  await dayLo(dsBao.map((h) => cauChen('reports', COT_BAO, h)));

  console.log('\nDoi chieu lai tren Turso:');
  for (const b of ['ads', 'users', 'reports']) {
    const n = Number(doiTuong(await dich.execute(`SELECT COUNT(*) AS n FROM ${b}`))[0].n);
    const goc = { ads: dsTin.length, users: dsNguoi.length, reports: dsBao.length }[b];
    console.log(`  ${b}: ${n} / ${goc} ${n === goc ? 'khop' : '*** LECH ***'}`);
  }
  const conCu = Number(doiTuong(await dich.execute(
    "SELECT COUNT(*) AS n FROM ads WHERE images LIKE '%/uploads/%'",
  ))[0].n);
  console.log(`  tin con dia chi hinh kieu cu: ${conCu} ${conCu === 0 ? 'tot' : '*** phai la 0 ***'}`);
}

chay()
  .then(() => { nguon.close(); dich.close(); })
  .catch((e) => {
    console.error('\nChuyen du lieu that bai:', e.message);
    process.exit(1);
  });
