import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../icons';
import { useMeta, useToast } from '../store';
import { useI18n } from '../i18n';
import { CONTACT } from '../lib/contact';

/* ---------------- trang không tồn tại ---------------- */
export function NotFound() {
  const { t } = useI18n();
  return (
    <div className="wrap page narrow">
      <div className="empty">
        <Icon name="search" />
        <h3>{t('err.404.title')}</h3>
        <p>{t('err.404.sub')}</p>
        <div className="center-row">
          <Link className="btn btn-primary" to="/">{t('err.home')}</Link>
        </div>
      </div>
    </div>
  );
}

/* ---------------- thông báo nổi ---------------- */
export function Toasts() {
  const { toasts } = useToast();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.kind === 'bad' ? ' bad' : ''}`}>
          <Icon name={t.kind === 'bad' ? 'alert' : 'check'} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- hộp thoại ---------------- */
export function Modal({ title, children, foot, onClose, wide = false }) {
  const boxRef = useRef(null);
  const { t } = useI18n();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    boxRef.current?.querySelector('[data-autofocus]')?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="modal-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={boxRef}
           style={wide ? { maxWidth: 820 } : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('filter.close')}><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

/* ---------------- khối nhắc giao dịch an toàn ---------------- */
export function SafetyNotice({ compact = false }) {
  const { t } = useI18n();
  return (
    <div className="notice">
      <Icon name="shield" />
      <div>
        <h4>{compact ? t('safety.titleShort') : t('safety.title')}</h4>
        <ul>
          <li>{t('safety.1')}</li>
          <li>{t('safety.2')}</li>
          {!compact && <li>{t('safety.3')}</li>}
          <li>{t('safety.4')}</li>
        </ul>
      </div>
    </div>
  );
}

/* ---------------- ô chép nội dung ---------------- */
export function Copyable({ icon, value, label }) {
  const { toast } = useToast();
  const { t } = useI18n();

  function copy() {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value)
        .then(() => toast(t('copy.done', { v: value })))
        .catch(() => toast(t('copy.fail'), 'bad'));
    } else {
      toast(t('copy.fail'), 'bad');
    }
  }

  return (
    <div className="copyable">
      <Icon name={icon} style={{ color: 'var(--fg-faint)' }} />
      <span className="val">{value}</span>
      <button type="button" onClick={copy} aria-label={label || value}><Icon name="copy" /></button>
    </div>
  );
}

/* ---------------- đường dẫn vụn ---------------- */
export function Crumbs({ items }) {
  const { t } = useI18n();
  return (
    <nav className="crumbs" aria-label={t('nav.breadcrumb')}>
      <Link to="/">{t('nav.home')}</Link>
      {items.map((it, i) => (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <Icon name="arrow" />
          {it.to ? <Link to={it.to}>{it.label}</Link> : <span style={{ color: 'var(--fg-muted)' }}>{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/* ---------------- chân trang ---------------- */
export function Footer() {
  const { categories } = useMeta();
  const { t, tCat } = useI18n();
  return (
    <footer>
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-about">
            <Link className="brand" to="/">
              <span className="brand-mark" aria-hidden="true"><Icon name="megaphone" /></span>
              <span className="brand-name">{t('app.name')}</span>
            </Link>
            <p>{t('foot.about')}</p>
          </div>

          <div>
            <h4>{t('foot.cats')}</h4>
            <ul>
              {categories.map((g) => (
                <li key={g.id}><Link to={`/muc/${g.id}`}>{tCat(g)}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            <h4>{t('foot.guide')}</h4>
            <ul>
              <li><Link to="/huong-dan">{t('foot.rules')}</Link></li>
              <li><Link to="/huong-dan#gia-bieu">{t('foot.rates')}</Link></li>
              <li><Link to="/huong-dan#an-toan">{t('foot.safety')}</Link></li>
              <li><Link to="/tin-cua-toi">{t('foot.mine')}</Link></li>
            </ul>
          </div>

          {(CONTACT.PHONE || CONTACT.EMAIL) && (
            <div>
              <h4>{t('foot.contact')}</h4>
              <div className="contact-row">
                {CONTACT.PHONE && <Copyable icon="phone" value={CONTACT.PHONE} label={t('foot.copyPhone')} />}
                {CONTACT.EMAIL && <Copyable icon="mail" value={CONTACT.EMAIL} label={t('foot.copyMail')} />}
              </div>
            </div>
          )}
        </div>

        <div className="copyline">
          <span>{t('foot.copy', { y: new Date().getFullYear() })}</span>
          <span>
            <Link to="/quan-tri" style={{ color: 'inherit' }}>{t('foot.admin')}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
