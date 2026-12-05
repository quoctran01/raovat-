import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { useMeta, useToast } from '../store';
import { Crumbs } from '../components/Misc';
import { MailOffNotice } from './VerifyEmail';
import { apiMessage, fieldMessage } from '../lib/format';

/* ------------------------------------------------------------------ *
 * Bước 1: xin đường dẫn đặt lại mật khẩu
 * ------------------------------------------------------------------ */
export function Forgot() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const { resetMinutes } = useMeta();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const [err, setErr] = useState('');

  if (loading) return <div className="wrap page"><div className="skel" style={{ height: 200 }} /></div>;
  if (user) return <Navigate to="/tai-khoan" replace />;

  async function submit(e) {
    e.preventDefault();
    const addr = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) {
      setErr('email_invalid');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      await api.forgot(addr);
      setSentTo(addr);
    } catch (ex) {
      if (ex.code === 'email_not_found') setErr('email_not_found');
      else if (ex.fields?.email) setErr(ex.fields.email);
      else toast(apiMessage(ex, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div className="wrap page narrow">
        <div className="page-head">
          <h1>{t('auth.forgotSentTitle')}</h1>
          <p className="sub">{t('auth.forgotSentBody', { email: sentTo, n: resetMinutes })}</p>
        </div>

        <div className="notice info">
          <Icon name="mail" />
          <div><ul><li>{t('auth.forgotSentHint')}</li></ul></div>
        </div>

        <MailOffNotice />

        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginTop: 18 }}>
          <Link className="btn btn-primary" to="/dang-nhap"><Icon name="back" /> {t('auth.backToSignIn')}</Link>
          <button className="btn" onClick={() => setSentTo(null)}><Icon name="refresh" /> {t('auth.sendAgain')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap page narrow">
      <Crumbs items={[{ label: t('auth.signIn'), to: '/dang-nhap' }, { label: t('auth.forgotTitle') }]} />

      <div className="page-head">
        <h1>{t('auth.forgotTitle')}</h1>
        <p className="sub">{t('auth.forgotSub')}</p>
      </div>

      <form className="form-card" style={{ maxWidth: 460 }} onSubmit={submit} noValidate>
        <div className="form-grid">
          <div className={err ? 'f-row invalid' : 'f-row'}>
            <label htmlFor="fg-email">{t('auth.email')}</label>
            <input
              id="fg-email" className="ctl" type="email" autoFocus maxLength={160}
              value={email} onChange={(e) => { setEmail(e.target.value); if (err) setErr(''); }}
              autoComplete="email" inputMode="email"
              aria-invalid={err ? 'true' : undefined} aria-describedby="fg-email-err"
            />
            <span className="err" id="fg-email-err" role="alert">
              {fieldMessage(err, t)}
              {err === 'email_not_found' && (
                <> <Link to="/mo-tai-khoan" style={{ fontWeight: 600 }}>{t('auth.goSignUp')}</Link></>
              )}
            </span>
          </div>

          <div className="form-actions">
            <Link className="btn" to="/dang-nhap">{t('auth.backToSignIn')}</Link>
            <button className="btn btn-primary" disabled={busy}>
              <Icon name="mail" /> {busy ? t('auth.working') : t('auth.forgotSend')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Bước 2: đặt mật khẩu mới bằng đường dẫn trong email
 * ------------------------------------------------------------------ */
export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const nav = useNavigate();
  const { t } = useI18n();
  const { refresh } = useAuth();
  const { toast } = useToast();

  const [check, setCheck] = useState({ loading: true, ok: false, email: '' });
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!token) { setCheck({ loading: false, ok: false, email: '' }); return undefined; }
    api.checkReset(token)
      .then((d) => { if (alive) setCheck({ loading: false, ok: true, email: d.email }); })
      .catch(() => { if (alive) setCheck({ loading: false, ok: false, email: '' }); });
    return () => { alive = false; };
  }, [token]);

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (pw.length < 8) errs.password = 'password_short';
    if (pw !== pw2) errs.password2 = 'password_mismatch';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      await api.resetPassword(token, pw);
      await refresh();
      toast(t('auth.resetDone'));
      nav('/tin-cua-toi', { replace: true });
    } catch (ex) {
      if (ex.fields) setErrors(ex.fields);
      else if (ex.code === 'reset_invalid') setCheck({ loading: false, ok: false, email: '' });
      else toast(apiMessage(ex, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  if (check.loading) {
    return (
      <div className="wrap page narrow">
        <div className="page-head"><h1>{t('auth.checkingLink')}</h1></div>
        <div className="skel" style={{ height: 160 }} />
      </div>
    );
  }

  if (!check.ok) {
    return (
      <div className="wrap page narrow">
        <div className="page-head">
          <h1>{t('auth.resetInvalidTitle')}</h1>
          <p className="sub">{t('auth.resetInvalidBody')}</p>
        </div>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary" to="/quen-mat-khau"><Icon name="mail" /> {t('auth.askAgain')}</Link>
          <Link className="btn" to="/dang-nhap">{t('auth.backToSignIn')}</Link>
        </div>
      </div>
    );
  }

  const row = (k) => (errors[k] ? 'f-row invalid' : 'f-row');

  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <h1>{t('auth.resetTitle')}</h1>
        <p className="sub">{t('auth.resetSub', { email: check.email })}</p>
      </div>

      <form className="form-card" style={{ maxWidth: 460 }} onSubmit={submit} noValidate>
        <div className="form-grid">
          <div className={row('password')}>
            <label htmlFor="r-pw">{t('auth.newPassword')}</label>
            <div className="pw-wrap">
              <input
                id="r-pw" className="ctl" type={showPw ? 'text' : 'password'} autoFocus
                value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password"
              />
              <button type="button" onClick={() => setShowPw(!showPw)}
                      aria-label={showPw ? t('auth.hidePassword') : t('auth.showPassword')}>
                <Icon name={showPw ? 'eye-off' : 'eye'} />
              </button>
            </div>
            <span className="hint">{t('auth.passwordHint')}</span>
            <span className="err">{fieldMessage(errors.password, t)}</span>
          </div>

          <div className={row('password2')}>
            <label htmlFor="r-pw2">{t('auth.password2')}</label>
            <input
              id="r-pw2" className="ctl" type={showPw ? 'text' : 'password'}
              value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password"
            />
            <span className="err">{fieldMessage(errors.password2, t)}</span>
          </div>

          <div className="form-actions">
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
              <Icon name="check" /> {busy ? t('auth.working') : t('auth.resetSubmit')}
            </button>
          </div>
        </div>
      </form>

      <p style={{ marginTop: 14, fontSize: 13.5, color: 'var(--fg-faint)' }}>{t('auth.pwChangedNote')}</p>
    </div>
  );
}
