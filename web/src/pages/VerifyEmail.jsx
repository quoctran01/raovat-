import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { useMeta, useToast } from '../store';
import { apiMessage } from '../lib/format';

/* ------------------------------------------------------------------ *
 * Nút gửi lại thư xác minh, dùng chung ở dải nhắc và các trang khác
 * ------------------------------------------------------------------ */
export function ResendButton({ className = 'btn btn-sm' }) {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      const d = await api.resendVerification();
      if (d.alreadyVerified) {
        toast(t('verify.alreadyDone'));
        refresh();
      } else {
        toast(t('verify.sentToast', { email: user.email }));
      }
    } catch (e) {
      toast(apiMessage(e, t), 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={className} onClick={send} disabled={busy}>
      <Icon name="mail" /> {busy ? t('verify.resending') : t('verify.resend')}
    </button>
  );
}

/**
 * Máy chủ chưa cấu hình gửi thư thì nói thẳng, đừng để trang bảo là
 * "đã gửi thư" trong khi thật ra chẳng có thư nào đi cả.
 */
export function MailOffNotice() {
  const { mailEnabled } = useMeta();
  const { t } = useI18n();
  if (mailEnabled) return null;
  return (
    <div className="notice" style={{ marginTop: 14 }}>
      <Icon name="alert" />
      <div>
        <h4>{t('mail.offTitle')}</h4>
        <ul>
          <li>{t('mail.offBody')}</li>
          <li>{t('mail.offFix')}</li>
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Dải nhắc ở đầu trang khi đã đăng nhập nhưng chưa xác minh email
 * ------------------------------------------------------------------ */
export function VerifyBanner() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading || !user || user.emailVerified) return null;

  return (
    <div className="verify-bar">
      <div className="wrap">
        <Icon name="mail" />
        <div className="vb-text">
          <b>{t('verify.bannerTitle')}</b>
          <span>{t('verify.bannerBody', { email: user.email })}</span>
        </div>
        <ResendButton />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Màn hình thay cho biểu mẫu đăng tin khi chưa xác minh email
 * ------------------------------------------------------------------ */
export function NeedsVerification() {
  const { user } = useAuth();
  const { verifyHours } = useMeta();
  const { t } = useI18n();

  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <h1>{t('verify.needTitle')}</h1>
        <p className="sub">{t('verify.needSub')}</p>
      </div>

      <div className="steps" style={{ gridTemplateColumns: '1fr' }}>
        {[
          t('verify.needStep1', { email: user.email }),
          t('verify.needStep2', { n: verifyHours }),
          t('verify.needStep3'),
        ].map((line, i) => (
          <div className="step" key={i} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <div className="num" style={{ marginBottom: 0, flex: 'none' }}>{i + 1}</div>
            <p style={{ margin: 0, fontSize: 14.5 }}>{line}</p>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginTop: 18, alignItems: 'center' }}>
        <ResendButton className="btn btn-primary btn-lg" />
        <Link className="btn btn-lg" to="/"><Icon name="back" /> {t('detail.backHome')}</Link>
      </div>

      <p style={{ marginTop: 14, fontSize: 13.5, color: 'var(--fg-faint)' }}>{t('verify.notInInbox')}</p>

      <MailOffNotice />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Trang người dùng tới từ đường dẫn trong thư
 * ------------------------------------------------------------------ */
export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [state, setState] = useState({ loading: true, ok: false, email: '' });

  useEffect(() => {
    let alive = true;
    if (!token) { setState({ loading: false, ok: false, email: '' }); return undefined; }
    api.verifyEmail(token)
      .then(async (d) => {
        await refresh();
        if (alive) setState({ loading: false, ok: true, email: d.user.email });
      })
      .catch(() => { if (alive) setState({ loading: false, ok: false, email: '' }); });
    return () => { alive = false; };
    // chỉ chạy một lần cho mỗi mã
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (state.loading) {
    return (
      <div className="wrap page narrow">
        <div className="page-head"><h1>{t('verify.checking')}</h1></div>
        <div className="skel" style={{ height: 140 }} />
      </div>
    );
  }

  if (!state.ok) {
    return (
      <div className="wrap page narrow">
        <div className="page-head">
          <h1>{t('verify.badTitle')}</h1>
          <p className="sub">{t('verify.badBody')}</p>
        </div>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          {user
            ? <ResendButton className="btn btn-primary btn-lg" />
            : (
              <Link className="btn btn-primary btn-lg" to="/dang-nhap">
                <Icon name="lock" /> {t('verify.signInToResend')}
              </Link>
            )}
          <Link className="btn btn-lg" to="/">{t('detail.backHome')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <h1>{t('verify.okTitle')}</h1>
        <p className="sub">{t('verify.okBody', { email: state.email })}</p>
      </div>
      <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
        <Link className="btn btn-primary btn-lg" to="/dang-tin">
          <Icon name="plus" /> {t('verify.goPost')}
        </Link>
        <Link className="btn btn-lg" to="/tin-cua-toi">
          <Icon name="list" /> {t('nav.myPosted')}
        </Link>
      </div>
    </div>
  );
}
