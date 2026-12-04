/**
 * Bọc một handler bất đồng bộ.
 *
 * Express 4 không biết gì về promise: handler khai báo `async` mà ném lỗi thì
 * promise bị reject trong im lặng — Express không hề gọi tới lớp bắt lỗi, nên
 * yêu cầu đó treo cho tới khi phía gọi tự hết giờ. Người dùng thấy trang quay
 * mãi không xong, mà nhật ký máy chủ thì không có dòng lỗi nào.
 *
 * Trước đây mọi truy vấn chạy trong bộ nhớ nên gần như không ném. Giờ cơ sở
 * dữ liệu nằm sau một đường mạng, nên lỗi tạm thời là chuyện bình thường và
 * phải có chỗ hứng.
 */
export const ash = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
