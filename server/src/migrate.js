/* ==========================================================================
   Dựng bảng trên Turso. Chạy một lần mỗi khi lược đồ đổi:

       npm run migrate

   Vì sao tách ra khỏi thân module: bản cũ gọi CREATE TABLE và ALTER TABLE
   ngay lúc nạp db.js và routes/auth.js. Trên một máy chủ chạy suốt thì việc
   đó xảy ra đúng một lần lúc khởi động. Trên Vercel thì mỗi phiên bản hàm
   mới là nạp lại, tức là mỗi lần khởi động nguội lại gửi thêm chục câu DDL
   qua mạng trước khi trả lời được yêu cầu đầu tiên — vừa chậm vừa vô ích.
   ========================================================================== */
import { db, dongKetNoi } from './db.js';

const BANG = `
CREATE TABLE IF NOT EXISTS ads (
  id           TEXT PRIMARY KEY,
  cat          TEXT    NOT NULL,
  title        TEXT    NOT NULL,
  price        INTEGER,                      -- NULL = thoa thuan, 0 = mien phi
  unit         TEXT    NOT NULL DEFAULT '',
  city         TEXT    NOT NULL,
  area         TEXT    NOT NULL DEFAULT '',
  descr        TEXT    NOT NULL,
  seller       TEXT    NOT NULL,
  phone        TEXT    NOT NULL,
  email        TEXT    NOT NULL DEFAULT '',
  images       TEXT    NOT NULL DEFAULT '[]',
  featured     INTEGER NOT NULL DEFAULT 0,
  status       TEXT    NOT NULL DEFAULT 'live',   -- live | hidden
  views        INTEGER NOT NULL DEFAULT 0,
  reports      INTEGER NOT NULL DEFAULT 0,
  search_text  TEXT    NOT NULL DEFAULT '',
  manage_token TEXT    NOT NULL,
  ip           TEXT    NOT NULL DEFAULT '',
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ads_browse  ON ads(status, expires_at, created_at DESC);
CREATE INDEX IF NOT EXISTS ads_cat     ON ads(cat);
CREATE INDEX IF NOT EXISTS ads_city    ON ads(city);
CREATE INDEX IF NOT EXISTS ads_token   ON ads(manage_token);

CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id      TEXT NOT NULL,
  reason     TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  ip         TEXT NOT NULL DEFAULT '',
  handled    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_ad ON reports(ad_id);

CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,     -- luon luu dang chu thuong
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL DEFAULT '',
  pw_salt    TEXT NOT NULL,
  pw_hash    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS users_email ON users(email);

CREATE TABLE IF NOT EXISTS email_verifications (
  token_hash TEXT PRIMARY KEY,          -- chi luu ban bam, khong luu ma that
  user_id    TEXT NOT NULL,
  email      TEXT NOT NULL,             -- dia chi luc xin ma
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS verifs_user ON email_verifications(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,          -- chi luu ban bam, khong luu ma that
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS resets_user ON password_resets(user_id);
`;

/** Các cột thêm sau, giữ cho bảng cũ lên được lược đồ mới. */
const COT_THEM = [
  ['users', 'token_version', 'ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1'],
  ['users', 'email_verified', 'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0'],
  ['ads', 'user_id', "ALTER TABLE ads ADD COLUMN user_id TEXT NOT NULL DEFAULT ''"],
  ['users', 'role', "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'"],
];

async function cot(bang) {
  const rows = await db.prepare(`PRAGMA table_info(${bang})`).all();
  return new Set(rows.map((c) => c.name));
}

async function chay() {
  console.log('Dung bang tren Turso...');
  await db.exec(BANG);

  for (const [bang, ten, sql] of COT_THEM) {
    const co = await cot(bang);
    if (co.has(ten)) {
      console.log(`  - ${bang}.${ten}: da co`);
      continue;
    }
    await db.exec(sql);
    console.log(`  + ${bang}.${ten}: da them`);
  }
  await db.exec('CREATE INDEX IF NOT EXISTS ads_user ON ads(user_id)');

  const dem = async (b) => Number((await db.prepare(`SELECT COUNT(*) AS n FROM ${b}`).get())?.n || 0);
  console.log('Xong. So hang hien co:');
  for (const b of ['ads', 'users', 'reports']) console.log(`  ${b}: ${await dem(b)}`);
  dongKetNoi();
}

chay().catch((e) => {
  console.error('Migrate that bai:', e.message);
  process.exit(1);
});
