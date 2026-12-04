import { Icon } from '../icons';
import { useOverlay } from '../lib/overlay';
import { useMeta } from '../store';
import { moneyAsYouType, digits } from '../lib/format';
import { useI18n } from '../i18n';

/**
 * Cột bộ lọc. Trên máy tính là cột dính bên trái; trên điện thoại là
 * tấm trượt lên từ đáy, do trang cha mở và đóng.
 */
export function Filters({ filters, setFilter, reset, open, onClose, narrow }) {
  const { categories, cities, counts } = useMeta();
  const { t, tCat, tCity } = useI18n();

  useOverlay(narrow && open, onClose);

  if (narrow && !open) return null;

  const cat = filters.cat || '';

  return (
    <>
      {narrow && open && <div className="scrim" onClick={onClose} />}
      <aside className="filters" aria-label={t('filter.title')}>
        <div className="filters-head">
          <h3><Icon name="filter" /> {t('filter.title')}</h3>
          {narrow ? (
            <button className="icon-btn" onClick={onClose} aria-label={t('filter.close')}><Icon name="x" /></button>
          ) : (
            <button className="btn btn-sm btn-ghost" onClick={reset}>{t('list.clearAll')}</button>
          )}
        </div>

        <div className="filters-body">
          <fieldset className="fgroup">
            <legend>{t('filter.cats')}</legend>
            <div className="radio-list">
              <label className="radio-row">
                <input type="radio" name="cat" value="" checked={cat === ''} onChange={() => setFilter({ cat: '' })} />
                <span>{t('list.allCats')}</span>
                <span className="n">{counts.total}</span>
              </label>

              {categories.map((g) => (
                <div key={g.id}>
                  <label className="radio-row grp">
                    <input type="radio" name="cat" value={g.id} checked={cat === g.id} onChange={() => setFilter({ cat: g.id })} />
                    <span>{tCat(g)}</span>
                    <span className="n">{counts.byGroup[g.id] || 0}</span>
                  </label>
                  {g.subs.map((s) => (
                    <label className="radio-row sub" key={s.id}>
                      <input type="radio" name="cat" value={s.id} checked={cat === s.id} onChange={() => setFilter({ cat: s.id })} />
                      <span>{tCat(s)}</span>
                      <span className="n">{counts.bySub[s.id] || 0}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="fgroup">
            <legend>{t('filter.area')}</legend>
            <select
              className="ctl"
              value={filters.city || ''}
              onChange={(e) => setFilter({ city: e.target.value })}
              aria-label={t('filter.city')}
            >
              <option value="">{t('list.everywhere')}</option>
              {cities.map((c) => <option key={c} value={c}>{tCity(c)}</option>)}
            </select>
          </fieldset>

          <fieldset className="fgroup">
            <legend>{t('filter.price')}</legend>
            <div className="row2">
              <input
                className="ctl" inputMode="numeric" placeholder={t('filter.from')} aria-label={t('filter.priceFromLabel')}
                value={filters.pmin ? moneyAsYouType(filters.pmin) : ''}
                onChange={(e) => setFilter({ pmin: digits(e.target.value) })}
              />
              <input
                className="ctl" inputMode="numeric" placeholder={t('filter.to')} aria-label={t('filter.priceToLabel')}
                value={filters.pmax ? moneyAsYouType(filters.pmax) : ''}
                onChange={(e) => setFilter({ pmax: digits(e.target.value) })}
              />
            </div>
            <p className="hint" style={{ marginTop: 7, fontSize: 12.5, color: 'var(--fg-faint)' }}>
              {t('filter.priceNote')}
            </p>
          </fieldset>

          <fieldset className="fgroup">
            <legend>{t('filter.kind')}</legend>
            <label className="switch-row">
              <input type="checkbox" checked={!!filters.nb} onChange={(e) => setFilter({ nb: e.target.checked ? '1' : '' })} />
              {t('filter.onlyFeatured')}
            </label>
            <label className="switch-row">
              <input type="checkbox" checked={!!filters.anh} onChange={(e) => setFilter({ anh: e.target.checked ? '1' : '' })} />
              {t('filter.onlyPhoto')}
            </label>
            <label className="switch-row">
              <input type="checkbox" checked={!!filters.luu} onChange={(e) => setFilter({ luu: e.target.checked ? '1' : '' })} />
              {t('filter.onlySaved')}
            </label>
          </fieldset>
        </div>

        <div className="filters-foot">
          <button className="btn btn-block" onClick={reset}>{t('filter.clear')}</button>
          {narrow && <button className="btn btn-primary btn-block" onClick={onClose}>{t('filter.apply')}</button>}
        </div>
      </aside>
    </>
  );
}
