import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useMeta, usePrefs, useToast } from '../store';
import { AdCard, Price } from '../components/AdCard';
import { Modal, SafetyNotice, Crumbs } from '../components/Misc';
import { apiMessage, fmtPhone, groupVars, initials, maskPhone, timeAgo, daysLeft, nf, REPORT_REASONS } from '../lib/format';
import { useI18n, localeOf } from '../i18n';

export function AdDetail() {
  const { id } = useParams();
  const meta = useMeta();
  const { saved, toggleSaved } = usePrefs();
  const { toast } = useToast();
  const { t, tCat, tCity, lang } = useI18n();

  const [state, setState] = useState({ loading: true, ad: null, related: [], error: null });
  const [imgIndex, setImgIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let alive = true;
    setState({ loading: true, ad: null, related: [], error: null });
    setImgIndex(0);
    setRevealed(false);
    window.scrollTo({ top: 0 });
    api.getAd(id)
      .then((d) => { if (alive) setState({ loading: false, ad: d.ad, related: d.related, error: null }); })
      .catch((e) => { if (alive) setState({ loading: false, ad: null, related: [], error: e.message }); });
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (state.ad) document.title = `${state.ad.title} — ${t('app.name')}`;
    return () => { document.title = t('app.title'); };
  }, [state.ad, t]);

  if (state.loading) {
    return (
      <div className="wrap page">
        <div className="detail">
          <div><div className="skel" style={{ aspectRatio: '4 / 3' }} /></div>
          <div className="skel" style={{ height: 240 }} />
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="wrap page">
        <div className="empty">
          <Icon name="alert" />
          <h3>{t('detail.error')}</h3>
          <p>{state.error}</p>
          <div className="center-row"><Link className="btn btn-primary" to="/">{t('detail.backHome')}</Link></div>
        </div>
      </div>
    );
  }

  const ad = state.ad;
  const group = meta.groupOf(ad.cat);
  const isSaved = saved.has(ad.id);
  const imgs = ad.images || [];
  const left = daysLeft(ad.expiresAt);

  function copyPhone() {
    const txt = fmtPhone(ad.phone);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt)
        .then(() => toast(t('detail.copied', { v: txt })))
        .catch(() => toast(t('copy.fail'), 'bad'));
    } else {
      toast(t('copy.fail'), 'bad');
    }
  }

  return (
    <div className="wrap page" style={groupVars(group)}>
      <Crumbs
        items={[
          group ? { label: tCat(group), to: `/muc/${group.id}` } : null,
          { label: tCat(meta.subById.get(ad.cat)?.sub), to: `/?cat=${ad.cat}#tin-rao` },
        ].filter(Boolean)}
      />

      <div className="detail">
        <div>
          <div className="gallery">
            <div className="main">
              {imgs.length > 0 ? (
                <img src={imgs[imgIndex]} alt={ad.title} />
              ) : (
                <span className="ph"><Icon name={group?.icon || 'tag'} /></span>
              )}
            </div>
            {imgs.length > 1 && (
              <div className="strip">
                {imgs.map((src, i) => (
                  <button
                    key={src}
                    className={i === imgIndex ? 'on' : ''}
                    onClick={() => setImgIndex(i)}
                    aria-label={t('detail.photoN', { n: i + 1 })}
                  >
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <h1 className="title" style={{ marginTop: 18 }}>{ad.title}</h1>
          <Price price={ad.price} unit={ad.unit} />

          <div className="dmeta">
            <span><Icon name={group?.icon || 'tag'} />{tCat(meta.subById.get(ad.cat)?.sub)}</span>
            <span><Icon name="pin" />{[ad.area, tCity(ad.city)].filter(Boolean).join(', ') || t('card.nowhere')}</span>
            <span><Icon name="clock" />{timeAgo(ad.createdAt, t, localeOf(lang))}</span>
            <span><Icon name="eye" />{t('detail.views', { n: nf(ad.views) })}</span>
            <span><Icon name="tag" />{t('detail.adId', { id: ad.id.toUpperCase() })}</span>
          </div>

          <div className="ddesc">{ad.descr}</div>

          <p style={{ marginTop: 18, fontSize: 13, color: 'var(--fg-faint)' }}>
            {t('detail.daysLeft', { n: left })}
          </p>

          <div style={{ marginTop: 14, display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => setReporting(true)}>
              <Icon name="flag" /> {t('detail.report')}
            </button>
          </div>
        </div>

        <div className="detail-side">
          <div className="seller">
            <div className="seller-top">
              <span className="avatar">{initials(ad.seller)}</span>
              <div style={{ minWidth: 0 }}>
                <div className="nm">{ad.seller}</div>
                <div className="since">{t('detail.postedOn', { date: new Date(ad.createdAt).toLocaleDateString(localeOf(lang)) })}</div>
              </div>
            </div>

            <div className="phone-box">
              <div className="phone-num">{revealed ? fmtPhone(ad.phone) : maskPhone(ad.phone)}</div>
              {revealed ? (
                <button className="btn btn-primary btn-block btn-lg" onClick={copyPhone}>
                  <Icon name="copy" /> {t('detail.copyPhone')}
                </button>
              ) : (
                <button className="btn btn-primary btn-block btn-lg" onClick={() => setRevealed(true)}>
                  <Icon name="phone" /> {t('detail.showPhone')}
                </button>
              )}
              <button className="btn btn-block" onClick={() => { toggleSaved(ad.id); toast(isSaved ? t('saved.off') : t('saved.on')); }}>
                <Icon name="heart" /> {isSaved ? t('detail.saved') : t('card.save')}
              </button>
            </div>

            <p style={{ marginTop: 12, fontSize: 12.5, color: 'var(--fg-faint)' }}>
              {t('detail.callNote')}
            </p>
          </div>

          <SafetyNotice compact />
        </div>
      </div>

      {state.related.length > 0 && (
        <section style={{ marginTop: 38 }}>
          <div className="sec-head">
            <div>
              <h2>{t('detail.related', { cat: tCat(meta.subById.get(ad.cat)?.sub) })}</h2>
            </div>
            <Link className="sec-link" to={`/?cat=${ad.cat}#tin-rao`}>
              {t('detail.seeCat')} <Icon name="arrow" />
            </Link>
          </div>
          <div className="cards">
            {state.related.map((r) => <AdCard key={r.id} ad={r} />)}
          </div>
        </section>
      )}

      {reporting && <ReportModal adId={ad.id} onClose={() => setReporting(false)} />}
    </div>
  );
}

function ReportModal({ adId, onClose }) {
  const { toast } = useToast();
  const { t } = useI18n();
  const [reason, setReason] = useState('lua-dao');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      await api.reportAd(adId, { reason, note });
      toast(t('report.done'));
      onClose();
    } catch (e) {
      toast(apiMessage(e, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t('report.title')}
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>{t('post.cancel')}</button>
          <button className="btn btn-primary" onClick={send} disabled={busy}>
            <Icon name="flag" /> {busy ? t('report.sending') : t('report.send')}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <div className="f-row">
          <label>{t('report.reason')}</label>
          <div className="radio-list">
            {REPORT_REASONS.map((id) => (
              <label className="radio-row" key={id}>
                <input type="radio" name="reason" value={id} checked={reason === id} onChange={() => setReason(id)} />
                <span>{t(`reason.${id}`)}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="f-row">
          <label htmlFor="rnote">{t('report.note')}</label>
          <textarea
            id="rnote" className="ctl" data-autofocus maxLength={500}
            value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={t('report.notePh')}
            style={{ minHeight: 90 }}
          />
          <span className="hint">{t('report.noteHint')}</span>
        </div>
      </div>
    </Modal>
  );
}
