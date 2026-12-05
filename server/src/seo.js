/* ==========================================================================
   SEO: dựng phần <head> ngay trên máy chủ cho từng trang.

   Trang web là React chạy trên trình duyệt, nên HTML gốc của mọi địa chỉ đều
   giống hệt nhau. Google còn chạy JS để đọc, nhưng Facebook, Zalo, Messenger,
   Bing... thì không: dán link một tin rao chỉ hiện "Góc Rao Vặt Việt" chung chung.

   Ở đây lấy index.html đã build, thay tiêu đề, mô tả, thẻ og:*, canonical,
   robots và JSON-LD theo từng trang rồi trả về. Phần thân vẫn để React vẽ.
   Kèm luôn /robots.txt và /sitemap.xml.

   Trang nhà "/" vẫn là tệp tĩnh do Vercel phục vụ thẳng, không qua đây.
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { db, rowToAd } from './db.js';
import { WEB_DIST, APP_URL } from './config.js';
import { CATEGORIES, GROUP_BY_ID, SUB_BY_ID } from './lib/taxonomy.js';

const SITE_NAME = 'Góc Rao Vặt Việt';
const DEFAULT_TITLE = 'Góc Rao Vặt Việt — Chợ rao vặt của người Việt tại Hoa Kỳ';
const DEFAULT_DESC =
  'Nhà cho thuê, phòng ở ghép, việc nail, việc hãng, xe bán, sang nhượng cơ sở và dịch vụ trong cộng đồng người Việt tại Hoa Kỳ. Đăng tin miễn phí.';

/** Trang riêng tư: không cho lập chỉ mục. */
const PRIVATE = [
  '/quan-tri', '/dang-nhap', '/mo-tai-khoan', '/tai-khoan', '/tin-cua-toi',
  '/dang-tin', '/quen-mat-khau', '/dat-lai-mat-khau', '/xac-minh-email',
];

/* ---------------- địa chỉ gốc ---------------- */

/**
 * Địa chỉ chính thức của trang, dùng cho canonical và sitemap.
 * Ưu tiên SITE_URL (đặt khi có tên miền riêng), rồi APP_URL nếu không phải
 * localhost, cuối cùng mới lấy theo tên miền của yêu cầu.
 */
export function siteUrl(req) {
  const fromEnv = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  if (APP_URL && !/localhost|127\.0\.0\.1/.test(APP_URL)) return APP_URL;
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0];
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

/* ---------------- khuôn index.html ---------------- */

let khuon = null;
function template() {
  if (khuon) return khuon;
  const file = path.join(WEB_DIST, 'index.html');
  let html = fs.readFileSync(file, 'utf8');
  // Bỏ các thẻ sẽ được dựng lại theo từng trang
  html = html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+name="description"[^>]*>\s*/i, '')
    .replace(/<meta\s+property="og:[^"]*"[^>]*>\s*/gi, '');
  khuon = html;
  return khuon;
}

export const templateExists = () => fs.existsSync(path.join(WEB_DIST, 'index.html'));

/* ---------------- tiện ích ---------------- */

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Rút gọn mô tả về một đoạn văn ~155 ký tự, cắt ở ranh giới từ. */
function shorten(text, max = 155) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : max).replace(/[,.;:\-–—\s]+$/, '') + '…';
}

const fmtPrice = (ad) => {
  if (ad.price === null) return '';
  if (ad.price === 0) return 'Miễn phí';
  return `$${ad.price.toLocaleString('en-US')}${ad.unit || ''}`;
};

/** JSON trong <script> phải chặn được chuỗi "</script>" lọt vào từ nội dung tin. */
const jsonLd = (obj) =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

/* ---------------- dựng trang ---------------- */

function render({ title, desc, canonical, image, type = 'website', robots, ld = [] }) {
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    robots ? `<meta name="robots" content="${robots}" />` : '',
    canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : '',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    canonical ? `<meta property="og:url" content="${esc(canonical)}" />` : '',
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    ...ld.map(jsonLd),
  ].filter(Boolean);
  return template().replace(/<\/head>/i, `    ${tags.join('\n    ')}\n  </head>`);
}

