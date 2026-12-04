/* ==========================================================================
   Thu nhỏ hình ngay trên máy người dùng, trước khi gửi lên.

   Có hai lý do:

   1. Vercel chỉ cho thân một yêu cầu tối đa 4,5 MB, tính cả bốn hình gộp lại.
      Hình chụp bằng điện thoại thường 2–5 MB một tấm, nên gửi nguyên là vượt
      ngay từ tấm thứ hai.
   2. Một tin rao không cần hình 4000 pixel. Gửi nguyên thì người xem — phần
      lớn đang dùng 4G — phải tải về đúng chừng ấy.

   Nhân đây xử lý luôn hướng ảnh theo EXIF. Ảnh chụp dọc bằng điện thoại
   thường được lưu nằm ngang kèm một nhãn "hãy quay lại"; đưa qua canvas mà
   không đọc nhãn đó thì hình lên trang bị nằm ngang.
   ========================================================================== */

/** Cạnh dài nhất sau khi thu nhỏ. */
const CANH_TOI_DA = 1600;

/** Mức nén JPEG. 0,82 là chỗ mắt thường chưa thấy khác mà tệp đã nhỏ hẳn. */
const CHAT_LUONG = 0.82;

/** Dưới mức này thì để nguyên, thu nhỏ chỉ tốn công. */
const BO_QUA_DUOI = 400 * 1024;

function veRaBlob(canvas, loai, chatLuong) {
  return new Promise((xong) => {
    if (canvas.toBlob) canvas.toBlob(xong, loai, chatLuong);
    else xong(null);
  });
}

/**
 * Thu nhỏ một tệp hình. Gặp trở ngại gì thì trả lại đúng tệp ban đầu —
 * thà gửi hình to còn hơn không gửi được hình nào.
 *
 * @param {File} tep
 * @returns {Promise<File>}
 */
export async function thuNhoHinh(tep) {
  if (!tep || !tep.type.startsWith('image/')) return tep;

  let anh;
  try {
    // 'from-image' là chỗ đọc nhãn hướng EXIF.
    anh = await createImageBitmap(tep, { imageOrientation: 'from-image' });
  } catch {
    return tep;
  }

  try {
    const { width: w, height: h } = anh;
    const ty = Math.min(1, CANH_TOI_DA / Math.max(w, h));

    // Hình đã nhỏ cả về kích thước lẫn dung lượng thì không cần làm gì.
    if (ty === 1 && tep.size <= BO_QUA_DUOI) return tep;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * ty));
    canvas.height = Math.max(1, Math.round(h * ty));
    const ctx = canvas.getContext('2d');
    if (!ctx) return tep;

    // Nền trắng trước khi vẽ: hình PNG có phần trong suốt mà đổ sang JPEG
    // thì chỗ trong suốt thành đen kịt.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(anh, 0, 0, canvas.width, canvas.height);

    const blob = await veRaBlob(canvas, 'image/jpeg', CHAT_LUONG);
    if (!blob || blob.size >= tep.size) return tep;   // không nhỏ hơn thì giữ bản gốc

    const ten = tep.name.replace(/\.[^.]*$/, '') + '.jpg';
    return new File([blob], ten, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return tep;
  } finally {
    anh.close?.();
  }
}

/** Thu nhỏ cả một danh sách, chạy lần lượt để không ngốn hết bộ nhớ máy yếu. */
export async function thuNhoNhieuHinh(dsTep) {
  const ra = [];
  for (const t of dsTep) ra.push(await thuNhoHinh(t));
  return ra;
}
