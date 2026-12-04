// Chuẩn hoá chữ Việt để tìm kiếm không cần dấu: "phong tro" vẫn ra "phòng trọ".
export function normalize(input) {
  return String(input == null ? '' : input)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s$.,/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Gộp các trường cần tìm kiếm thành một chuỗi không dấu để lưu vào cột search_text.
 * Có khoảng trắng ở hai đầu để câu LIKE '% tu%' chỉ khớp từ đầu mỗi tiếng,
 * nhờ vậy "tro" không khớp bừa vào giữa chữ khác.
 */
export function buildSearchText(ad, catName = '') {
  return ' ' + normalize([ad.title, ad.descr, ad.city, ad.area, ad.seller, catName].join(' ')) + ' ';
}

/** Đường dẫn thân thiện cho tiêu đề tin, dùng trong URL. */
export function slugify(input) {
  return normalize(input).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
}

/** Chỉ giữ chữ số. */
export const digits = (s) => String(s == null ? '' : s).replace(/[^\d]/g, '');

/** Số điện thoại Mỹ: 10 chữ số, hoặc 11 chữ số bắt đầu bằng 1. */
export function normalizePhone(input) {
  let d = digits(input);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10) return null;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Thu gọn khoảng trắng và bỏ ký tự điều khiển. */
export function clean(input, maxLen) {
  let s = String(input == null ? '' : input)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen).trim();
  return s;
}