/** Thông tin cho thẻ <head> của từng địa chỉ. Trả { status, meta }. */
async function metaFor(req, base) {
  const p = req.path.replace(/\/+$/, '') || '/';
  const canonical = base + p;

  if (PRIVATE.some((x) => p === x || p.startsWith(x + '/'))) {
    return { status: 200, meta: { title: DEFAULT_TITLE, desc: DEFAULT_DESC, robots: 'noindex, nofollow' } };
  }

  if (p === '/') {
    // Trang tìm kiếm (?q=...) là nội dung mỏng, trùng lặp: không lập chỉ mục
    const robots = req.query.q ? 'noindex, follow' : undefined;
    return { status: 200, meta: { title: DEFAULT_TITLE, desc: DEFAULT_DESC, canonical: base + '/', robots } };
  }

  if (p === '/huong-dan') {
    return {
      status: 200,
      meta: {
        title: `Thể lệ đăng tin, giá biểu và giao dịch an toàn — ${SITE_NAME}`,
        desc: 'Cách đăng tin rao vặt miễn phí, quy định nội dung, giá biểu tin nổi bật và lời khuyên giao dịch an toàn, tránh lừa đảo.',
        canonical,
      },
    };
  }

  let m = p.match(/^\/muc\/([a-z0-9-]+)$/);
  if (m) {
    const g = GROUP_BY_ID.get(m[1]);
    const s = SUB_BY_ID.get(m[1]);
    if (!g && !s) return notFound();
    const name = g ? g.name : s.sub.name;
    const subs = g ? g.subs.map((x) => x.name.split(' · ')[0].toLowerCase()).join(', ') : '';
    return {
      status: 200,
      meta: {
        title: `${name} — Chợ rao vặt người Việt tại Mỹ | ${SITE_NAME}`,
        desc: shorten(
          g
            ? `Rao vặt ${name.toLowerCase()} của người Việt tại Hoa Kỳ: ${subs}. Tin mới mỗi ngày, gọi thẳng người đăng, đăng tin miễn phí.`
            : `Rao vặt ${name.toLowerCase()} của người Việt tại Hoa Kỳ. Tin mới mỗi ngày, gọi thẳng người đăng, đăng tin miễn phí.`,
        ),
        canonical,
        robots: req.query.q ? 'noindex, follow' : undefined,
      },
    };
  }

  m = p.match(/^\/tin\/([a-z0-9]{1,24})$/i);
  if (m) {
    const row = await db.prepare('SELECT * FROM ads WHERE id = ?').get(m[1]);
    if (!row || row.status !== 'live' || Number(row.expires_at) <= Date.now()) return notFound();
    const ad = rowToAd(row);
    // Tin đồng bộ nhận biết qua dấu nguồn ở cột ip (import:*), không dựa tên
    // người đăng — người dùng đặt seller trùng tên trang không đánh lừa được.
    const daDongBo = String(row.ip || '').startsWith('import:');
    const sub = SUB_BY_ID.get(ad.cat);
    const price = fmtPrice(ad);
    const where = ad.city && ad.city !== 'Toàn nước Mỹ' ? ad.city : '';
    const desc = shorten(
      [price, sub ? sub.sub.name : '', where, ad.descr].filter(Boolean).join(' — '),
    );
    return {
      status: 200,
      meta: {
        title: `${ad.title} — ${SITE_NAME}`,
        desc,
        canonical,
        image: ad.images[0],
        type: 'article',
        // Tin đồng bộ từ trang khác mang tên trang nguồn ở ô người đăng, không
        // phải tên nhà tuyển dụng; khai JobPosting cho chúng là khai sai, Google
        // có thể phạt cả trang. Chỉ gắn cho tin người dùng tự đăng.
        ld: sub && sub.group.id === 'viec' && !daDongBo ? [jobPosting(ad, canonical)] : [],
      },
    };
  }

  return notFound();
}

const notFound = () => ({
  status: 404,
  meta: { title: `Không có trang này — ${SITE_NAME}`, desc: DEFAULT_DESC, robots: 'noindex' },
});

