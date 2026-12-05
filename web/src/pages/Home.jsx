import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useMeta, usePrefs, useToast } from '../store';
import { AdCard, CardSkeleton } from '../components/AdCard';
import { Filters } from '../components/Filters';
import { Pagination } from '../components/Pagination';
import { SafetyNotice, NotFound } from '../components/Misc';
import { apiMessage, digits, nf } from '../lib/format';
import { useI18n, usePageTitle } from '../i18n';

const PER_PAGE = 24;

const QUICK = ['phong-thue', 'nha-thue', 'viec-nail', 'oto', 'sang-nhuong', 'thue-vu', 'mien-phi'];

export function Home() {
  const { catId } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const meta = useMeta();
  const { saved, view, setView } = usePrefs();
  const { toast } = useToast();
  const { t, tCat, tCity } = useI18n();

  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 980px)').matches);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 980px)');
    const onChange = () => { setNarrow(mq.matches); if (!mq.matches) setSheet(false); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Bộ lọc nằm trong địa chỉ trang, nhờ vậy nút Lùi và việc gửi đường dẫn cho nhau đều đúng
  const filters = useMemo(() => ({
    q: params.get('q') || '',
    // Trên trang mục (/muc/nha) vẫn cho chọn mục con qua ?cat=phong-thue
    cat: params.get('cat') || catId || '',
    city: params.get('city') || '',
    // Địa chỉ gõ tay kiểu ?pmin=abc: chỉ giữ chữ số, tránh nhãn "Từ $NaN"
    pmin: digits(params.get('pmin')),
    pmax: digits(params.get('pmax')),
    nb: params.get('nb') || '',
    anh: params.get('anh') || '',
    luu: params.get('luu') || '',
    sort: params.get('sort') || 'new',
  }), [params, catId]);

  const setFilter = useCallback((patch) => {
    const sp = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === null || v === undefined) sp.delete(k);
      else sp.set(k, String(v));
    }
    sp.delete('trang');                 // đổi bộ lọc thì quay về trang 1

    // Đang ở trang mục (vào từ ☰ hoặc dải danh mục) mà đổi danh mục trong Bộ lọc:
    // mục trên đường dẫn phải đổi theo, nếu không catId sẽ đè lên lựa chọn mới.
    if (catId && 'cat' in patch) {
      const v = patch.cat || '';
      sp.delete('cat');
      let path = '/';
      if (meta.groupById.has(v)) path = `/muc/${v}`;
      else if (meta.subById.has(v)) {
        path = `/muc/${meta.subById.get(v).group.id}`;
        sp.set('cat', v);
      } else if (v) sp.set('cat', v);
      const qs = sp.toString();
      nav(`${path}${qs ? `?${qs}` : ''}`);
      return;
    }
    setParams(sp, { replace: false });
  }, [params, setParams, catId, meta, nav]);

  const reset = useCallback(() => setParams(new URLSearchParams()), [setParams]);

  const page = Math.max(1, Number(params.get('trang') || 1));

  /** Đổi trang: ghi vào địa chỉ rồi kéo màn hình về đầu danh sách. */
  const goPage = useCallback((n) => {
    const sp = new URLSearchParams(params);
    if (n <= 1) sp.delete('trang');
    else sp.set('trang', String(n));
    setParams(sp, { replace: false });
    document.getElementById('tin-rao')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [params, setParams]);

  /* ---------------- tải danh sách ---------------- */
  const [state, setState] = useState({ loading: true, items: [], total: 0, error: null });
  const [featured, setFeatured] = useState([]);

  // Bộ lọc "tin đã lưu": danh sách lưu nằm ở máy người dùng, nên gửi mã tin lên
  // cho máy chủ lọc, như vậy số đếm và phân trang mới đúng.
  const chiTinDaLuu = filters.luu === '1';
  const savedIds = [...saved].join(',');

  const query = {
    q: filters.q, cat: filters.cat, city: filters.city,
    pmin: filters.pmin, pmax: filters.pmax,
    featured: filters.nb === '1', photo: filters.anh === '1',
    sort: filters.sort,
    ids: chiTinDaLuu ? savedIds : '',
  };
  const filterKey = JSON.stringify(query);

  useEffect(() => {
    let alive = true;
    const q = JSON.parse(filterKey);

    // Chưa lưu tin nào thì khỏi gọi máy chủ, vì gửi ids rỗng sẽ ra toàn bộ tin
    if (chiTinDaLuu && !q.ids) {
      setState({ loading: false, items: [], total: 0, error: null });
      return undefined;
    }

    setState((st) => ({ ...st, loading: true, error: null }));
    api.listAds({ ...q, page, perPage: PER_PAGE })
      .then((d) => { if (alive) setState({ loading: false, items: d.items, total: d.total, error: null }); })
      .catch((e) => { if (alive) setState({ loading: false, items: [], total: 0, error: apiMessage(e, t) }); });
    return () => { alive = false; };
  }, [filterKey, page, chiTinDaLuu, t]);

  // Địa chỉ trỏ tới trang không còn tồn tại thì kéo về trang cuối
  useEffect(() => {
    if (state.loading || state.error) return;
    const soTrang = Math.max(1, Math.ceil(state.total / PER_PAGE));
    if (page > soTrang) goPage(soTrang);
  }, [state.loading, state.error, state.total, page, goPage]);

  useEffect(() => {
    let alive = true;
    api.featuredAds()
      .then((d) => { if (alive) setFeatured(d.items); })
      .catch(() => { /* dải tin nổi bật không quan trọng, lỗi thì bỏ qua */ });
    return () => { alive = false; };
  }, []);

  const items = state.items;
  const total = state.total;
  const shown = items.length;

  useEffect(() => {
    if (chiTinDaLuu && !state.loading && saved.size === 0) {
      toast(t('list.noSaved'), 'bad');
    }
  }, [chiTinDaLuu, state.loading, saved.size, toast, t]);

  /* ---------------- tiêu đề danh sách ---------------- */
  const group = meta.groupById.get(filters.cat);
  // Nhóm của trang mục (/muc/nha), giữ nguyên tiêu đề khi chọn mục con
  const pageGroup = catId ? meta.groupById.get(catId) : null;
  const sub = meta.subById.get(filters.cat);
  let listTitle = t('list.newest');
  if (sub) listTitle = tCat(sub.sub);
  else if (group) listTitle = tCat(group);
  else if (filters.q) listTitle = t('list.resultsFor', { q: filters.q });
  else if (filters.luu === '1') listTitle = t('list.savedTitle');

  const activeTags = [];
  if (filters.q) activeTags.push({ key: 'q', text: t('filter.tag.q', { q: filters.q }) });
  if (filters.cat && filters.cat !== catId) activeTags.push({ key: 'cat', text: sub ? tCat(sub.sub) : group ? tCat(group) : filters.cat });
  if (filters.city) activeTags.push({ key: 'city', text: tCity(filters.city) });
  if (filters.pmin) activeTags.push({ key: 'pmin', text: t('filter.tag.from', { n: nf(filters.pmin) }) });
  if (filters.pmax) activeTags.push({ key: 'pmax', text: t('filter.tag.to', { n: nf(filters.pmax) }) });
  if (filters.nb) activeTags.push({ key: 'nb', text: t('filter.onlyFeatured') });
  if (filters.anh) activeTags.push({ key: 'anh', text: t('filter.onlyPhoto') });
  if (filters.luu) activeTags.push({ key: 'luu', text: t('filter.onlySaved') });

  const isCatPage = !!catId;
  // Khớp với tiêu đề máy chủ dựng sẵn trong server/src/seo.js
  usePageTitle(pageGroup ? `${tCat(pageGroup)} — ${t('app.tagline')} | ${t('app.name')}` : '');

  // /muc/<mã lạ>: máy chủ đã trả 404, giao diện cũng báo không có trang này
  // thay vì hiện "0 tin, xoá bộ lọc" như thể người dùng lọc sai.
  if (catId && !meta.loading && !meta.error && !pageGroup && !meta.subById.get(catId)) return <NotFound />;

  return (
    <>
      {!isCatPage && <Hero filters={filters} setFilter={setFilter} />}

      {!isCatPage && <CategorySection />}

      {!isCatPage && featured.length > 0 && (
        <section className="band">
          <div className="wrap">
            <div className="sec-head">
              <div>
                <h2>{t('featured.heading')}</h2>
                <div className="sub">{t('featured.sub')}</div>
              </div>
            </div>
            <div className="rail">
              {featured.map((ad) => <AdCard key={ad.id} ad={ad} />)}
            </div>
          </div>
        </section>
      )}

      <section className={isCatPage ? 'band' : 'band band-alt'} id="tin-rao">
        <div className="wrap">
          {isCatPage && pageGroup && (
            <div className="page-head">
              <h1>{tCat(pageGroup)}<span className="en">{pageGroup.en}</span></h1>
              <p className="sub">
                {t('cat.countIn', { n: nf(meta.counts.byGroup[pageGroup.id] || 0), k: pageGroup.subs.length })}
              </p>
            </div>
          )}

          <div className="layout">
            <Filters
              filters={filters}
              setFilter={setFilter}
              reset={reset}
              narrow={narrow}
              open={sheet}
              onClose={() => setSheet(false)}
            />

            <div>
              {!isCatPage && (
                <div className="sec-head">
                  <div>
                    <h2>{listTitle}</h2>
                    <div className="sub">
                      {sub ? tCat(sub.group) : group ? tCat(group) : t('list.allCats')} · {filters.city ? tCity(filters.city) : t('list.everywhere')}
                    </div>
                  </div>
                </div>
              )}

              {activeTags.length > 0 && (
                <div className="activefilters">
                  {activeTags.map((tag) => (
                    <span className="tagf" key={tag.key}>
                      {tag.text}
                      <button type="button" onClick={() => setFilter({ [tag.key]: tag.key === 'cat' && catId ? catId : '' })} aria-label={t('filter.remove', { what: tag.text })}>
                        <Icon name="x" />
                      </button>
                    </span>
                  ))}
                  <button className="chip" onClick={reset}>{t('list.clearAll')}</button>
                </div>
              )}

              <div className="toolbar">
                <div className="count">
                  {state.loading ? t('list.loading') : t('list.count', { n: nf(total) })}
                </div>
                <span className="spacer" />
                <select
                  className="sortsel"
                  value={filters.sort}
                  onChange={(e) => setFilter({ sort: e.target.value === 'new' ? '' : e.target.value })}
                  aria-label={t('list.sort')}
                >
                  <option value="new">{t('list.sort.new')}</option>
                  <option value="old">{t('list.sort.old')}</option>
                  <option value="asc">{t('list.sort.asc')}</option>
                  <option value="desc">{t('list.sort.desc')}</option>
                </select>
                <div className="seg" role="group" aria-label={t('list.viewMode')}>
                  <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')} aria-label={t('list.grid')} title={t('list.grid')}>
                    <Icon name="grid" />
                  </button>
                  <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} aria-label={t('list.listView')} title={t('list.listView')}>
                    <Icon name="list" />
                  </button>
                </div>
              </div>

              {state.error ? (
                <div className="empty">
                  <Icon name="alert" />
                  <h3>{t('list.error.title')}</h3>
                  <p>{state.error}</p>
                </div>
              ) : state.loading && shown === 0 ? (
                <div className={`cards${view === 'list' ? ' list-view' : ''}`}>
                  {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
                </div>
              ) : shown === 0 ? (
                <div className="empty">
                  <Icon name="search" />
                  <h3>{t('list.empty.title')}</h3>
                  <p>{t('list.empty.sub')}</p>
                  <div className="center-row">
                    <button className="btn" onClick={reset}>{t('filter.clear')}</button>
                  </div>
                </div>
              ) : (
                <>
                  <div className={`cards${view === 'list' ? ' list-view' : ''}`}>
                    {items.map((ad) => <AdCard key={ad.id} ad={ad} />)}
                  </div>
                  <Pagination page={page} total={total} perPage={PER_PAGE} onGo={goPage} />
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {!isCatPage && (
        <section className="band">
          <div className="wrap">
            <SafetyNotice />
          </div>
        </section>
      )}

      {narrow && !sheet && (
        <button className="btn btn-primary btn-lg filter-fab" onClick={() => setSheet(true)}>
          <Icon name="filter" /> {t('filter.open')}
          {activeTags.length > 0 && <span className="pill-count">{activeTags.length}</span>}
        </button>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */

function Hero({ filters, setFilter }) {
  const { cities } = useMeta();
  const { t, tCity } = useI18n();
  const [q, setQ] = useState(filters.q);
  const [city, setCity] = useState(filters.city);

  useEffect(() => { setQ(filters.q); setCity(filters.city); }, [filters.q, filters.city]);

  return (
    <div className="hero">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <span className="eyebrow"><Icon name="check" /> {t('hero.badge')}</span>
            <h1>{t('hero.title1')}<em>{t('hero.title2')}</em>.</h1>
            <p className="lede">{t('hero.lede')}</p>

            <form
              className="hero-search"
              onSubmit={(e) => {
                e.preventDefault();
                setFilter({ q: q.trim(), city });
                document.getElementById('tin-rao')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div className="field">
                <Icon name="search" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('hero.q')} aria-label={t('hero.qLabel')} />
              </div>
              <div className="field">
                <Icon name="pin" />
                <select value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('hero.area')}>
                  <option value="">{t('list.everywhere')}</option>
                  {cities.map((c) => <option key={c} value={c}>{tCity(c)}</option>)}
                </select>
              </div>
              <button className="btn btn-primary btn-lg" type="submit">
                <Icon name="search" /> {t('hero.submit')}
              </button>
            </form>

            <div className="chips">
              <span className="lbl">{t('hero.quick')}</span>
              {QUICK.map((c) => (
                <Link key={c} className="chip" to={`/?cat=${c}#tin-rao`}>{t(`quick.${c}`)}</Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Một hàng ô ngắn, mỗi ô là một nhóm mục. Không liệt kê mục con ở đây nữa:
 * cột bộ lọc ngay bên dưới đã có đủ 37 mục con kèm số đếm, bày hai lần chỉ
 * tốn màn hình. Bấm vào ô là sang trang của nhóm đó.
 */
function CategorySection() {
  const { categories, counts, loading } = useMeta();
  const { t, tCat } = useI18n();

  return (
    <section className="band band-alt" id="danh-muc">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2>{t('cat.heading')}<span className="en">{t('cat.headingAlt')}</span></h2>
            <div className="sub">{t('cat.sub')}</div>
          </div>
          <a className="sec-link" href="#tin-rao">{t('cat.seeAll')} <Icon name="arrow" /></a>
        </div>

        <div className="cat-row">
          {loading && categories.length === 0
            ? Array.from({ length: 6 }).map((_, i) => <div className="skel" key={i} style={{ height: 96 }} />)
            : categories.map((g) => (
                <Link
                  className="cat-tile"
                  key={g.id}
                  to={`/muc/${g.id}`}
                  style={{ '--g1': g.g1, '--g2': g.g2, '--g3': g.g3 }}
                >
                  <span className="cat-ico"><Icon name={g.icon} /></span>
                  <span className="cat-text">
                    <span className="cat-name">{tCat(g)}</span>
                    <span className="cat-n">{t('cat.count', { n: nf(counts.byGroup[g.id] || 0) })}</span>
                  </span>
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}

