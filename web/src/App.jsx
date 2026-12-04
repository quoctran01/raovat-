import { useEffect, useRef } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { IconSprite, Icon } from './icons';
import { AppProvider, useMeta } from './store';
import { AuthProvider } from './auth';
import { I18nProvider, useI18n } from './i18n';
import { Header, TopBar } from './components/Header';
import { Footer, Toasts } from './components/Misc';
import { Home } from './pages/Home';
import { AdDetail } from './pages/AdDetail';
import { PostAd } from './pages/PostAd';
import { MyAds } from './pages/MyAds';
import { Guide } from './pages/Guide';
import { Admin } from './pages/Admin';
import { SignIn, Account } from './pages/Account';
import { Forgot, ResetPassword } from './pages/ResetPassword';
import { VerifyEmail, VerifyBanner } from './pages/VerifyEmail';

/**
 * Cuộn lên đầu khi chuyển sang trang khác, trừ khi địa chỉ có dấu thăng.
 * Đổi mỗi tham số trên cùng một trang — lọc, sắp xếp, số trang — thì giữ nguyên
 * chỗ đang đứng, để lệnh cuộn của từng trang tự lo.
 */
function ScrollManager() {
  const loc = useLocation();
  const duongDanTruoc = useRef(loc.pathname);

  useEffect(() => {
    if (loc.hash) {
      const el = document.getElementById(loc.hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        duongDanTruoc.current = loc.pathname;
        return;
      }
    }
    if (loc.pathname !== duongDanTruoc.current) window.scrollTo({ top: 0 });
    duongDanTruoc.current = loc.pathname;
  }, [loc.pathname, loc.hash]);

  return null;
}

/** Báo khi không nối được máy chủ, vì lúc đó cả trang sẽ trống. */
function ServerBanner() {
  const { error, reload } = useMeta();
  const { t } = useI18n();
  if (!error) return null;
  return (
    <div className="wrap" style={{ paddingTop: 16 }}>
      <div className="notice">
        <Icon name="alert" />
        <div>
          <h4>{t('err.title')}</h4>
          <ul>
            <li>{error}</li>
            <li>{t('err.hint')}</li>
          </ul>
          <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={reload}>
            <Icon name="refresh" /> {t('err.retry')}
          </button>
        </div>
      </div>
    </div>
  );
}

function NotFound() {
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

function Shell() {
  return (
    <>
      <IconSprite />
      <ScrollManager />
      <TopBar />
      <Header />
      <VerifyBanner />
      <ServerBanner />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/muc/:catId" element={<Home />} />
          <Route path="/tin/:id" element={<AdDetail />} />
          <Route path="/dang-tin" element={<PostAd />} />
          <Route path="/tin-cua-toi" element={<MyAds />} />
          <Route path="/dang-nhap" element={<SignIn mode="in" />} />
          <Route path="/mo-tai-khoan" element={<SignIn mode="up" />} />
          <Route path="/tai-khoan" element={<Account />} />
          <Route path="/quen-mat-khau" element={<Forgot />} />
          <Route path="/dat-lai-mat-khau" element={<ResetPassword />} />
          <Route path="/xac-minh-email" element={<VerifyEmail />} />
          <Route path="/huong-dan" element={<Guide />} />
          <Route path="/quan-tri" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <Toasts />
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </AppProvider>
    </I18nProvider>
  );
}