/**
 * JobPosting cho tin việc làm, để có thể lên mục Google Jobs.
 * Tin "Toàn nước Mỹ" không có nơi làm cụ thể nên bỏ jobLocation.
 */
function jobPosting(ad, url) {
  const [locality, region] = String(ad.city || '').split(',').map((s) => s.trim());
  const o = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: ad.title,
    description: esc(ad.descr).replace(/\n/g, '<br>'),
    datePosted: new Date(ad.createdAt).toISOString(),
    validThrough: new Date(ad.expiresAt).toISOString(),
    hiringOrganization: { '@type': 'Organization', name: ad.seller || SITE_NAME },
    url,
    directApply: false,
  };
  if (region) {
    o.jobLocation = {
      '@type': 'Place',
      address: { '@type': 'PostalAddress', addressLocality: locality, addressRegion: region, addressCountry: 'US' },
    };
  } else {
    o.jobLocationType = 'TELECOMMUTE';
    o.applicantLocationRequirements = { '@type': 'Country', name: 'USA' };
  }
  const unitMap = { '/giờ': 'HOUR', '/ngày': 'DAY', '/tuần': 'WEEK', '/tháng': 'MONTH' };
  if (ad.price > 0 && unitMap[ad.unit]) {
    o.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: 'USD',
      value: { '@type': 'QuantitativeValue', value: ad.price, unitText: unitMap[ad.unit] },
    };
  }
  return o;
}

/* ---------------- tuyến ---------------- */

/** Gắn /robots.txt, /sitemap.xml và trang HTML có SEO vào app. */
export function mountSeo(app) {
  app.get('/robots.txt', (req, res) => {
    const base = siteUrl(req);
    res
      .type('text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=0, s-maxage=86400')
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Allow: /api/meta',
          'Allow: /api/ads',
          'Disallow: /api/',
          ...PRIVATE.map((x) => `Disallow: ${x}`),
          '',
          `Sitemap: ${base}/sitemap.xml`,
          '',
        ].join('\n'),
      );
  });

  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const base = siteUrl(req);
      const rows = await db
        .prepare(
          `SELECT id, updated_at FROM ads WHERE status = 'live' AND expires_at > ?
           ORDER BY created_at DESC LIMIT 45000`,
        )
        .all(Date.now());
      const day = (t) => new Date(Number(t)).toISOString().slice(0, 10);
      const urls = [
        `<url><loc>${base}/</loc><changefreq>hourly</changefreq></url>`,
        `<url><loc>${base}/huong-dan</loc><changefreq>monthly</changefreq></url>`,
        ...CATEGORIES.map((g) => `<url><loc>${base}/muc/${g.id}</loc><changefreq>daily</changefreq></url>`),
        ...rows.map((r) => `<url><loc>${base}/tin/${r.id}</loc><lastmod>${day(r.updated_at)}</lastmod></url>`),
      ];
      res
        .type('application/xml; charset=utf-8')
        .set('Cache-Control', 'public, max-age=0, s-maxage=3600')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
        );
    } catch (e) {
      next(e);
    }
  });

  // Tập tin tĩnh không có thật (vd. /assets/index-cu.js của bản build trước):
  // trả 404 thật, ĐỪNG trả trang HTML — trình duyệt sẽ coi HTML đó là JS.
  app.get(/^\/assets\/|\.(js|css|map|png|jpe?g|webp|gif|svg|ico|txt|xml|json|woff2?)$/i, (req, res) => {
    res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Not found');
  });

  app.get('*', async (req, res) => {
    const base = siteUrl(req);
    let out;
    try {
      out = await metaFor(req, base);
    } catch (e) {
      // Cơ sở dữ liệu trục trặc thì vẫn trả trang, chỉ là thẻ <head> chung chung
      console.error('[seo]', e);
      out = { status: 200, meta: { title: DEFAULT_TITLE, desc: DEFAULT_DESC } };
    }
    res
      .status(out.status)
      .type('html')
      .set(
        'Cache-Control',
        out.status === 200 ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'public, max-age=0, s-maxage=60',
      )
      .send(render(out.meta));
  });
}
