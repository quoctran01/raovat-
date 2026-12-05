import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../icons';
import { useMeta } from '../store';
import { useI18n, usePageTitle } from '../i18n';
import { Crumbs, SafetyNotice } from '../components/Misc';

export function Guide() {
  const { adDays, counts } = useMeta();
  const { t } = useI18n();
  usePageTitle(`${t('guide.docTitle')} — ${t('app.name')}`);
  const loc = useLocation();

  // Cuộn tới đúng phần khi địa chỉ có dấu thăng, ví dụ /huong-dan#gia-bieu
  useEffect(() => {
    if (!loc.hash) { window.scrollTo({ top: 0 }); return; }
    document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [loc.hash]);

  return (
    <div className="wrap page">
      <Crumbs items={[{ label: t('guide.crumb') }]} />

      <div className="page-head">
        <h1>{t('guide.title')}<span className="en">{t('guide.titleEn')}</span></h1>
        <p className="sub">{t('guide.sub')}</p>
      </div>

      <section style={{ marginBottom: 34 }}>
        <div className="sec-head"><div><h2>{t('guide.steps')}</h2></div></div>
        <div className="steps">
          {[1, 2, 3].map((i) => (
            <div className="step" key={i}>
              <div className="num">{i}</div>
              <h3>{t(`guide.step${i}.h`)}</h3>
              <p>{t(`guide.step${i}.p`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: 34 }}>
        <div className="sec-head">
          <div>
            <h2>{t('guide.rules')}</h2>
            <div className="sub">{t('guide.rulesSub')}</div>
          </div>
        </div>
        <div className="form-card">
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--fg-muted)', lineHeight: 1.85, fontSize: 14.5 }}>
            {[1, 2, 3, 4, 5, 6, 7].map((i) => <li key={i}>{t(`guide.rule${i}`)}</li>)}
          </ul>
        </div>
      </section>

      <section id="gia-bieu" style={{ marginBottom: 34 }}>
        <div className="sec-head">
          <div>
            <h2>{t('guide.rates')}<span className="en">{t('guide.ratesEn')}</span></h2>
            <div className="sub">{t('guide.ratesSub')}</div>
          </div>
        </div>
        <div className="steps">
          {[
            { k: 1, price: '$0' },
            { k: 2, price: '$15', pick: true },
            { k: 3, price: '$25' },
          ].map(({ k, price, pick }) => (
            <div className={`step rate${pick ? ' pick' : ''}`} key={k}>
              <div className="rate-top">
                <h3>{t(`guide.rate${k}.h`)}</h3>
                <div className="rate-p">{price}</div>
              </div>
              <ul>
                {[1, 2, 3, 4].map((i) => <li key={i}>{t(`guide.rate${k}.l${i}`, { n: adDays })}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <p style={{ marginTop: 12, fontSize: 13.5, color: 'var(--fg-faint)' }}>{t('guide.ratesNote')}</p>
      </section>

      <section id="an-toan" style={{ marginBottom: 34 }}>
        <div className="sec-head"><div><h2>{t('guide.safety')}</h2></div></div>
        <SafetyNotice />
        <div className="notice info" style={{ marginTop: 14 }}>
          <Icon name="flag" />
          <div>
            <h4>{t('guide.reportTitle')}</h4>
            <ul>
              <li>{t('guide.report1')}</li>
              <li>{t('guide.report2')}</li>
            </ul>
          </div>
        </div>
      </section>

      <section>
        <div className="sec-head"><div><h2>{t('guide.faq')}</h2></div></div>
        <div className="form-card">
          {[1, 2, 3, 4, 5].map((i) => (
            <details key={i} style={{ borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 15 }}>{t(`guide.faq${i}.q`)}</summary>
              <p style={{ marginTop: 8, color: 'var(--fg-muted)', fontSize: 14.3, lineHeight: 1.7 }}>
                {t(`guide.faq${i}.a`, { n: i === 5 ? counts.subCount || 0 : adDays })}
              </p>
            </details>
          ))}
        </div>

        <div style={{ marginTop: 20, display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary btn-lg" to="/dang-tin"><Icon name="plus" /> {t('head.post')}</Link>
          <Link className="btn btn-lg" to="/"><Icon name="back" /> {t('detail.backHome')}</Link>
        </div>
      </section>
    </div>
  );
}
