import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useMeta, useToast } from '../store';
import { Price } from '../components/AdCard';
import { Crumbs, Modal } from '../components/Misc';
import { apiMessage, daysLeft, fmtPhone, nf, timeAgo, REPORT_REASONS } from '../lib/format';
import { useI18n, localeOf } from '../i18n';

const TABS = ['reported', 'live', 'hidden', 'expired', 'all'];

export function Admin() {
  const { t } = useI18n();
  const [auth, setAuth] = useState('checking');   // checking | out | in | off
  // 'account': vào bằng tài khoản có quyền quản trị; 'password': bằng mật khẩu quản trị
  const [via, setVia] = useState('password');

  useEffect(() => {
    api.adminMe()
      .then((r) => { setVia(r?.via || 'password'); setAuth('in'); })
      .catch((e) => setAuth(e.status === 503 ? 'off' : 'out'));
  }, []);

  if (auth === 'checking') {
    return <div className="wrap page"><div className="skel" style={{ height: 180 }} /></div>;
  }

  if (auth === 'off') {
    return (
      <div className="wrap page narrow">
        <div className="page-head"><h1>{t('admin.offTitle')}</h1></div>
        <div className="notice">
          <Icon name="alert" />
          <div>
            <h4>{t('admin.offHead')}</h4>
            <ul>
              <li>{t('admin.off1')}</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (auth === 'out') return <Login onDone={() => setAuth('in')} />;

  return <Dashboard via={via} onLogout={() => setAuth('out')} />;
}

/* ------------------------------------------------------------------ */

function Login({ onDone }) {
  const { toast } = useToast();
  const { t } = useI18n();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.adminLogin(pw);
      onDone();
    } catch (ex) {
      setErr(apiMessage(ex, t));
      toast(apiMessage(ex, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <h1>{t('admin.login')}</h1>
      </div>

      <form className="form-card" onSubmit={submit} style={{ maxWidth: 420 }}>
        <div className={err ? 'f-row invalid' : 'f-row'}>
          <label htmlFor="pw">{t('admin.password')}</label>
          <input
            id="pw" className="ctl" type="password" autoFocus
            value={pw} onChange={(e) => setPw(e.target.value)}
            autoComplete="current-password"
          />
          <span className="err">{err}</span>
        </div>
        <div className="form-actions" style={{ marginTop: 14 }}>
          <Link className="btn" to="/">{t('detail.backHome')}</Link>
          <button className="btn btn-primary" disabled={busy || !pw}>
            <Icon name="lock" /> {busy ? t('admin.checking') : t('admin.signIn')}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Dashboard({ via, onLogout }) {
  const { subById } = useMeta();
  const { toast } = useToast();
  const { t, tCat, tCity, lang } = useI18n();

  const [tab, setTab] = useState('reported');
  const [q, setQ] = useState('');
  const [stats, setStats] = useState(null);
  const [list, setList] = useState({ loading: true, items: [], total: 0 });
  const [reports, setReports] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const loadStats = useCallback(() => {
    api.adminStats().then(setStats).catch((e) => toast(apiMessage(e, t), 'bad'));
  }, [toast, t]);

  const loadList = useCallback(() => {
    setList((s) => ({ ...s, loading: true }));
    api.adminAds({ status: tab, q, perPage: 48 })
      .then((d) => setList({ loading: false, items: d.items, total: d.total }))
      .catch((e) => { setList({ loading: false, items: [], total: 0 }); toast(apiMessage(e, t), 'bad'); });
  }, [tab, q, toast, t]);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => {
    const t = setTimeout(loadList, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadList, q]);

  async function patch(ad, body, msg) {
    try {
      await api.adminUpdateAd(ad.id, body);
      toast(msg);
      loadList();
      loadStats();
    } catch (e) {
      toast(apiMessage(e, t), 'bad');
    }
  }

  async function remove(ad) {
    try {
      await api.adminDeleteAd(ad.id);
      setConfirmDel(null);
      toast(t('admin.deleted'));
      loadList();
      loadStats();
    } catch (e) {
      toast(apiMessage(e, t), 'bad');
    }
  }

  async function logout() {
    try { await api.adminLogout(); } catch { /* vẫn thoát ở phía trang */ }
    onLogout();
  }

  return (
    <div className="wrap page">
      <Crumbs items={[{ label: t('admin.crumb') }]} />

      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <h1>{t('admin.title')}</h1>
          <p className="sub">{t('admin.sub')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => { loadStats(); loadList(); }}>
            <Icon name="refresh" /> {t('admin.reload')}
          </button>
          <button className="btn" onClick={() => api.adminReports().then(setReports).catch((e) => toast(apiMessage(e, t), 'bad'))}>
            <Icon name="flag" /> {t('admin.reportList')}
          </button>
          {/* Vào bằng tài khoản thì thoát tài khoản ở menu trên cùng; nút này chỉ
              xoá cookie của mật khẩu quản trị nên không có tác dụng ở đây. */}
          {via !== 'account' && (
            <button className="btn btn-danger" onClick={logout}><Icon name="logout" /> {t('admin.logout')}</button>
          )}
        </div>
      </div>

      {stats && (
        <div className="admin-stats">
          {[
            ['live', stats.live],
            ['reported', stats.reported],
            ['openReports', stats.openReports],
            ['hidden', stats.hidden],
            ['expired', stats.expired],
            ['featured', stats.featured],
            ['today', stats.today],
            ['views', stats.views],
          ].map(([k, v]) => (
            <div className="stat" key={k}>
              <div className="n">{nf(v)}</div>
              <div className="k">{t(`admin.stat.${k}`)}</div>
            </div>
          ))}
        </div>
      )}

      <div className="tabs">
        {TABS.map((id) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {t(`admin.tab.${id}`)}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="searchbar" style={{ maxWidth: 420 }}>
          <Icon name="search" />
          <input
            value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('admin.search')}
            aria-label={t('admin.search')}
          />
          {q && <button type="button" onClick={() => setQ('')} aria-label={t('head.clearQuery')}><Icon name="x" /></button>}
        </div>
        <span className="spacer" />
        <div className="count">{list.loading ? t('list.loading') : t('list.count', { n: nf(list.total) })}</div>
      </div>

      {list.loading ? (
        <div className="skel" style={{ height: 200 }} />
      ) : list.items.length === 0 ? (
        <div className="empty">
          <Icon name="check" />
          <h3>{t('admin.empty.title')}</h3>
          <p>{tab === 'reported' ? t('admin.empty.reported') : t('admin.empty.other')}</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="admin">
            <thead>
              <tr>
                <th>{t('mine.col.ad')}</th>
                <th>{t('admin.col.poster')}</th>
                <th>{t('mine.col.price')}</th>
                <th>{t('mine.col.state')}</th>
                <th className="num">{t('admin.col.views')}</th>
                <th>{t('mine.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((ad) => (
                <tr key={ad.id}>
                  <td className="t-title">
                    <Link to={`/tin/${ad.id}`} target="_blank" rel="noreferrer">{ad.title}</Link>
                    <div className="t-sub">
                      {tCat(subById.get(ad.cat)?.sub)} · {[ad.area, tCity(ad.city)].filter(Boolean).join(', ')} · {timeAgo(ad.createdAt, t, localeOf(lang))}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{ad.seller}</div>
                    <div className="t-sub">{fmtPhone(ad.phone)}</div>
                    {ad.posterEmail ? <div className="t-sub">{ad.posterEmail}</div> : null}
                    {ad.posterVerified === false && (
                      <div style={{ marginTop: 4 }}>
                        <span className="state expired">{t('admin.posterUnverified')}</span>
                      </div>
                    )}
                  </td>
                  <td><Price price={ad.price} unit={ad.unit} /></td>
                  <td>
                    {ad.status === 'hidden' ? <span className="state hidden">{t('mine.state.hidden')}</span>
                      : ad.expired ? <span className="state expired">{t('mine.state.expired')}</span>
                      : <span className="state live">{t('mine.state.live', { n: daysLeft(ad.expiresAt) })}</span>}
                    {ad.reports > 0 && (
                      <div style={{ marginTop: 5 }}>
                        <span className="state rep">{t('admin.nReports', { n: ad.reports })}</span>
                      </div>
                    )}
                    {ad.featured && (
                      <div style={{ marginTop: 5 }}><span className="state rep">{t('mine.featured')}</span></div>
                    )}
                  </td>
                  <td className="num">{nf(ad.views)}</td>
                  <td>
                    <div className="row-actions">
                      {ad.status === 'live' ? (
                        <button className="btn btn-sm" onClick={() => patch(ad, { status: 'hidden' }, t('admin.hidden'))}>
                          <Icon name="eye-off" /> {t('admin.hide')}
                        </button>
                      ) : (
                        <button className="btn btn-sm" onClick={() => patch(ad, { status: 'live' }, t('admin.shown'))}>
                          <Icon name="eye" /> {t('admin.show')}
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => patch(ad, { featured: !ad.featured }, ad.featured ? t('admin.unfeatured') : t('admin.featured'))}>
                        <Icon name="star" /> {ad.featured ? t('admin.unfeature') : t('admin.feature')}
                      </button>
                      <button className="btn btn-sm" onClick={() => patch(ad, { renew: true }, t('admin.renewed'))}>
                        <Icon name="refresh" /> {t('mine.renew')}
                      </button>
                      {ad.reports > 0 && (
                        <button className="btn btn-sm" onClick={() => patch(ad, { clearReports: true }, t('admin.cleared'))}>
                          <Icon name="check" /> {t('admin.markSeen')}
                        </button>
                      )}
                      <button className="btn btn-sm btn-danger" onClick={() => setConfirmDel(ad)}>
                        <Icon name="trash" /> {t('mine.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reports && (
        <Modal title={t('admin.reportsTitle')} onClose={() => setReports(null)} wide>
          {reports.items.length === 0 ? (
            <p style={{ color: 'var(--fg-muted)' }}>{t('admin.noReports')}</p>
          ) : (
            <div className="table-wrap">
              <table className="admin" style={{ minWidth: 620 }}>
                <thead>
                  <tr><th>{t('mine.col.ad')}</th><th>{t('admin.col.reason')}</th><th>{t('admin.col.note')}</th><th>{t('admin.col.when')}</th></tr>
                </thead>
                <tbody>
                  {reports.items.map((r) => (
                    <tr key={r.id}>
                      <td className="t-title">
                        {r.title ? <Link to={`/tin/${r.adId}`} target="_blank" rel="noreferrer">{r.title}</Link> : <i>{t('admin.adDeleted')}</i>}
                        <div className="t-sub">{r.handled ? t('admin.handled') : t('admin.unhandled')}</div>
                      </td>
                      <td>{REPORT_REASONS.includes(r.reason) ? t(`reason.${r.reason}`) : r.reason}</td>
                      <td style={{ color: 'var(--fg-muted)', maxWidth: 260 }}>{r.note || '—'}</td>
                      <td className="t-sub">{timeAgo(r.createdAt, t, localeOf(lang))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {confirmDel && (
        <Modal
          title={t('mine.confirmDel')}
          onClose={() => setConfirmDel(null)}
          foot={
            <>
              <button className="btn" onClick={() => setConfirmDel(null)}>{t('mine.keep')}</button>
              <button className="btn btn-primary" onClick={() => remove(confirmDel)}>
                <Icon name="trash" /> {t('mine.deleteForever')}
              </button>
            </>
          }
        >
          <p style={{ fontSize: 15 }}>
            <b>{confirmDel.title}</b> ({confirmDel.seller}) {t('admin.confirmDelBody')}
          </p>
        </Modal>
      )}
    </div>
  );
}
