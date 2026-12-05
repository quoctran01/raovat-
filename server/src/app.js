import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import {
  UPLOAD_DIR, WEB_DIST, CORS_ORIGINS, TRUST_PROXY, ADMIN_PASSWORD, TREN_VERCEL,
} from './config.js';
import { router as adsRouter } from './routes/ads.js';
import { router as uploadsRouter } from './routes/uploads.js';
import { router as adminRouter } from './routes/admin.js';
import { router as importRouter } from './routes/import.js';
import { router as authRouter, attachUser } from './routes/auth.js';
import { mountSeo, templateExists } from './seo.js';

/* ==========================================================================
   Dựng ứng dụng Express. Tách khỏi index.js để dùng được ở hai nơi:
   - src/index.js  : chạy trên máy mình, có app.listen()
   - api/[...path] : chạy trên Vercel, không listen, Vercel tự gọi vào
   ========================================================================== */

export const app = express();

// Trên Vercel mọi yêu cầu đều đi qua lớp đệm của họ, nên không bật cái này
// thì req.ip là địa chỉ của lớp đệm — tức là CẢ THIÊN HẠ chung một IP, và
// mọi giới hạn số lần gọi (đăng nhập, đăng tin, báo tin) tính sai hoàn toàn.
if (TRUST_PROXY || TREN_VERCEL) app.set('trust proxy', 1);
app.disable('x-powered-by');

// CORS chỉ dành cho API và hình, không áp cho trang web và tập tin tĩnh.
// Nguồn lạ thì chỉ không gắn header CORS, chứ không trả lỗi, để yêu cầu
// cùng nguồn (như chính tập tin JS của trang) vẫn chạy bình thường.
const corsMw = cors({
  origin(origin, cb) {
    if (!origin || CORS_ORIGINS.includes(origin)) return cb(null, true);
    cb(null, false);
  },
  credentials: true,
});

app.use(express.json({ limit: '256kb' }));

// Vài header an toàn cơ bản
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Hình do người dùng tải lên.
//
// Chỉ còn dùng khi chạy trên máy mình với dữ liệu cũ. Trên Vercel hình nằm
// ở Vercel Blob và được phục vụ từ tên miền của kho đó, không đi qua đây.
if (!TREN_VERCEL && fs.existsSync(UPLOAD_DIR)) {
  app.use(
    '/uploads',
    corsMw,
    express.static(UPLOAD_DIR, {
      maxAge: '30d',
      index: false,
      setHeaders(res) {
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    }),
  );
}

// API
app.use('/api', corsMw);
app.use('/api', attachUser);          // gắn req.user nếu có cookie đăng nhập
app.use('/api', authRouter);
app.use('/api', adsRouter);
app.use('/api', uploadsRouter);
app.use('/api', adminRouter);
app.use('/api', importRouter);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, adminEnabled: !!ADMIN_PASSWORD, time: Date.now() });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Không có tuyến API này.' }));

// Trang web.
//
// Trên Vercel: tập tin tĩnh và trang nhà "/" do mạng phân phối của họ phục vụ
// thẳng; mọi địa chỉ còn lại (vd. /tin/abc, /muc/nha, /robots.txt) được
// vercel.json chuyển vào đây để dựng thẻ <head> SEO theo từng trang.
// Chạy một máy chủ duy nhất thì phục vụ luôn tập tin tĩnh.
if (TREN_VERCEL || templateExists()) {
  if (!TREN_VERCEL) app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
  mountSeo(app);
} else {
  app.get('/', (req, res) => {
    res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send(
        'May chu rao vat dang chay.\n' +
          'API: /api/health, /api/meta, /api/ads\n' +
          'Chua co ban build cua frontend. Chay "npm run dev" trong thu muc web.\n',
      );
  });
}

// Bắt lỗi còn lại
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[loi]', err);
  if (res.headersSent) return;
  res.status(status).json({ error: err.message || 'Máy chủ gặp lỗi.' });
});

export default app;
