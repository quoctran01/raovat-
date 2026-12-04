import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';

/* ------------------------------------------------------------------ *
 * Lưu trữ trên máy người dùng (bọc try/catch vì cửa sổ ẩn danh có thể chặn)
 * ------------------------------------------------------------------ */
const LS = {
  theme: 'rvv.theme',
  saved: 'rvv.saved',
  view: 'rvv.view',
};

function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* hết chỗ hoặc bị chặn, bỏ qua */ }
}

/* ------------------------------------------------------------------ *
 * Thông báo nổi
 * ------------------------------------------------------------------ */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

/* ------------------------------------------------------------------ *
 * Mục rao vặt và thành phố, lấy từ máy chủ
 * ------------------------------------------------------------------ */
const MetaCtx = createContext(null);
export const useMeta = () => useContext(MetaCtx);

/* ------------------------------------------------------------------ *
 * Nền sáng / tối, tin đã lưu, mã quản lý tin, hồ sơ người đăng
 * ------------------------------------------------------------------ */
const PrefsCtx = createContext(null);
export const usePrefs = () => useContext(PrefsCtx);

export function AppProvider({ children }) {
  /* --- thông báo --- */
  const [toasts, setToasts] = useState([]);
  const seq = useRef(0);
  const toast = useCallback((text, kind = 'ok') => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const toastApi = useMemo(() => ({ toast, toasts }), [toast, toasts]);

  /* --- dữ liệu mục rao vặt --- */
  const [meta, setMeta] = useState({ loading: true, error: null, data: null });

  const loadMeta = useCallback(async () => {
    setMeta((m) => ({ ...m, loading: true, error: null }));
    try {
      const data = await api.meta();
      setMeta({ loading: false, error: null, data });
    } catch (e) {
      setMeta({ loading: false, error: e.message, data: null });
    }
  }, []);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  const metaApi = useMemo(() => {
    const categories = meta.data?.categories || [];
    const subById = new Map();
    const groupById = new Map();
    for (const g of categories) {
      groupById.set(g.id, g);
      for (const s of g.subs) subById.set(s.id, { sub: s, group: g });
    }
    return {
      loading: meta.loading,
      error: meta.error,
      categories,
      cities: meta.data?.cities || [],
      units: meta.data?.units || [''],
      limits: meta.data?.limits || null,
      adDays: meta.data?.adDays || 30,
      resetMinutes: meta.data?.resetMinutes || 60,
      verifyHours: meta.data?.verifyHours || 48,
      mailEnabled: meta.data?.mailEnabled !== false,
      counts: meta.data?.counts || { bySub: {}, byGroup: {}, total: 0, today: 0, subCount: 0 },
      subById,
      groupById,
      groupOf: (id) => subById.get(id)?.group || null,
      reload: loadMeta,
    };
  }, [meta, loadMeta]);

  /* --- nền sáng tối --- */
  const [theme, setTheme] = useState(() => lsGet(LS.theme, 'system'));
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark' || theme === 'light') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    lsSet(LS.theme, theme);
  }, [theme]);

  const isDark = () => {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  };
  const toggleTheme = useCallback(() => setTheme(isDark() ? 'light' : 'dark'), []);

  /* --- tin đã lưu --- */
  // Lời thông báo do nơi gọi lo, vì chỉ nơi đó mới biết thứ tiếng đang chọn.
  const [saved, setSaved] = useState(() => new Set(lsGet(LS.saved, [])));
  const toggleSaved = useCallback((id) => {
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lsSet(LS.saved, [...next]);
      return next;
    });
  }, []);

  /* --- kiểu hiển thị danh sách --- */
  const [view, setViewState] = useState(() => lsGet(LS.view, 'grid'));
  const setView = useCallback((v) => {
    setViewState(v);
    lsSet(LS.view, v);
  }, []);

  const prefsApi = useMemo(
    () => ({ theme, toggleTheme, saved, toggleSaved, savedCount: saved.size, view, setView }),
    [theme, toggleTheme, saved, toggleSaved, view, setView],
  );

  return (
    <ToastCtx.Provider value={toastApi}>
      <MetaCtx.Provider value={metaApi}>
        <PrefsCtx.Provider value={prefsApi}>{children}</PrefsCtx.Provider>
      </MetaCtx.Provider>
    </ToastCtx.Provider>
  );
}
