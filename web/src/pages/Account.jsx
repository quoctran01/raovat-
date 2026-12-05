import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../icons';
import { useAuth } from '../auth';
import { useI18n, localeOf } from '../i18n';
import { useToast } from '../store';
import { api } from '../api';
import { Crumbs } from '../components/Misc';
import { ResendButton } from './VerifyEmail';
import { apiMessage, fieldMessage, nf, phoneAsYouType } from '../lib/format';

/* ------------------------------------------------------------------ *
 * Đăng nhập và mở tài khoản, chung một trang
 * ------------------------------------------------------------------ */
export function SignIn({ mode = 'in' }) {
  const nav = useNavigate();
  const loc = useLocation();
  const { t } = useI18n();
  const { user, loading, signIn, signUp } = useAuth();
  const { toast } = useToast();

  const [form, setForm] = useState({ email: '', password: '', password2: '', name: '', phone: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const isUp = mode === 'up';
  const back = loc.state?.from || '/tin-cua-toi';

  if (loading) return <div className="wrap page"><div className="skel" style={{ height: 220 }} /></div>;
  if (user) return <Navigate to={back} replace />;

  const set = (patch) => setForm({ ...form, ...patch });

  // Mở tài khoản: gõ xong ô email thì hỏi máy chủ ngay xem đã có tài khoản
  // chưa, để báo trùng trước khi người dùng điền hết cả biểu mẫu.
  async function checkEmailTaken() {
    if (!isUp) return;
    const addr = form.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) return;
    try {
      const r = await api.emailStatus(addr);
      setErrors((old) => {
        if (r.exists) return { ...old, email: 'email_taken' };
        if (old.email === 'email_taken') { const { email, ...rest } = old; return rest; }
        return old;
      });
    } catch { /* lỗi mạng: để máy chủ báo lại lúc bấm nút */ }
  }

  function localCheck() {
    const e = {};
    if (!form.email.trim()) e.email = 'email_required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) e.email = 'email_invalid';
    if (form.password.length < 8) e.password = 'password_short';
    if (isUp) {
      if (form.name.trim().length < 2) e.name = 'name_required';
      if (form.password !== form.password2) e.password2 = 'password_mismatch';
    }
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    const e = localCheck();
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      let u;
      if (isUp) {
        u = await signUp({
          email: form.email.trim(), password: form.password,
          name: form.name.trim(), phone: form.phone,
        });
        toast(t('auth.created', { name: u.name }));
      } else {
        u = await signIn(form.email.trim(), form.password);
        toast(t('auth.welcome', { name: u.name }));
      }
      nav(back, { replace: true });
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      else if (err.code === 'email_taken') setErrors({ email: 'email_taken' });
      else toast(apiMessage(err, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  const row = (k) => (errors[k] ? 'f-row invalid' : 'f-row');
  const err = (k) => fieldMessage(errors[k], t);
  const bad = (k) => (errors[k] ? { 'aria-invalid': 'true', 'aria-describedby': `e-${k}` } : {});

  return (
    <div className="wrap page narrow">
      <Crumbs items={[{ label: isUp ? t('auth.signUp') : t('auth.signIn') }]} />

      <div className="page-head">
        <h1>{isUp ? t('auth.signUpTitle') : t('auth.signInTitle')}</h1>
        <p className="sub">{isUp ? t('auth.signUpSub') : t('auth.signInSub')}</p>
      </div>

      <form className="form-card" style={{ maxWidth: 480 }} onSubmit={submit} noValidate>
        <div className="form-grid">
          {isUp && (
            <div className={row('name')}>
              <label htmlFor="a-name">{t('auth.name')} <span className="req">*</span></label>
              <input id="a-name" className="ctl" {...bad('name')} autoFocus maxLength={60}
                     value={form.name} onChange={(e) => set({ name: e.target.value })}
                     placeholder={t('auth.namePh')} autoComplete="name" />
              <span className="err" id="e-name" role="alert">{err('name')}</span>
            </div>
          )}

          <div className={row('email')}>
            <label htmlFor="a-email">{t('auth.email')} <span className="req">*</span></label>
            <input id="a-email" className="ctl" {...bad('email')} type="email" autoFocus={!isUp} maxLength={160}
                   value={form.email}
                   onChange={(e) => {
                     set({ email: e.target.value });
                     if (errors.email) setErrors(({ email, ...rest }) => rest);
                   }}
                   onBlur={checkEmailTaken}
                   autoComplete="email" inputMode="email" />
            <span className="err" id="e-email" role="alert">
              {err('email')}
              {errors.email === 'email_taken' && (
                <> <Link to="/dang-nhap" style={{ fontWeight: 600 }}>{t('auth.goSignIn')}</Link>
                {' · '}<Link to="/quen-mat-khau" style={{ fontWeight: 600 }}>{t('auth.forgot')}</Link></>
              )}
            </span>
          </div>

          <div className={row('password')}>
            <label htmlFor="a-pw">{t('auth.password')} <span className="req">*</span></label>
            <div className="pw-wrap">
              <input id="a-pw" className="ctl" {...bad('password')} type={showPw ? 'text' : 'password'}
                     value={form.password} onChange={(e) => set({ password: e.target.value })}
                     autoComplete={isUp ? 'new-password' : 'current-password'} />
              <button type="button" onClick={() => setShowPw(!showPw)}
                      aria-label={showPw ? t('auth.hidePassword') : t('auth.showPassword')}>
                <Icon name={showPw ? 'eye-off' : 'eye'} />
              </button>
            </div>
            {isUp
              ? <span className="hint">{t('auth.passwordHint')}</span>
              : (
                <span className="hint">
                  <Link to="/quen-mat-khau" style={{ color: 'var(--brand)', fontWeight: 600 }}>
                    {t('auth.forgot')}
                  </Link>
                </span>
              )}
            <span className="err" id="e-password" role="alert">{err('password')}</span>
          </div>

          {isUp && (
            <>
              <div className={row('password2')}>
                <label htmlFor="a-pw2">{t('auth.password2')} <span className="req">*</span></label>
                <input id="a-pw2" className="ctl" {...bad('password2')} type={showPw ? 'text' : 'password'}
                       value={form.password2} onChange={(e) => set({ password2: e.target.value })}
                       autoComplete="new-password" />
                <span className="err" id="e-password2" role="alert">{err('password2')}</span>
              </div>

              <div className={row('phone')}>
                <label htmlFor="a-phone">{t('auth.phone')}</label>
                <input id="a-phone" className="ctl" {...bad('phone')} inputMode="tel"
                       value={form.phone} onChange={(e) => set({ phone: phoneAsYouType(e.target.value) })}
                       placeholder="(714) 555-0123" autoComplete="tel" />
                <span className="hint">{t('auth.phoneHint')}</span>
                <span className="err" id="e-phone" role="alert">{err('phone')}</span>
              </div>
            </>
          )}

          <div className="form-actions">
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
              <Icon name="lock" /> {busy ? t('auth.working') : isUp ? t('auth.signUp') : t('auth.signIn')}
            </button>
          </div>

          <p style={{ fontSize: 14, color: 'var(--fg-muted)', textAlign: 'center' }}>
            {isUp ? t('auth.toSignIn') : t('auth.toSignUp')}{' '}
            <Link to={isUp ? '/dang-nhap' : '/mo-tai-khoan'} style={{ color: 'var(--brand)', fontWeight: 600 }}>
              {isUp ? t('auth.signIn') : t('auth.signUp')}
            </Link>
          </p>
        </div>
      </form>

      <div className="notice info" style={{ marginTop: 18 }}>
        <Icon name="check" />
        <div>
          <h4>{t('auth.whyTitle')}</h4>
          <ul>
            <li>{t('auth.why1')}</li>
            <li>{t('auth.why2')}</li>
            <li>{t('auth.why3')}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Trang tài khoản: sửa hồ sơ, gộp tin cũ, đăng xuất
 * ------------------------------------------------------------------ */
export function Account() {
  const nav = useNavigate();
  const { t, lang } = useI18n();
  const { user, stats, loading, signOut, updateMe } = useAuth();
  const { toast } = useToast();

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="wrap page"><div className="skel" style={{ height: 220 }} /></div>;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: '/tai-khoan' }} />;

  const f = form || { name: user.name, phone: user.phone || '', password: '', currentPassword: '' };
  const set = (patch) => setForm({ ...f, ...patch });
  const row = (k) => (errors[k] ? 'f-row invalid' : 'f-row');
  const err = (k) => fieldMessage(errors[k], t);
  const bad = (k) => (errors[k] ? { 'aria-invalid': 'true', 'aria-describedby': `e-${k}` } : {});

  async function save(ev) {
    ev.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const body = { name: f.name, phone: f.phone };
      if (f.password) {
        body.password = f.password;
        body.currentPassword = f.currentPassword;
      }
      const hadPassword = !!f.password;
      await updateMe(body);
      setForm({ ...f, password: '', currentPassword: '' });
      toast(hadPassword ? t('auth.signedOutElsewhere') : t('mine.saved'));
    } catch (e) {
      if (e.fields) setErrors(e.fields);
      else toast(apiMessage(e, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function doSignOut() {
    await signOut();
    toast(t('auth.signedOut'));
    nav('/');
  }

  return (
    <div className="wrap page narrow">
      <Crumbs items={[{ label: t('auth.myAccount') }]} />

      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <h1>{t('auth.myAccount')}</h1>
          <p className="sub">
            {t('auth.signedInAs')} <b>{user.email}</b>{' '}
            <span className={user.emailVerified ? 'state live' : 'state expired'}>
              {user.emailVerified ? t('verify.done') : t('verify.pending')}
            </span>
            {' · '}{t('auth.since', {
              date: new Date(user.createdAt).toLocaleDateString(localeOf(lang)),
            })}
          </p>
        </div>
        <button className="btn btn-danger" onClick={doSignOut}>
          <Icon name="logout" /> {t('auth.signOut')}
        </button>
      </div>

      {!user.emailVerified && (
        <div className="notice" style={{ marginBottom: 20 }}>
          <Icon name="mail" />
          <div>
            <h4>{t('verify.bannerTitle')}</h4>
            <ul>
              <li>{t('verify.bannerBody', { email: user.email })}</li>
              <li>{t('verify.notInInbox')}</li>
            </ul>
            <div style={{ marginTop: 10 }}><ResendButton /></div>
          </div>
        </div>
      )}

      {stats && (
        <div className="f2" style={{ marginBottom: 20 }}>
          <div className="stat"><div className="n">{nf(stats.ads)}</div><div className="k">{t('auth.statAds')}</div></div>
          <div className="stat"><div className="n">{nf(stats.views)}</div><div className="k">{t('auth.statViews')}</div></div>
        </div>
      )}

      <form className="form-card" onSubmit={save} noValidate>
        <div className="form-grid">
          <div className={row('name')}>
            <label htmlFor="p-name">{t('auth.name')}</label>
            <input id="p-name" className="ctl" {...bad('name')} maxLength={60} value={f.name}
                   onChange={(e) => set({ name: e.target.value })} />
            <span className="err" id="e-name" role="alert">{err('name')}</span>
          </div>

          <div className={row('phone')}>
            <label htmlFor="p-phone">{t('auth.phone')}</label>
            <input id="p-phone" className="ctl" {...bad('phone')} inputMode="tel" value={f.phone}
                   onChange={(e) => set({ phone: phoneAsYouType(e.target.value) })}
                   placeholder="(714) 555-0123" />
            <span className="hint">{t('auth.phoneHint')}</span>
            <span className="err" id="e-phone" role="alert">{err('phone')}</span>
          </div>

          <div className={row('password')}>
            <label htmlFor="p-pw">{t('auth.password')}</label>
            <input id="p-pw" className="ctl" {...bad('password')} type="password" value={f.password}
                   onChange={(e) => set({ password: e.target.value })}
                   autoComplete="new-password" placeholder="••••••••" />
            <span className="hint">{t('auth.passwordHint')} {t('auth.pwChangedNote')}</span>
            <span className="err" id="e-password" role="alert">{err('password')}</span>
          </div>

          {/* Đổi mật khẩu thì phải nhập lại mật khẩu đang dùng, để người mượn
              máy đang mở sẵn phiên không chiếm được tài khoản. */}
          {f.password && (
            <div className={row('currentPassword')}>
              <label htmlFor="p-pw-cur">{t('auth.currentPassword')} <span className="req">*</span></label>
              <input id="p-pw-cur" className="ctl" {...bad('currentPassword')} type="password" value={f.currentPassword}
                     onChange={(e) => set({ currentPassword: e.target.value })}
                     autoComplete="current-password" placeholder="••••••••" />
              <span className="hint">{t('auth.currentPasswordHint')}</span>
              <span className="err" id="e-currentPassword" role="alert">{err('currentPassword')}</span>
            </div>
          )}

          <div className="form-actions">
            <Link className="btn" to="/tin-cua-toi"><Icon name="list" /> {t('head.myAds')}</Link>
            <button className="btn btn-primary" disabled={busy}>
              <Icon name="check" /> {busy ? t('auth.working') : t('post.save')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
