// Định dạng tiền, thời gian, số điện thoại. Các hàm cần chữ nghĩa đều nhận
// hàm dịch `t` từ i18n, nên hiện đúng theo thứ tiếng người dùng đang chọn.

export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

/**
 * price: null = thoả thuận, 0 = miễn phí, số = đô la.
 * @param {(k:string, v?:object)=>string} t hàm dịch
 */
export function fmtPrice(price, unit, t) {
  const tr = t || ((k) => k);
  if (price === 0) return { txt: tr('price.free'), cls: 'isfree', unit: '' };
  if (price === null || price === undefined) return { txt: tr('price.ask'), cls: 'neg', unit: '' };
  return {
    txt: `$${Number(price).toLocaleString('en-US')}`,
    cls: '',
    unit: unit ? tr(`unit.short.${unit}`) : '',
  };
}

export function timeAgo(ts, t, locale = 'en-US') {
  const tr = t || ((k, v) => (v ? `${v.n}` : k));
  const d = Date.now() - Number(ts);
  if (d < 2 * MIN) return tr('time.now');
  if (d < HOUR) return tr('time.min', { n: Math.floor(d / MIN) });
  if (d < DAY) return tr('time.hour', { n: Math.floor(d / HOUR) });
  const days = Math.floor(d / DAY);
  if (days === 1) return tr('time.yesterday');
  if (days < 30) return tr('time.day', { n: days });
  return new Date(Number(ts)).toLocaleDateString(locale);
}

export function daysLeft(expiresAt) {
  const d = Number(expiresAt) - Date.now();
  if (d <= 0) return 0;
  return Math.ceil(d / DAY);
}

export const digits = (s) => String(s == null ? '' : s).replace(/[^\d]/g, '');

export function fmtPhone(input) {
  let d = digits(input);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10) return String(input == null ? '' : input);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function maskPhone(input) {
  let d = digits(input);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10) return String(input == null ? '' : input);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-••••`;
}

/** Định dạng số điện thoại ngay khi người dùng đang nhập. */
export function phoneAsYouType(input) {
  let d = digits(input);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export const okPhone = (s) => digits(s).replace(/^1(?=\d{10}$)/, '').length === 10;

/** Thêm dấu phẩy ngàn khi nhập giá. */
export function moneyAsYouType(input) {
  const d = digits(input).slice(0, 9);
  return d ? Number(d).toLocaleString('en-US') : '';
}

export const nf = (n) => Number(n || 0).toLocaleString('en-US');

/** Chữ cái đầu của tên, dùng cho vòng tròn ảnh đại diện. */
export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  const last = parts[parts.length - 1] || '?';
  return (last[0] || '?').toUpperCase();
}

/** Màu của mục rao vặt, đổ vào CSS custom property cho thẻ tin. */
export function groupVars(group) {
  if (!group) return { '--g1': '#eceff4', '--g2': '#8a92a3', '--g3': '#e2e6ed' };
  return { '--g1': group.g1, '--g2': group.g2, '--g3': group.g3 };
}

export const REPORT_REASONS = ['lua-dao', 'sai-muc', 'trung-lap', 'ban-roi', 'khac'];

/** Chuyển lỗi từ máy chủ thành câu đúng thứ tiếng; không biết mã thì giữ nguyên câu của máy chủ. */
export function apiMessage(err, t) {
  if (err?.code) {
    const key = `srv.${err.code}`;
    const msg = t(key, err.vars || undefined);
    if (msg !== key) return msg;
  }
  return err?.message || t('srv.network');
}

/** Lỗi từng ô của biểu mẫu: máy chủ trả mã, giao diện dịch. */
export function fieldMessage(codeOrText, t) {
  if (!codeOrText) return '';
  const key = `fld.${codeOrText}`;
  const msg = t(key);
  return msg === key ? codeOrText : msg;
}
