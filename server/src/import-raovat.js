// =============================================================================
// Nạp dữ liệu khảo sát từ raovat_5ngay.json vào cơ sở dữ liệu, dưới dạng TIN MẪU.
//
// Số điện thoại thật được thay bằng số giả trong dải 555-01xx (dải dành riêng
// cho ví dụ, không gọi tới ai được), kể cả số nằm lẫn trong tiêu đề. Hình thì
// không lấy, vì đó là hình trên máy chủ của trang khác.
//
// Cách chạy, đứng trong thư mục server:
//
//   npm run import -- --dry-run          xem trước, không ghi gì
//   npm run import                        nạp thật
//   npm run import -- --limit 50          chỉ nạp 50 tin đầu
//   npm run import -- --undo              xoá hết tin đã nạp bằng script này
//   npm run import -- --file D:\duong\dan\khac.json
//
// Chạy lại nhiều lần không sinh tin trùng: mỗi tin có mã cố định tính từ
// listing_id, chạy lần sau là cập nhật chứ không thêm mới.
// =============================================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { AD_DAYS } from './config.js';
import { CITIES, SUB_BY_ID } from './lib/taxonomy.js';
import { validateAd, readPrice } from './lib/validate.js';
import { buildSearchText } from './lib/text.js';

const DAY_MS = 86_400_000;

/** Dấu ghi trong cột ip, để nhận ra tin nào do script này nạp và xoá lại được. */
const MARK = 'import:nvrv';

const DEFAULT_FILE = 'C:\\Users\\dat\\nguoivietraovat_5ngay\\raovat_5ngay.json';

/* ------------------------------------------------------------------ *
 * Bảng chuyển mục: cid bên nguồn -> mã mục con bên mình
 * Mục nào bên mình chưa có thì dùng mục thay thế, và script sẽ nhắc.
 * ------------------------------------------------------------------ */
const CAT_MAP = {
  86:  { id: 'nha-thue' },
  87:  { id: 'apt-thue' },
  88:  { id: 'phong-thue' },
  90:  { id: 'nha-ban' },
  91:  { id: 'oto' },
  92:  { id: 'sang-nhuong' },
  93:  { id: 'viec-khac', thay: 'viec-vp' },        // "Việc Làm" chung
  94:  { id: 'viec-nha' },
  95:  { id: 'viec-xuong' },
  96:  { id: 'viec-nail' },
  97:  { id: 'viec-vp' },
  98:  { id: 'viec-nhahang' },
  100: { id: 'dich-vu-khac', thay: 'linh-tinh' },   // "Dịch Vụ" chung
  102: { id: 'bang-hieu', thay: 'linh-tinh' },
  103: { id: 'sua-may', thay: 'sua-nha' },
  105: { id: 'sua-nha' },
  106: { id: 'don-nha' },
  107: { id: 'ong-nuoc' },
  108: { id: 'lam-vuon' },
  109: { id: 'giat-tham' },
  110: { id: 'day-kem' },
  112: { id: 'suc-khoe' },
  113: { id: 'tu-vi' },
  118: { id: 'ban-khac' },
  123: { id: 'dam-bop', thay: 'suc-khoe' },
};

/** Mục nào có thật trong taxonomy thì dùng, không thì lùi về mục thay thế. */
function chonMuc(cid) {
  const m = CAT_MAP[cid];
  if (!m) return { id: null, daThay: false };
  if (SUB_BY_ID.has(m.id)) return { id: m.id, daThay: false };
  if (m.thay && SUB_BY_ID.has(m.thay)) return { id: m.thay, daThay: true, muon: m.id };
  return { id: null, daThay: false };
}

/* ------------------------------------------------------------------ *
 * Làm sạch nội dung
 * ------------------------------------------------------------------ */

// Số điện thoại Mỹ ở mọi kiểu viết: 714-759-9299, (714) 759 9299, 7147599299…
const RE_PHONE = /(?:\+?1[\s.\-–]?)?\(?\d{3}\)?[\s.\-–]?\d{3}[\s.\-–]?\d{4}/g;

/** Số giả cố định theo listing_id, giữ lại mã vùng cho đúng miền. */
function soGia(soThat, listingId) {
  const d = String(soThat || '').replace(/\D/g, '');
  let vung = '714';
  if (d.length >= 10) vung = (d.length === 11 && d.startsWith('1') ? d.slice(1) : d).slice(0, 3);
  const n = parseInt(crypto.createHash('sha256').update(String(listingId)).digest('hex').slice(0, 4), 16) % 100;
  return `(${vung}) 555-${String(100 + n).padStart(4, '0')}`;
}

