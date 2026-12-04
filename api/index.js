/* ==========================================================================
   Điểm vào của Vercel Function: toàn bộ /api/* chạy qua đây.

   Đi kèm với lệnh rewrite trong vercel.json:

       { "source": "/api/(.*)", "destination": "/api/index" }

   Vercel giữ nguyên đường dẫn ban đầu trong req.url khi viết lại sang một
   hàm, nên Express vẫn nhận đúng `/api/ads/abc123?x=1` và khớp tuyến bình
   thường. Đã kiểm tận tay trên bản triển khai thật, không phải suy đoán.

   Lúc đầu tôi đặt tên tệp là `api/[...path].js` với ý dùng tuyến bắt tất và
   khỏi cần rewrite. Cách đó KHÔNG chạy: trong thư mục `api/` của Vercel,
   `[...path]` chỉ khớp được MỘT đoạn đường dẫn, nên `/api/ads` vào được hàm
   còn `/api/ads/abc123` thì trả về trang 404 của Vercel — khác với cách
   Next.js hiểu cú pháp đó. Đừng quay lại cách cũ.
   ========================================================================== */
import app from '../server/src/app.js';

export default app;
