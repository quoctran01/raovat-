import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Icon } from '../icons';
import { useMeta, usePrefs, useToast } from '../store';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { CONTACT } from '../lib/contact';
import { Drawer } from './Drawer';

/** Nút đổi tiếng Việt / English. */
export function LangSwitch({ compact = false }) {
  const { lang, setLang, langs, t } = useI18n();
  return (
    <div className={`langswitch${compact ? ' compact' : ''}`} role="group" aria-label={t('head.lang')}>
      {langs.map((l) => (
        <button
          key={l.id}
          type="button"
          className={lang === l.id ? 'on' : ''}
          aria-pressed={lang === l.id}
          onClick={() => setLang(l.id)}
          title={l.label}
        >
          {compact ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}

export function TopBar() {
  const { t } = useI18n();
  return (
    <div className="topbar">
      <div className="wrap">
        <Link to="/">{t('nav.home')}</Link>
        <Link to="/huong-dan" className="tb-hide">{t('nav.rules')}</Link>
        <Link to="/huong-dan#gia-bieu" className="tb-hide">{t('nav.rates')}</Link>
        <span className="spacer" />
        <LangSwitch compact />
        {CONTACT.PHONE && (
          <span className="tb-contact tb-hide">
            <Icon name="phone" /> {CONTACT.PHONE}
          </span>
        )}
      </div>
    </div>
  );
}

export function Header() {
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const { savedCount, theme, toggleTheme } = usePrefs();
  const { t } = useI18n();
  const { user } = useAuth();
  const [q, setQ] = useState(params.get('q') || '');
  const [drawer, setDrawer] = useState(false);
  const [dark, setDark] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => { setQ(params.get('q') || ''); }, [params]);

  // Đổi trang (kể cả bấm Lùi) thì đóng ngăn kéo
  useEffect(() => { setDrawer(false); }, [loc.pathname, loc.search]);

  useEffect(() => {
    const check = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      setDark(attr === 'dark' || (!attr && window.matchMedia('(prefers-color-scheme: dark)').matches));
    };
    check();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', check);
    return () => mq.removeEventListener('change', check);
  }, [theme]);

  function submit(e) {
    e.preventDefault();
    const sp = new URLSearchParams(loc.pathname === '/' ? params : undefined);
    if (q.trim()) sp.set('q', q.trim());
    else sp.delete('q');
    nav(`/?${sp.toString()}#tin-rao`);
    inputRef.current?.blur();
  }

  return (
    <>
      <header className="masthead">
        <div className="wrap">
          <button className="icon-btn menu-toggle" onClick={() => setDrawer(true)} aria-label={t('nav.menu')}>
            <Icon name="menu" />
          </button>

          <Link className="brand" to="/">
            <span className="brand-mark" aria-hidden="true"><Icon name="megaphone" /></span>
            <span className="brand-text">
              <span className="brand-name">{t('app.name')}</span>
              <span className="brand-sub">{t('app.tagline')}</span>
            </span>
          </Link>

          <form className="searchbar" role="search" onSubmit={submit}>
            <Icon name="search" />
            <input
              ref={inputRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('head.search')}
              aria-label={t('head.searchLabel')}
              autoComplete="off"
            />
            {q && (
              <button type="button" onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label={t('head.clearQuery')}>
                <Icon name="x" />
              </button>
            )}
          </form>

          <div className="head-actions">
            <button className="icon-btn" onClick={toggleTheme} aria-label={t('head.theme')} title={t('head.theme')}>
              <Icon name={dark ? 'sun' : 'moon'} />
            </button>
            <Link className="icon-btn has-count" to="/?luu=1#tin-rao" aria-label={t('head.saved')} title={t('head.saved')}>
              <Icon name="heart" />
              {savedCount > 0 && <span className="pill-count">{savedCount}</span>}
            </Link>
            {user ? <UserMenu /> : (
              <Link className="btn btn-ghost only-wide" to="/dang-nhap">
                <Icon name="user" /> {t('auth.signIn')}
              </Link>
            )}
            <Link className="btn btn-primary btn-post" to="/dang-tin">
              <Icon name="plus" /> <span className="lbl">{t('head.post')}</span>
            </Link>
          </div>
        </div>
      </header>

      <NavStrip />
      {drawer && <Drawer onClose={() => setDrawer(false)} />}
    </>
  );
}

function NavStrip() {
  const { categories, counts } = useMeta();
  const { t, tCat } = useI18n();
  return (
    <nav className="navstrip only-wide" aria-label={t('nav.categories')}>
      <div className="wrap">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'on' : '')}>
          <Icon name="list" /> {t('nav.all')}
        </NavLink>
        {categories.map((g) => (
          <NavLink key={g.id} to={`/muc/${g.id}`} className={({ isActive }) => (isActive ? 'on' : '')}>
            <Icon name={g.icon} /> {tCat(g)}
            {counts.byGroup[g.id] ? (
              <span style={{ color: 'var(--fg-faint)', fontWeight: 500 }}>{counts.byGroup[g.id]}</span>
            ) : null}
          </NavLink>
        ))}
        <NavLink to="/huong-dan" className={({ isActive }) => (isActive ? 'on' : '')}>
          <Icon name="book" /> {t('nav.rules')}
        </NavLink>
      </div>
    </nav>
  );
}

/** Nút tài khoản ở đầu trang, mở ra danh sách có nút đăng xuất. */
function UserMenu() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const { toast } = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function out() {
    setOpen(false);
    await signOut();
    toast(t('auth.signedOut'));
    nav('/');
  }

  const initial = (user.name.trim().split(/\s+/).pop()[0] || '?').toUpperCase();

  return (
    <div className="usermenu only-wide" ref={boxRef}>
      <button className="btn btn-ghost" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="um-dot" aria-hidden="true">{initial}</span>
        <span className="um-name">{user.name}</span>
      </button>
      {open && (
        <div className="um-pop" role="menu">
          <div className="um-head">
            <div className="um-nm">{user.name}</div>
            <div className="um-em">{user.email}</div>
          </div>
          <Link className="um-item" to="/tin-cua-toi" role="menuitem" onClick={() => setOpen(false)}>
            <Icon name="list" /> {t('nav.myPosted')}
          </Link>
          <Link className="um-item" to="/dang-tin" role="menuitem" onClick={() => setOpen(false)}>
            <Icon name="plus" /> {t('head.post')}
          </Link>
          <Link className="um-item" to="/tai-khoan" role="menuitem" onClick={() => setOpen(false)}>
            <Icon name="user" /> {t('auth.myAccount')}
          </Link>
          {user.isAdmin && (
            <Link className="um-item" to="/quan-tri" role="menuitem" onClick={() => setOpen(false)}>
              <Icon name="shield" /> {t('admin.crumb')}
            </Link>
          )}
          <button className="um-item danger" onClick={out} role="menuitem">
            <Icon name="logout" /> {t('auth.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}