/** Bỏ mọi số điện thoại khỏi đoạn chữ, thay bằng số giả. */
function loc(text, gia) {
  return String(text || '')
    .replace(RE_PHONE, gia)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Chốt an toàn: soi lại đoạn chữ, nếu còn số điện thoại nào không nằm trong
 * dải giả 555-01xx thì coi như lọt lưới và không nạp tin đó.
 * Thà bỏ sót một tin còn hơn đăng số thật của người ta lên trang.
 */
function conSoThat(...doan) {
  for (const d of doan) {
    for (const m of String(d || '').match(RE_PHONE) || []) {
      if (!/555[\s.\-–]?01\d\d/.test(m)) return m;
    }
  }
  return null;
}

/** Cắt tiêu đề cho vừa 120 ký tự, cắt ở chỗ hết từ cho khỏi cụt chữ. */
function catTieuDe(s, max = 118) {
  s = s.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const i = cut.lastIndexOf(' ');
  return (i > max * 0.6 ? cut.slice(0, i) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
}

/**
 * '$68,500' -> 68500. Không đọc được thì trả null, nghĩa là giá thoả thuận.
 *
 * Dùng chung cách đọc với validateAd. Gom hết chữ số lại thì "$1,800 - $2,000"
 * ra 18.002.000 và "129K" ra 129 — tin đăng lên với cái giá bịa mà không ai
 * biết. Ô nào không đọc chắc được thì để giá thoả thuận, như vậy trung thực hơn.
 */
function docGia(s) {
  const n = readPrice(s);
  return n !== null && n <= 100_000_000 ? n : null;
}

/** Dò tên thành phố trong tiêu đề. Không thấy thì để "Toàn nước Mỹ". */
const CITY_NAMES = CITIES.filter((c) => c !== 'Toàn nước Mỹ')
  .map((c) => ({ full: c, ten: c.split(',')[0].trim() }))
  .sort((a, b) => b.ten.length - a.ten.length);      // tên dài khớp trước

function doThanhPho(text) {
  const t = String(text || '');
  for (const c of CITY_NAMES) {
    const re = new RegExp(`(^|[^\\p{L}])${c.ten.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu');
    if (re.test(t)) return c.full;
  }
  return 'Toàn nước Mỹ';
}

/* ------------------------------------------------------------------ *
 * Chạy
 * ------------------------------------------------------------------ */
const argv = process.argv.slice(2);
const co = (f) => argv.includes(f);
const lay = (f, mac) => {
  const i = argv.indexOf(f);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : mac;
};

const DRY = co('--dry-run');
const LIMIT = Number(lay('--limit', 0)) || 0;
const FILE = lay('--file', DEFAULT_FILE);

if (co('--undo')) {
  const n = (await db.prepare('DELETE FROM ads WHERE ip = ?').run(MARK)).changes;
  console.log(`Da xoa ${n} tin do script nay nap.`);
  process.exit(0);
}

if (!fs.existsSync(FILE)) {
  console.error(`Khong thay tap tin: ${FILE}`);
  console.error('Dung --file de chi duong dan khac.');
  process.exit(1);
}

const goc = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
const tin = Array.isArray(goc) ? goc : goc.tin || goc.data || [];
if (!tin.length) {
  console.error('Tap tin khong co tin nao.');
  process.exit(1);
}

console.log(`Nguon   : ${goc.nguon || path.basename(FILE)}`);
console.log(`Ngay keo: ${goc.ngay_keo || '(khong ghi)'}`);
console.log(`So tin  : ${tin.length}${LIMIT ? ` (chi nap ${LIMIT})` : ''}`);
console.log(DRY ? 'Che do  : XEM TRUOC, khong ghi gi vao co so du lieu\n' : 'Che do  : NAP THAT\n');

const chon = LIMIT ? tin.slice(0, LIMIT) : tin;

const insert = db.prepare(
  `INSERT INTO ads (id, cat, title, price, unit, city, area, descr, seller, phone, email,
                    images, featured, status, search_text, manage_token, ip, user_id,
                    created_at, updated_at, expires_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET
     cat = excluded.cat, title = excluded.title, price = excluded.price,
     city = excluded.city, area = excluded.area, descr = excluded.descr,
     seller = excluded.seller, phone = excluded.phone,
     search_text = excluded.search_text, updated_at = excluded.updated_at,
     expires_at = excluded.expires_at`,
);

const dem = { them: 0, capNhat: 0, boQua: 0, loi: 0, lotLuoi: 0 };
const thieuMuc = new Map();      // mục mình chưa có -> số tin
const khongBiet = new Map();     // cid lạ -> số tin
const theoThanhPho = new Map();

const daCo = new Set((await db.prepare('SELECT id FROM ads').all()).map((r) => r.id));
const now = Date.now();

for (const r of chon) {
  const lid = String(r.listing_id || '').trim();
  if (!lid) { dem.boQua++; continue; }

  const { id: catId, daThay, muon } = chonMuc(Number(r.cid));
  if (!catId) {
    khongBiet.set(r.cid, (khongBiet.get(r.cid) || 0) + 1);
    dem.boQua++;
    continue;
  }
  if (daThay) thieuMuc.set(muon, (thieuMuc.get(muon) || 0) + 1);

  const phone = soGia(r.dien_thoai, lid);
  const sach = loc(r.tieu_de, phone);
  const city = doThanhPho(r.tieu_de);
  theoThanhPho.set(city, (theoThanhPho.get(city) || 0) + 1);

  const ngay = Date.parse(`${r.ngay_dang}T12:00:00Z`);
  const createdAt = Number.isFinite(ngay) ? ngay : now;

  const body = {
    cat: catId,
    title: catTieuDe(sach),
    priceMode: docGia(r.gia) === null ? 'ask' : 'num',
    price: docGia(r.gia),
    unit: '',
    city,
    area: '',
    descr: `${sach}\n\nTin mẫu nhập từ dữ liệu khảo sát ngày ${goc.ngay_keo || '—'}. `
         + `Số điện thoại đã được thay bằng số giả, không gọi tới ai được.`,
    seller: 'Tin mẫu',
    phone,
    email: '',
    images: [],
    featured: false,
  };

  // Chốt an toàn trước khi ghi
  const lot = conSoThat(body.title, body.descr, body.phone);
  if (lot) {
    dem.lotLuoi++;
    console.warn(`  bo qua ${lid}: con so dien thoai that trong noi dung (${lot})`);
    continue;
  }

  const kt = validateAd(body);
  if (!kt.ok) {
    dem.loi++;
    console.warn(`  bo qua ${lid}: ${Object.entries(kt.errors).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    continue;
  }
  const v = kt.value;

  // Dòng ghi chú "tin mẫu" là để người đọc biết, không phải nội dung rao vặt.
  // Để nó lọt vào cột tìm kiếm thì mọi tin nhập về đều chứa các chữ "tin",
  // "mẫu", "nhập", "dữ liệu", "khảo sát" — tìm "nhà" ra gần như cả bảng tin,
  // vì "nhà" khớp đầu chữ "nhập". Nên đánh chỉ mục theo nội dung thật thôi.
  v.searchText = buildSearchText(
    { ...v, descr: sach },
    SUB_BY_ID.get(v.cat)?.sub.name || '',
  );
  const id = crypto.createHash('sha256').update(`nvrv:${lid}`).digest('hex').slice(0, 12);
  const moi = !daCo.has(id);

  if (!DRY) {
    insert.run(
      id, v.cat, v.title, v.price, v.unit, v.city, v.area, v.descr, v.seller, v.phone, v.email,
      '[]', 0, 'live', v.searchText, crypto.randomBytes(24).toString('hex'), MARK, '',
      createdAt, now, createdAt + AD_DAYS * DAY_MS,
    );
  }
  if (moi) dem.them++; else dem.capNhat++;
}

/* ------------------------------------------------------------------ *
 * Báo cáo
 * ------------------------------------------------------------------ */
console.log();
console.log(DRY ? '--- SE LAM (chua ghi gi) ---' : '--- DA LAM ---');
console.log(`  them moi   : ${dem.them}`);
console.log(`  cap nhat   : ${dem.capNhat}`);
console.log(`  bo qua     : ${dem.boQua}`);
console.log(`  khong hop le: ${dem.loi}`);
console.log(`  con so that : ${dem.lotLuoi}  (bo qua de an toan)`);

if (thieuMuc.size) {
  console.log('\nMuc ben minh CHUA CO, da tam xep vao muc gan nhat:');
  for (const [id, n] of [...thieuMuc].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)} tin  ->  can them muc "${id}" vao src/lib/taxonomy.js`);
  }
}

if (khongBiet.size) {
  console.log('\ncid khong co trong bang chuyen muc (da bo qua):');
  for (const [cid, n] of [...khongBiet].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)} tin  cid=${cid}`);
  }
}

const tp = [...theoThanhPho].sort((a, b) => b[1] - a[1]);
console.log('\nThanh pho doan tu tieu de:');
for (const [c, n] of tp.slice(0, 8)) console.log(`  ${String(n).padStart(4)}  ${c}`);

if (!DRY) {
  const live = (await db.prepare("SELECT COUNT(*) AS n FROM ads WHERE status = 'live' AND expires_at > ?").get(now)).n;
  const cuaScript = (await db.prepare('SELECT COUNT(*) AS n FROM ads WHERE ip = ?').get(MARK)).n;
  console.log(`\nTrong co so du lieu: ${live} tin dang hien, trong do ${cuaScript} tin do script nay nap.`);
  console.log('Muon xoa het tin da nap:  npm run import -- --undo');
} else {
  console.log('\nChay that:  npm run import');
}

// Một tin mẫu cho dễ hình dung
const mau = chon.find((r) => chonMuc(Number(r.cid)).id);
if (mau) {
  const phone = soGia(mau.dien_thoai, mau.listing_id);
  const sach = loc(mau.tieu_de, phone);
  console.log('\n--- Vi du mot tin sau khi xu ly ---');
  console.log(`  truoc : ${mau.tieu_de.slice(0, 110)}`);
  console.log(`  sau   : ${catTieuDe(sach).slice(0, 110)}`);
  console.log(`  phone : ${mau.dien_thoai || '(khong co)'}  ->  ${phone}`);
  console.log(`  muc   : cid ${mau.cid} -> ${chonMuc(Number(mau.cid)).id}`);
  console.log(`  gia   : ${JSON.stringify(mau.gia)} -> ${docGia(mau.gia) === null ? 'thoa thuan' : '$' + docGia(mau.gia).toLocaleString('en-US')}`);
}
