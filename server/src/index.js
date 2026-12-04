/* Chạy máy chủ trên máy mình. Trên Vercel thì api/[...path].js là điểm vào. */
import { app } from './app.js';
import { PORT, ADMIN_PASSWORD, MAIL_ENABLED, TURSO } from './config.js';

app.listen(PORT, () => {
  console.log(`May chu rao vat: http://localhost:${PORT}`);
  console.log(`Co so du lieu: ${TURSO.url.replace(/\/\/.*@/, '//')}`);
  if (!ADMIN_PASSWORD) {
    console.log('Luu y: chua dat ADMIN_PASSWORD trong .env nen trang quan tri dang tat.');
  }
  if (!MAIL_ENABLED) {
    console.log('Luu y: chua khai bao SMTP_HOST va SMTP_USER trong .env.');
    console.log('       Thu xac minh email va thu dat lai mat khau KHONG duoc gui di,');
    console.log('       chi duoc ghi vao data/emails.log de ban tu lay duong dan.');
  }
});
