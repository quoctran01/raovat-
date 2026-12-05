import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../icons';
import { useMeta, usePrefs } from '../store';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { LangSwitch } from './Header';
import { useOverlay } from '../lib/overlay';

export function Drawer({ onClose }) {
  const { categories, counts } = useMeta();
  const { savedCount } = usePrefs();
  const { user, signOut } = useAuth();
  const { t, tCat } = useI18n();
  const closeRef = useRef(null);

  useOverlay(true, onClose);
  useEffect(() => { closeRef.current?.focus(); }, []);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <nav className="drawer" aria-label={t('nav.categories')}>
        <div className="drawer-head">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true"><Icon name="megaphone" /></span>
            <span className="brand-name">{t('app.name')}</span>
          </span>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label={t('filter.close')}>
            <Icon name="x" />
          </button>
        </div>

        <div className="drawer-body">
          <div style={{ padding: '4px 10px 10px' }}><LangSwitch /></div>

          <Link className="d-item" to="/" onClick={onClose}>
            <Icon name="list" /> {t('nav.allAds')}
            <span className="d-count">{counts.total}</span>
          </Link>

          <div className="drawer-sec">{t('nav.categories')}</div>
          {categories.map((g) => (
            <Link key={g.id} className="d-item" to={`/muc/${g.id}`} onClick={onClose}>
              <Icon name={g.icon} /> {tCat(g)}
              <span className="d-count">{counts.byGroup[g.id] || 0}</span>
            </Link>
          ))}

          <div className="drawer-sec">{t('nav.guide')}</div>
          <Link className="d-item" to="/huong-dan" onClick={onClose}>
            <Icon name="book" /> {t('foot.rules')}
          </Link>
          <Link className="d-item" to="/huong-dan#gia-bieu" onClick={onClose}>
            <Icon name="money" /> {t('nav.rates')}
          </Link>
          <Link className="d-item" to="/huong-dan#an-toan" onClick={onClose}>
            <Icon name="shield" /> {t('nav.safety')}
          </Link>

          <div className="drawer-sec">{t('nav.mine')}</div>
          <Link className="d-item" to="/?luu=1#tin-rao" onClick={onClose}>
            <Icon name="heart" /> {t('head.saved')}
            <span className="d-count">{savedCount}</span>
          </Link>

          {user ? (
            <>
              <Link className="d-item" to="/tin-cua-toi" onClick={onClose}>
                <Icon name="list" /> {t('nav.myPosted')}
              </Link>
              <Link className="d-item" to="/tai-khoan" onClick={onClose}>
                <Icon name="user" /> {user.name}
              </Link>
              {user.isAdmin && (
                <Link className="d-item" to="/quan-tri" onClick={onClose}>
                  <Icon name="shield" /> {t('admin.crumb')}
                </Link>
              )}
              <button className="d-item" onClick={() => { onClose(); signOut(); }}>
                <Icon name="logout" /> {t('auth.signOut')}
              </button>
            </>
          ) : (
            <>
              <Link className="d-item" to="/dang-nhap" onClick={onClose}>
                <Icon name="lock" /> {t('auth.signIn')}
              </Link>
              <Link className="d-item" to="/mo-tai-khoan" onClick={onClose}>
                <Icon name="user" /> {t('auth.signUp')}
              </Link>
            </>
          )}

          <div style={{ padding: '14px 10px 0' }}>
            <Link className="btn btn-primary btn-block btn-lg" to="/dang-tin" onClick={onClose}>
              <Icon name="plus" /> {t('head.post')}
            </Link>
          </div>
        </div>
      </nav>
    </>
  );
}
