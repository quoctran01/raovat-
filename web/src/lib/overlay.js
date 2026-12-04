import { useEffect, useRef } from 'react';

/*
 * Dùng chung cho các lớp phủ toàn màn hình (ngăn kéo ☰, tấm bộ lọc trên điện thoại...).
 *
 * - Khoá cuộn bằng bộ đếm: mỗi lớp tự lưu rồi trả lại body.style.overflow thì khi đóng
 *   lệch thứ tự, trang bị kẹt ở overflow: hidden và không cuộn được nữa.
 * - Chỉ một lớp mở một lúc: lớp mới mở sẽ đóng các lớp đang mở.
 * - Escape chỉ đóng lớp trên cùng.
 */

let lockCount = 0;
let savedOverflow = '';
const stack = []; // các lớp đang mở, lớp sau cùng ở trên cùng

function lockScroll() {
  if (lockCount++ === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
}

function unlockScroll() {
  if (lockCount > 0 && --lockCount === 0) {
    document.body.style.overflow = savedOverflow;
  }
}

function onKey(e) {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
}

export function useOverlay(active, onClose) {
  // Giữ onClose trong ref để effect không chạy lại mỗi lần cha render
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const entry = { close: () => closeRef.current() };

    // Đóng các lớp đang mở trước khi mở lớp này
    for (const other of [...stack]) other.close();

    stack.push(entry);
    if (stack.length === 1) window.addEventListener('keydown', onKey);
    lockScroll();

    return () => {
      const i = stack.indexOf(entry);
      if (i !== -1) stack.splice(i, 1);
      if (stack.length === 0) window.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [active]);
}
