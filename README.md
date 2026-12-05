# Góc Rao Vặt Việt

Trang rao vặt cho cộng đồng người Việt tại Hoa Kỳ: nhà cho thuê, phòng ở ghép, việc nail,
việc hãng, xe bán, sang nhượng cơ sở, dịch vụ sửa chữa, khai thuế, cơm tháng, tìm người thân.

- **Frontend**: React 18 + Vite + React Router (thư mục `web`)
- **Backend**: Node.js + Express (thư mục `server`)
- **Cơ sở dữ liệu**: Turso (libSQL) qua `@libsql/client` — vẫn là SQLite, chỉ nằm sau một đường mạng
- **Hình ảnh**: Vercel Blob
- **Triển khai**: Vercel — xem [mục 9](#9-đưa-lên-vercel)

Trước đây dữ liệu nằm trong một tệp SQLite trên đĩa và hình nằm trong `server/uploads`. Cách đó
chạy tốt trên một máy chủ của riêng mình, nhưng không chạy được trên Vercel: hệ tệp ở đó là
chỉ-đọc, nên ngay câu `PRAGMA journal_mode = WAL` lúc khởi động đã là một lệnh ghi và bị từ chối.

Vì libSQL vẫn là SQLite nên **toàn bộ câu SQL giữ nguyên không đổi một chữ**; chỉ có điều mọi
lời gọi giờ là bất đồng bộ và chỗ gọi phải có `await`.

Ngoài ra còn `index.html` ở thư mục gốc: bản mẫu giao diện chạy một mình, không cần máy chủ.
Mở bằng trình duyệt để xem nhanh, không dùng cho trang thật.

---

## 1. Chạy lần đầu

Cần Node.js phiên bản 22.5 trở lên (`node -v` để kiểm tra).

Mở **hai** cửa sổ dòng lệnh.

**Cửa sổ 1 — máy chủ:**

```bash
cd server
npm install
copy .env.example .env      # trên macOS hoặc Linux dùng: cp .env.example .env
npm run seed                # nạp 26 tin mẫu, bỏ qua nếu không muốn
npm run dev
```

Máy chủ chạy ở <http://localhost:4000>.

**Cửa sổ 2 — giao diện:**

```bash
cd web
npm install
npm run dev
```

Mở <http://localhost:5173>. Vite tự chuyển các lời gọi `/api` và `/uploads` sang cổng 4000,
nên không cần chỉnh gì thêm.

### Gửi email (cho chức năng quên mật khẩu)

Trang gửi hai loại thư: **xác minh email** lúc mở tài khoản, và **đặt lại mật khẩu**.

Chưa khai báo SMTP thì email **không gửi đi**, chỉ ghi vào `server/data/emails.log` và in ra
màn hình dòng lệnh. Đủ để thử lúc đang dựng trang: mở tập tin đó, chép đường dẫn, dán vào trình duyệt.

Lúc đó máy chủ báo ngay khi khởi động:

```
Luu y: chua khai bao SMTP_HOST va SMTP_USER trong .env.
       Thu xac minh email va thu dat lai mat khau KHONG duoc gui di,
       chi duoc ghi vao data/emails.log de ban tu lay duong dan.
```

và trang web cũng hiện một khung cảnh báo ở màn hình xác minh email và màn hình quên mật khẩu,
để không nói với người dùng là "đã gửi thư" trong khi chưa gửi.

> Nếu bạn chép `.env` từ `.env.example` từ sớm thì tập tin `.env` có thể còn thiếu các dòng
> `APP_URL`, `SMTP_*`, `VERIFY_HOURS`, `REQUIRE_VERIFIED`. So lại với `.env.example` và bổ sung.

Muốn gửi thật, điền vào `server/.env`:

```
APP_URL=https://trangcuaban.com        # địa chỉ thật, để đường dẫn trong thư đúng
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=ban@gmail.com
SMTP_PASS=<app password, không phải mật khẩu Gmail>
MAIL_FROM=Goc Rao Vat Viet <no-reply@trangcuaban.com>
```

Nhà nào cũng được, chỉ đổi ba dòng SMTP:

| Nhà cung cấp | SMTP_HOST | SMTP_USER | SMTP_PASS |
| --- | --- | --- | --- |
| Gmail | smtp.gmail.com | địa chỉ Gmail | app password (bật 2 bước rồi tạo) |
| Resend | smtp.resend.com | `resend` | API key |
| SendGrid | smtp.sendgrid.net | `apikey` | API key |
| Mailgun | smtp.mailgun.org | postmaster@... | mật khẩu SMTP |

### Mật khẩu quản trị

Mở `server/.env`, sửa hai dòng:

```
ADMIN_PASSWORD=mat-khau-cua-ban
SESSION_SECRET=mot-chuoi-ngau-nhien-that-dai
```

Khởi động lại máy chủ rồi vào <http://localhost:5173/quan-tri>.
Để trống `ADMIN_PASSWORD` thì trang quản trị tự tắt.

---

## 2. Chạy như trang thật (một máy chủ duy nhất)

```bash
cd web && npm run build      # tạo thư mục web/dist
cd ../server && npm start    # máy chủ phục vụ luôn cả giao diện
```

Rồi mở <http://localhost:4000>. Khi có `web/dist`, máy chủ Node phục vụ cả trang web lẫn API
trên cùng một cổng, nên chỉ cần mở một cổng ra ngoài.

Đưa lên máy chủ thật thì chạy sau Nginx hoặc Caddy, bật HTTPS, và đặt trong `.env`:

```
NODE_ENV=production
TRUST_PROXY=1
ADMIN_PASSWORD=...
SESSION_SECRET=...
```

Dữ liệu không còn nằm trong thư mục mã nguồn nữa, nên cập nhật mã không làm mất gì:

- Tin rao và tài khoản nằm trên Turso
- Hình nằm trên Vercel Blob
- `server/data/raovat.db` và `server/uploads/` chỉ còn là dữ liệu cũ, giữ lại để đối chiếu

Chạy tại chỗ vẫn cần hai biến này trong `server/.env` (lấy bằng `vercel env pull .env.local`):

```
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
BLOB_READ_WRITE_TOKEN=...
```

Muốn chạy hẳn ngoại tuyến thì trỏ `TURSO_DATABASE_URL` vào một tệp cục bộ —
`@libsql/client` mở được tệp SQLite thường:

```
TURSO_DATABASE_URL=file:C:/duong/dan/raovat.db
```

---

## 3. Chức năng đã có

**Hai thứ tiếng**

- Nút **VI / EN** ở thanh trên cùng đổi toàn bộ giao diện giữa tiếng Việt và tiếng Anh
- Lần đầu vào trang, máy đặt tiếng Việt thì ra tiếng Việt, còn lại ra tiếng Anh; sau đó nhớ lựa chọn của người dùng
- Tên mục rao vặt có sẵn cả hai thứ tiếng trong `server/src/lib/taxonomy.js`
- Lỗi từ máy chủ trả về dạng **mã lỗi**, giao diện dịch, nên câu báo lỗi cũng đúng thứ tiếng
- Nội dung tin rao giữ nguyên theo lời người đăng, không dịch tự động
- Thêm thứ tiếng khác: chép khối `en` trong `web/src/i18n.jsx` rồi dịch, và thêm vào `LANGS`

**Tài khoản**
- Mở tài khoản bằng email và mật khẩu; mật khẩu băm bằng `scrypt` của Node, không lưu dạng thường
- Phiên đăng nhập là cookie HttpOnly ký bằng HMAC, hạn 30 ngày; JavaScript của trang không đọc được
- Menu tài khoản ở đầu trang: tin đã đăng, đăng tin, hồ sơ, **đăng xuất**
- Trang hồ sơ đổi được tên hiển thị, số điện thoại và mật khẩu
- Tin gắn với tài khoản nên theo người dùng qua mọi máy
- **Quên mật khẩu**: xin đường dẫn qua email, hạn 60 phút, chỉ dùng được một lần
- Đổi mật khẩu thì mọi máy khác bị đăng xuất, máy đang dùng vẫn ở lại
- **Xác minh email**: mở tài khoản xong vẫn đăng nhập và xem tin được, nhưng phải xác minh
  email mới đăng tin được. Có dải nhắc ở đầu trang và nút gửi lại thư.
  Tắt bằng `REQUIRE_VERIFIED=0` trong `.env` nếu không muốn bắt buộc.

**Người xem**

- Tìm kiếm không dấu: gõ `phong cho thue` vẫn ra `phòng cho thuê`
- Lọc theo mục, thành phố, khoảng giá, chỉ tin nổi bật, chỉ tin có hình, chỉ tin đã lưu
- Sắp xếp mới nhất, cũ nhất, giá thấp đến cao, giá cao đến thấp
- Phân trang theo số trang, 24 tin mỗi trang; số trang nằm trong địa chỉ (`?trang=3`)
  nên gửi đường dẫn cho nhau và nút Lùi của trình duyệt đều đúng. Đổi bộ lọc thì về trang 1
- Xem lưới hoặc danh sách; bộ lọc thành tấm trượt từ đáy trên điện thoại
- Trang chi tiết có thư viện hình, số điện thoại che một phần, bấm mới hiện và chép được
- Lưu tin bằng hình trái tim (lưu trong trình duyệt)
- Báo tin xấu, có chọn lý do
- Nền sáng và nền tối tự theo máy, bấm đổi được

**Người đăng tin** — cần đăng nhập

- Vào trang đăng tin khi chưa đăng nhập thì hiện màn hình mời đăng nhập, kèm lý do
- Biểu mẫu kiểm tra từng ô, báo lỗi đúng thứ tiếng đang chọn
- Giá theo ba kiểu: có giá, thoả thuận, miễn phí; kèm đơn vị mỗi tháng, mỗi giờ, mỗi tuần…
- Tải tối đa 4 hình, kéo thả được, mỗi hình dưới 5MB
- Tên và số điện thoại điền sẵn từ hồ sơ tài khoản
- Trang “Tin của tôi”: sửa, gia hạn, xoá tin của chính mình

**Ban quản trị** — `/quan-tri`

- Số liệu: tin đang hiển thị, bị báo cáo, bị ẩn, hết hạn, lượt xem
- Lọc theo thẻ: bị báo cáo, đang hiển thị, bị ẩn, hết hạn, tất cả; có ô tìm kiếm
- Ẩn hoặc hiện tin, đánh dấu nổi bật, gia hạn, xoá hẳn, đánh dấu đã xử lý báo cáo
- Xem danh sách báo cáo của người đọc

**Bảo vệ cơ bản**

- Giới hạn theo IP: 5 tin mỗi giờ, 60 hình mỗi giờ, 10 báo cáo mỗi giờ, 15 lần thử đăng nhập mỗi 15 phút, 5 lần mở tài khoản mỗi giờ
- Mật khẩu băm bằng `scrypt`, so sánh bằng `timingSafeEqual`
- Sai email hay sai mật khẩu đều trả cùng một câu, để không lộ email nào đã đăng ký
- Chỉ chủ tin mới sửa, gia hạn hoặc xoá được tin của mình
- Xin đặt lại mật khẩu luôn trả cùng một câu, dù email có thật hay không
- Mã đặt lại chỉ lưu dạng băm SHA-256 trong cơ sở dữ liệu, không lưu mã thật
- Mã đặt lại hết hạn sau 60 phút, dùng một lần, xin mã mới thì mã cũ chết theo
- Mã xác minh email cũng chỉ lưu dạng băm, hạn 48 giờ, dùng một lần
- Mã xác minh phát cho địa chỉ cũ không dùng được nếu người dùng đã đổi email
- Chỉ tài khoản đã xác minh email mới đăng tin được, chặn ở máy chủ chứ không chỉ giấu nút
- Chỉ nhận hình JPG, PNG, WEBP; tên tập tin do máy chủ đặt lại
- Phiên quản trị ký bằng HMAC, lưu trong cookie HttpOnly
- Mọi câu lệnh SQL đều dùng tham số, không ghép chuỗi
- Tin tự hết hạn sau `AD_DAYS` ngày (mặc định 30)

---

## 4. Sửa nội dung cho hợp với trang của bạn

| Muốn đổi | Sửa tập tin |
| --- | --- |
| Mục rao vặt, thành phố, đơn vị giá | `server/src/lib/taxonomy.js` |
| Số ngày tin hiển thị | `AD_DAYS` trong `server/.env` |
| Tin mẫu | `server/src/seed.js`, rồi chạy `npm run reset` |
| Màu sắc, kiểu chữ, bố cục | `web/src/styles.css` (các biến trong `:root`) |
| Tên trang, số điện thoại, email | `web/src/components/Header.jsx` và `web/src/components/Misc.jsx` |
| Mọi câu chữ trên giao diện, cả hai thứ tiếng | `web/src/i18n.jsx` |
| Thể lệ, giá biểu, câu hỏi thường gặp | `web/src/i18n.jsx` (các khoá bắt đầu bằng `guide.`) |
| Nội dung thư gửi đi | `server/src/lib/mailer.js` |
| Bắt buộc xác minh email hay không | `REQUIRE_VERIFIED` trong `server/.env` |

Danh sách mục và thành phố chỉ khai báo một chỗ ở `taxonomy.js`; giao diện lấy về qua
`GET /api/meta` nên không phải sửa hai nơi.

---

## 5. Nạp dữ liệu khảo sát làm tin mẫu

Script [server/src/import-raovat.js](server/src/import-raovat.js) nạp tập tin
`raovat_5ngay.json` vào cơ sở dữ liệu dưới dạng **tin mẫu**.

```bash
cd server
npm run import -- --dry-run     # xem trước, không ghi gì
npm run import                   # nạp thật
npm run import -- --limit 50     # chỉ nạp 50 tin đầu
npm run import -- --undo         # xoá hết tin đã nạp bằng script này
npm run import -- --file D:\duong\dan\khac.json
```

Năm mục dưới đây được thêm vào taxonomy chính vì dữ liệu khảo sát cho thấy có người
đăng đều: `viec-khac`, `dich-vu-khac`, `dam-bop`, `sua-may`, `bang-hieu`.
Nhờ vậy 392 tin khớp mục trực tiếp, không phải xếp tạm.

Script làm những việc sau với mỗi tin:

| Việc | Cách làm |
| --- | --- |
| Số điện thoại | Thay bằng số giả dải `555-01xx`, giữ lại mã vùng. Lọc cả số nằm trong tiêu đề. |
| Hình | Không lấy, vì hình nằm trên máy chủ của trang khác |
| Tiêu đề | Cắt còn 118 ký tự, cắt ở chỗ hết từ; bản đầy đủ nằm trong phần mô tả |
| Mô tả | Tiêu đề gốc + một dòng ghi rõ đây là tin mẫu và số điện thoại là số giả |
| Giá | `$68,500` → `68500`; không có giá → "giá thoả thuận" |
| Thành phố | Dò tên thành phố trong tiêu đề; không thấy thì để "Toàn nước Mỹ" |
| Mã tin | Tính cố định từ `listing_id`, nên chạy lại là cập nhật chứ không sinh tin trùng |
| Chủ tin | Không gắn tài khoản nào, chỉ ban quản trị xoá được |

**Chốt an toàn**: trước khi ghi, script soi lại tiêu đề và mô tả; còn sót số điện thoại
nào ngoài dải `555-01xx` thì bỏ qua tin đó và báo ra màn hình. Thà bỏ sót một tin còn hơn
đăng số thật của người khác lên trang.

Tin đã nạp đánh dấu `ip = 'import:nvrv'` trong bảng `ads`, nên `--undo` xoá đúng
những tin đó và không đụng tới tin mẫu gốc hay tin người dùng đăng.

> Script cố ý **không** có tuỳ chọn giữ số điện thoại thật. Dữ liệu này là tin của
> người khác trên một trang khác; đăng lại số của họ nghĩa là người vào trang sẽ gọi
> cho những người chưa từng đăng tin ở đây.

## 6. Danh sách API

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/meta` | Mục rao vặt, thành phố, số tin từng mục |
| GET | `/api/ads` | Danh sách tin. Tham số: `q, cat, city, pmin, pmax, featured, photo, sort, page, perPage` |
| GET | `/api/ads/featured` | Tin nổi bật |
| GET | `/api/ads/:id` | Chi tiết một tin, kèm tin cùng mục |
| POST | `/api/ads` | Đăng tin — **cần đăng nhập** |
| PATCH | `/api/ads/:id` | Sửa tin — chủ tin |
| DELETE | `/api/ads/:id` | Xoá tin — chủ tin |
| POST | `/api/ads/:id/renew` | Gia hạn tin — chủ tin |
| POST | `/api/ads/:id/report` | Báo tin xấu |
| GET | `/api/my-ads` | Tin của người đang đăng nhập |
| POST | `/api/auth/signup` | Mở tài khoản |
| POST | `/api/auth/login` | Đăng nhập |
| POST | `/api/auth/logout` | Đăng xuất |
| GET | `/api/auth/me` | Ai đang đăng nhập, kèm số liệu |
| PATCH | `/api/auth/me` | Đổi tên hiển thị, số điện thoại, mật khẩu |
| POST | `/api/auth/forgot` | Xin đường dẫn đặt lại mật khẩu |
| GET | `/api/auth/reset/:token` | Đường dẫn còn dùng được không |
| POST | `/api/auth/reset` | Đặt mật khẩu mới rồi đăng nhập luôn |
| GET | `/api/auth/verify/:token` | Xác minh email rồi đăng nhập luôn |
| POST | `/api/auth/resend` | Gửi lại thư xác minh |
| POST | `/api/uploads` | Tải hình lên (multipart, trường `images`) |
| POST | `/api/admin/login` | Đăng nhập quản trị |
| GET | `/api/admin/stats` · `/api/admin/ads` · `/api/admin/reports` | Dữ liệu quản trị |
| PATCH / DELETE | `/api/admin/ads/:id` | Ẩn, nổi bật, gia hạn, xoá |

---

## 7. Những việc nên làm tiếp

Trang đã chạy được cho cộng đồng, nhưng nếu lượng người dùng lớn lên thì nên thêm:

1. **Thanh toán cho tin nổi bật** — ô “đưa lên tin nổi bật” hiện miễn phí. Nối Stripe vào bước
   cuối lúc đăng tin thì mới thu được tiền theo giá biểu.
2. **Thu nhỏ hình khi tải lên** — hiện giữ nguyên tập tin gốc, tốn chỗ và tải chậm.
   Dùng `sharp` để tạo thêm bản nhỏ cho thẻ tin.
3. **Gửi email** — báo cho người đăng khi tin sắp hết hạn, và báo ban quản trị khi có tin bị báo cáo.
4. **Chống rác kỹ hơn** — hiện có xác minh email và giới hạn theo IP. Thêm xác minh số điện
   thoại bằng OTP sẽ chặn được gần hết, vì email giả dễ tạo hơn số điện thoại.
5. **Sao lưu** — chép `server/data/raovat.db` và `server/uploads/` theo lịch hàng ngày.
6. **Đổi sang PostgreSQL** nếu cần chạy nhiều máy chủ cùng lúc. Toàn bộ truy vấn nằm trong
   `server/src/routes`, chuyển sang `pg` không khó vì đều là SQL thuần.

---

## 8. Cấu trúc thư mục

```
raovat/
  index.html              bản mẫu giao diện chạy một mình
  README.md
  server/
    .env.example
    src/
      index.js            khởi tạo Express, phục vụ web/dist khi đã build
      config.js           đọc biến môi trường, tạo thư mục data và uploads
      db.js               mở SQLite, tạo bảng, đổi hàng thành đối tượng
      seed.js             nạp tin mẫu
      lib/
        taxonomy.js       mục rao vặt và thành phố
        text.js           bỏ dấu tiếng Việt, định dạng số điện thoại
        validate.js       kiểm tra dữ liệu tin
        auth.js           mật khẩu và phiên quản trị
        mailer.js         gửi email, chưa có SMTP thì ghi ra data/emails.log
        rateLimit.js      giới hạn số lần gọi theo IP
        png.js            sinh hình minh hoạ cho tin mẫu
      routes/
        ads.js            tin rao
        uploads.js        tải hình
        admin.js          quản trị
        auth.js           tài khoản người dùng: mở, đăng nhập, đăng xuất, hồ sơ
  web/
    index.html
    vite.config.js
    src/
      main.jsx  App.jsx  styles.css  api.js  store.jsx  icons.jsx
      i18n.jsx        từ điển tiếng Việt và tiếng Anh
      auth.jsx        ai đang đăng nhập
      lib/format.js
      components/   Header, Drawer, Filters, AdCard, ImageUpload, Misc
      pages/        Home, AdDetail, PostAd, MyAds, Account,
                    ResetPassword, VerifyEmail, Guide, Admin
```

---

## 9. Đưa lên Vercel

### Cấu trúc khi chạy trên Vercel

| Phần | Chạy ở đâu |
|---|---|
| Trang web (`web/dist`) | tệp tĩnh trên mạng phân phối của Vercel |
| API (`/api/*`) | một Vercel Function, chính là app Express |
| Tin rao, tài khoản | Turso |
| Hình người dùng tải lên | Vercel Blob |

Điểm vào của function là `api/index.js`, đi kèm lệnh rewrite `/api/(.*)` → `/api/index` trong
`vercel.json`. Vercel giữ nguyên đường dẫn ban đầu trong `req.url` khi viết lại sang một hàm, nên
Express vẫn nhận đúng `/api/ads/abc123?x=1`.

**Đừng đổi sang `api/[...path].js`.** Trông như tuyến bắt tất và khỏi cần rewrite, nhưng trong
thư mục `api/` của Vercel thì `[...path]` chỉ khớp được **một** đoạn đường dẫn — khác với cách
Next.js hiểu cú pháp đó. Hậu quả là `/api/ads` vào được hàm còn `/api/ads/abc123` trả về trang
404 của Vercel, tức là xem danh sách tin thì được mà mở một tin thì không.

### Các bước

```bash
npm install
vercel link

# 1. Cơ sở dữ liệu và kho hình
vercel integration add tursocloud/database --plan starter -m region=iad1
vercel blob create-store raovat-hinh --access public --yes

# 2. Dựng bảng rồi chuyển dữ liệu cũ sang
vercel env pull .env.local
npm run migrate
npm run migrate:data        # thêm --chi-thu để chạy thử, không ghi gì

# 3. Triển khai
vercel deploy               # bản thử
vercel deploy --prod        # bản thật
```

Lần đầu chạy `vercel integration add` sẽ dừng lại và đưa một đường dẫn để bấm đồng ý điều khoản
của nhà cung cấp trong trình duyệt. Bấm xong thì chạy lại đúng câu lệnh đó.

### Biến môi trường cần đặt trên Vercel

| Biến | Dùng để làm gì |
|---|---|
| `SESSION_SECRET` | khoá ký cookie đăng nhập. Ít nhất 32 ký tự ngẫu nhiên |
| `ADMIN_PASSWORD` | mật khẩu trang quản trị |
| `BLOB_BASE_URL` | ghim tên miền kho hình, ví dụ `https://xxx.public.blob.vercel-storage.com` |
| `TRUST_PROXY` | đặt `1`. Không đặt thì mọi người chung một IP và giới hạn số lần gọi tính sai |
| `APP_URL` | địa chỉ công khai của trang, dùng dựng đường dẫn trong email |
| `SMTP_HOST` `SMTP_USER` `SMTP_PASS` | gửi thư xác minh và đặt lại mật khẩu |
| `TURSO_DATABASE_URL` `TURSO_AUTH_TOKEN` | tích hợp Turso tự đặt |
| `BLOB_READ_WRITE_TOKEN` | kho Blob tự đặt |

Sinh một khoá ngẫu nhiên:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Đổi `SESSION_SECRET` làm hết hiệu lực mọi phiên đăng nhập hiện có.

### Mấy chỗ dễ sập mà đã xử lý

- **Giới hạn 4,5 MB mỗi yêu cầu của Vercel Function.** Hình điện thoại 2–5 MB một tấm nên bốn
  tấm là vượt. `web/src/lib/anh.js` thu nhỏ hình ngay trên máy người dùng (cạnh dài nhất 1600px,
  JPEG 0,82) trước khi gửi, và gửi từng tấm một chứ không gộp cả bốn. Nhân đó xử lý luôn hướng
  ảnh theo EXIF, nên hình chụp dọc bằng điện thoại không còn lên trang nằm ngang.
- **Binary của rollup theo nền tảng.** `package-lock.json` sinh trên Windows chỉ ghi binary
  Windows, nên build trên Linux của Vercel báo `MODULE_NOT_FOUND`. Vì vậy `web/package.json`
  khai thẳng `@rollup/rollup-linux-x64-gnu` trong `optionalDependencies`, **và số phiên bản của
  nó phải luôn khớp với phiên bản `rollup`** — nâng cái này thì phải nâng cả cái kia.
- **Hệ tệp chỉ-đọc.** `config.js` gọi `fs.mkdirSync` ngay lúc nạp module. Đã bọc `try/catch`;
  không bọc thì function chết trước khi nhận được yêu cầu nào.
- **Express 4 không bắt promise bị reject.** Handler khai `async` mà ném lỗi thì yêu cầu treo im
  chứ không ra lỗi 500, và nhật ký cũng không có dòng nào. Mọi handler được bọc bằng `ash()`
  trong `server/src/lib/ash.js`.
- **Lược đồ bảng.** Không dựng bảng trong thân module nữa — mỗi lần khởi động nguội là gửi lại
  hơn chục câu DDL qua mạng trước khi trả lời được yêu cầu đầu tiên. Đã tách ra `npm run migrate`.
- **Ghi `last_seen`.** Trước đây ghi ở mọi yêu cầu. Trên đĩa thì không ai thấy gì, nhưng qua
  mạng thì mỗi lời gọi API phải chờ thêm một vòng đi-về. Nay mười lăm phút mới ghi một lần, và
  không chờ kết quả.
- **Ghim tên miền kho hình.** `validate.js` chỉ nhận địa chỉ hình nằm trong `BLOB_BASE_URL`.
  Chỉ kiểm hình dạng đường dẫn thôi thì ai cũng gửi lên được địa chỉ hình trong kho Blob của
  riêng họ, và tin rao trên trang mình đi hiện hình từ kho người khác.

### Những gì chưa làm

- **Giới hạn số lần gọi vẫn lưu trong bộ nhớ của tiến trình.** Vercel chạy nhiều phiên bản hàm
  cùng lúc, mỗi phiên bản một bộ đếm riêng, nên hạn mức thực tế lỏng hơn con số khai báo. Muốn
  chặt thì chuyển sang Upstash Redis, hoặc dùng luôn rate limit của Vercel WAF.
- **Hình mồ côi.** Xoá tin không xoá hình trên Blob.
- **Thư khi chưa khai SMTP.** Trước đây ghi vào `data/emails.log`; trên Vercel không ghi được nên
  thư chỉ hiện trong nhật ký function. Phải khai SMTP thật mới dùng được xác minh email và đặt
  lại mật khẩu.
- **Vite vẫn ở bản 5.** Bản vá cho mấy lỗi đã công bố của vite nằm ở bản 8, nhưng toàn bộ số lỗi
  đó thuộc phần dev server, không ảnh hưởng bản build đưa lên trang. Nâng ba phiên bản lớn nên
  làm riêng, không làm lẫn vào một lần triển khai.
