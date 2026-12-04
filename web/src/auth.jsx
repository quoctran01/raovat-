import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';

/* Ai đang đăng nhập. Phiên nằm trong cookie HttpOnly do máy chủ đặt,
   nên trang web không giữ mã thông hành nào trong JavaScript. */

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, stats: null });

  const refresh = useCallback(async () => {
    try {
      const d = await api.me();
      setState({ loading: false, user: d.user, stats: d.stats || null });
      return d.user;
    } catch {
      // Máy chủ chưa chạy hoặc lỗi mạng: coi như chưa đăng nhập
      setState({ loading: false, user: null, stats: null });
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const signIn = useCallback(async (email, password) => {
    const d = await api.login(email, password);
    setState({ loading: false, user: d.user, stats: null });
    refresh();
    return d.user;
  }, [refresh]);

  const signUp = useCallback(async (body) => {
    const d = await api.signup(body);
    setState({ loading: false, user: d.user, stats: null });
    refresh();
    return d.user;
  }, [refresh]);

  const signOut = useCallback(async () => {
    try { await api.logout(); } catch { /* vẫn thoát ở phía trang */ }
    setState({ loading: false, user: null, stats: null });
  }, []);

  const updateMe = useCallback(async (body) => {
    const d = await api.updateMe(body);
    setState((s) => ({ ...s, user: d.user }));
    return d.user;
  }, []);

  const value = useMemo(
    () => ({ ...state, refresh, signIn, signUp, signOut, updateMe }),
    [state, refresh, signIn, signUp, signOut, updateMe],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
