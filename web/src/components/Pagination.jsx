import { Icon } from '../icons';
import { useI18n } from '../i18n';
import { nf } from '../lib/format';

/**
 * Danh sách nút trang: luôn có trang đầu và trang cuối, quanh trang hiện tại
 * thì hiện thêm vài trang, chỗ nào đứt quãng thì chèn dấu ba chấm.
 *   trangList(6, 35) -> [1, '…', 5, 6, 7, '…', 35]
 */
export function trangList(cur, total, span = 1) {
  const co = new Set([1, total]);
  for (let i = cur - span; i <= cur + span; i++) {
    if (i >= 1 && i <= total) co.add(i);
  }
  // Ở đầu hoặc cuối danh sách thì nới thêm cho đỡ trống
  if (cur <= 2 + span) for (let i = 1; i <= Math.min(2 + span * 2, total); i++) co.add(i);
  if (cur >= total - 1 - span) for (let i = Math.max(1, total - 1 - span * 2); i <= total; i++) co.add(i);

  const ds = [...co].sort((a, b) => a - b);
  const ra = [];
  let truoc = 0;
  for (const p of ds) {
    if (truoc && p - truoc === 2) ra.push(truoc + 1);   // thiếu đúng 1 trang thì hiện luôn, đừng thay bằng "…"
    else if (truoc && p - truoc > 2) ra.push('…');
    ra.push(p);
    truoc = p;
  }
  return ra;
}

/**
 * @param {number} page    trang đang xem, đếm từ 1
 * @param {number} total   tổng số tin
 * @param {number} perPage số tin mỗi trang
 * @param {(n:number)=>void} onGo
 */
export function Pagination({ page, total, perPage, onGo }) {
  const { t } = useI18n();
  const soTrang = Math.max(1, Math.ceil(total / perPage));
  if (soTrang <= 1) return null;

  const tu = (page - 1) * perPage + 1;
  const den = Math.min(page * perPage, total);
  const ds = trangList(page, soTrang);

  return (
    <nav className="pager" aria-label={t('page.label')}>
      <div className="pager-nums">
        <button
          className="edge"
          onClick={() => onGo(page - 1)}
          disabled={page <= 1}
          aria-label={t('page.prev')}
          title={t('page.prev')}
        >
          <Icon name="back" />
        </button>

        {ds.map((p, i) =>
          p === '…' ? (
            <span className="gap far" key={`gap${i}`} aria-hidden="true">…</span>
          ) : (
            <button
              key={p}
              className={p === page ? 'on' : (Math.abs(p - page) > 1 && p !== 1 && p !== soTrang ? 'far' : '')}
              onClick={() => p !== page && onGo(p)}
              aria-current={p === page ? 'page' : undefined}
              aria-label={p === page ? t('page.current', { n: p }) : t('page.goto', { n: p })}
            >
              {p}
            </button>
          ),
        )}

        <button
          className="edge"
          onClick={() => onGo(page + 1)}
          disabled={page >= soTrang}
          aria-label={t('page.next')}
          title={t('page.next')}
        >
          <Icon name="arrow" />
        </button>
      </div>

      <div className="pager-range">
        {t('page.range', { a: nf(tu), b: nf(den), n: nf(total) })} · {t('page.of', { n: page, m: soTrang })}
      </div>
    </nav>
  );
}
