import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useMeta, useToast } from '../store';
import { useAuth } from '../auth';
import { useI18n, localeOf } from '../i18n';
import { Price } from '../components/AdCard';
import { Crumbs, Modal } from '../components/Misc';
import { AdForm, adToForm, localErrors, MustSignIn } from './PostAd';
import { apiMessage, daysLeft, nf, timeAgo } from '../lib/format';

export function MyAds() {
  const { adDays, subById } = useMeta();
  const { t, tCat, tCity, lang } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [state, setState] = useState({ loading: true, items: [], error: null });
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { items } = await api.myAds();
      setState({ loading: false, items, error: null });
    } catch (e) {
      setState({ loading: false, items: [], error: apiMessage(e, t) });
    }
  }, [t]);

  useEffect(() => { if (user) load(); }, [user, load]);

  if (authLoading) return <div className="wrap page"><div className="skel" style={{ height: 220 }} /></div>;
  if (!user) return <MustSignIn to="/tin-cua-toi" />;

  async function renew(ad) {
    try {
      await api.renewAd(ad.id);
      toast(t('mine.renewed', { n: adDays }));
      load();
    } catch (e) { toast(apiMessage(e, t), 'bad'); }
  }

  async function doDelete(ad) {
    try {
      await api.deleteAd(ad.id);
      setConfirmDel(null);
      toast(t('mine.deleted'));
      load();
    } catch (e) { toast(apiMessage(e, t), 'bad'); }
  }

  return (
    <div className="wrap page">
      <Crumbs items={[{ label: t('mine.title') }]} />

      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <h1>{t('mine.title')}</h1>
          <p className="sub">{t('mine.sub')}</p>
        </div>
        <Link className="btn btn-primary" to="/dang-tin"><Icon name="plus" /> {t('head.post')}</Link>
      </div>

      {state.loading ? (
        <div className="skel" style={{ height: 160 }} />
      ) : state.error ? (
        <div className="empty">
          <Icon name="alert" />
          <h3>{t('mine.loadError')}</h3>
          <p>{state.error}</p>
          <div className="center-row"><button className="btn" onClick={load}>{t('mine.retry')}</button></div>
        </div>
      ) : state.items.length === 0 ? (
        <div className="empty">
          <Icon name="megaphone" />
          <h3>{t('mine.empty.title')}</h3>
          <p>{t('mine.empty.sub')}</p>
          <div className="center-row">
            <Link className="btn btn-primary btn-lg" to="/dang-tin"><Icon name="plus" /> {t('head.post')}</Link>
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="admin">
            <thead>
              <tr>
                <th>{t('mine.col.ad')}</th>
                <th>{t('mine.col.price')}</th>
                <th>{t('mine.col.state')}</th>
                <th className="num">{t('mine.col.views')}</th>
                <th>{t('mine.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {state.items.map((ad) => (
                <tr key={ad.id}>
                  <td className="t-title">
                    <Link to={`/tin/${ad.id}`}>{ad.title}</Link>
                    <div className="t-sub">
                      {tCat(subById.get(ad.cat)?.sub)} · {tCity(ad.city)} · {timeAgo(ad.createdAt, t, localeOf(lang))}
                    </div>
                  </td>
                  <td><Price price={ad.price} unit={ad.unit} /></td>
                  <td>
                    {ad.status === 'hidden' ? <span className="state hidden">{t('mine.state.hidden')}</span>
                      : ad.expired ? <span className="state expired">{t('mine.state.expired')}</span>
                      : <span className="state live">{t('mine.state.live', { n: daysLeft(ad.expiresAt) })}</span>}
                    {ad.featured ? <div style={{ marginTop: 5 }}><span className="state rep">{t('mine.featured')}</span></div> : null}
                  </td>
                  <td className="num">{nf(ad.views)}</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn btn-sm" onClick={() => setEditing(ad)}>
                        <Icon name="edit" /> {t('mine.edit')}
                      </button>
                      <button className="btn btn-sm" onClick={() => renew(ad)}>
                        <Icon name="refresh" /> {t('mine.renew')}
                      </button>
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

      {editing && (
        <EditModal ad={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      )}

      {confirmDel && (
        <Modal
          title={t('mine.confirmDel')}
          onClose={() => setConfirmDel(null)}
          foot={
            <>
              <button className="btn" onClick={() => setConfirmDel(null)}>{t('mine.keep')}</button>
              <button className="btn btn-primary" onClick={() => doDelete(confirmDel)}>
                <Icon name="trash" /> {t('mine.deleteForever')}
              </button>
            </>
          }
        >
          <p style={{ fontSize: 15 }}><b>{confirmDel.title}</b> {t('mine.confirmDelBody')}</p>
        </Modal>
      )}
    </div>
  );
}

function EditModal({ ad, onClose, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [form, setForm] = useState(() => adToForm(ad));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function save() {
    const local = localErrors(form);
    setErrors(local);
    if (Object.keys(local).length) {
      toast(t('post.fixErrors'), 'bad');
      return;
    }
    setBusy(true);
    try {
      await api.updateAd(ad.id, form);
      toast(t('mine.saved'));
      onSaved();
    } catch (e) {
      if (e.fields) { setErrors(e.fields); toast(t('post.serverErrors'), 'bad'); }
      else toast(apiMessage(e, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t('mine.editTitle')} onClose={onClose} wide>
      <AdForm value={form} onChange={setForm} onSubmit={save} busy={busy}
              submitLabel={t('post.save')} onCancel={onClose} errors={errors} />
    </Modal>
  );
}
