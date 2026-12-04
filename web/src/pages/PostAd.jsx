import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../icons';
import { api } from '../api';
import { useMeta, useToast } from '../store';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { ImageUpload } from '../components/ImageUpload';
import { Crumbs } from '../components/Misc';
import { NeedsVerification } from './VerifyEmail';
import { apiMessage, digits, fieldMessage, moneyAsYouType, okPhone, phoneAsYouType } from '../lib/format';

const UNIT_KEYS = ['', '/tháng', '/tuần', '/ngày', '/giờ', '/suất', '/phòng', '/người', '/lần'];

export function emptyForm(user) {
  return {
    cat: '', title: '', priceMode: 'num', price: '', unit: '',
    city: '', area: '', descr: '',
    seller: user?.name || '', phone: user?.phone || '', email: '',
    featured: false, images: [],
  };
}

export function adToForm(ad) {
  return {
    cat: ad.cat,
    title: ad.title,
    priceMode: ad.price === null ? 'ask' : ad.price === 0 ? 'free' : 'num',
    price: ad.price ? String(ad.price) : '',
    unit: ad.unit || '',
    city: ad.city,
    area: ad.area || '',
    descr: ad.descr,
    seller: ad.seller,
    phone: ad.phone,
    email: ad.email || '',
    featured: !!ad.featured,
    images: ad.images || [],
  };
}

/** Kiểm tra ngay trên máy trước khi gửi, trả về mã lỗi để giao diện tự dịch. */
export function localErrors(f) {
  const e = {};
  if (!f.cat) e.cat = 'cat_required';
  if (f.title.trim().length < 12) e.title = 'title_short';
  if (f.priceMode === 'num' && !digits(f.price)) e.price = 'price_required';
  if (!f.city) e.city = 'city_required';
  if (f.descr.trim().length < 30) e.descr = 'descr_short';
  if (f.seller.trim().length < 2) e.seller = 'seller_required';
  if (!okPhone(f.phone)) e.phone = 'phone_invalid';
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email)) e.email = 'email_invalid';
  return e;
}

/* ------------------------------------------------------------------ *
 * Biểu mẫu, dùng cho cả đăng mới và sửa tin
 * ------------------------------------------------------------------ */
export function AdForm({ value, onChange, onSubmit, busy, submitLabel, onCancel, errors = {} }) {
  const { categories, cities } = useMeta();
  const { t, tCat, tCity } = useI18n();
  const f = value;
  const set = (patch) => onChange({ ...f, ...patch });
  const row = (k) => (errors[k] ? 'f-row invalid' : 'f-row');
  const err = (k) => fieldMessage(errors[k], t);
  /* Nối ô nhập với câu báo lỗi của nó. Thiếu hai thuộc tính này thì người dùng
     trình đọc màn hình bấm gửi xong không nghe thấy gì, và đi qua từng ô cũng
     không biết ô nào sai — câu lỗi chỉ hiện bằng màu đỏ, mà màu thì họ không thấy. */
  const bad = (k) => (errors[k] ? { 'aria-invalid': 'true', 'aria-describedby': `e-${k}` } : {});

  return (
    <form className="form-card" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div className="form-grid">
        <div className={row('cat')}>
          <label htmlFor="f-cat">{t('post.cat')} <span className="req">*</span></label>
          <select id="f-cat" className="ctl" {...bad('cat')} value={f.cat} onChange={(e) => set({ cat: e.target.value })}>
            <option value="">{t('post.catPick')}</option>
            {categories.map((g) => (
              <optgroup key={g.id} label={tCat(g)}>
                {g.subs.map((s) => <option key={s.id} value={s.id}>{tCat(s)}</option>)}
              </optgroup>
            ))}
          </select>
          <span className="err" id="e-cat" role="alert">{err('cat')}</span>
        </div>

        <div className={row('title')}>
          <label htmlFor="f-title">{t('post.adTitle')} <span className="req">*</span></label>
          <input id="f-title" className="ctl" {...bad('title')} maxLength={120} value={f.title}
                 onChange={(e) => set({ title: e.target.value })} placeholder={t('post.adTitlePh')} />
          <span className="hint">{t('post.titleHint', { n: f.title.length })}</span>
          <span className="err" id="e-title" role="alert">{err('title')}</span>
        </div>

        <div className={row('price')}>
          <label htmlFor="f-price">{t('post.price')} <span className="req">*</span></label>
          <div className="price-wrap">
            <div className="money-input">
              <span className="cur">$</span>
              <input id="f-price" className="ctl" {...bad('price')} inputMode="numeric"
                     disabled={f.priceMode !== 'num'}
                     value={f.priceMode === 'num' ? moneyAsYouType(f.price) : ''}
                     onChange={(e) => set({ price: digits(e.target.value) })}
                     placeholder={f.priceMode === 'ask' ? t('price.ask') : f.priceMode === 'free' ? t('price.free') : '0'} />
            </div>
            <div className="price-modes" role="group" aria-label={t('post.priceKind')}>
              {['num', 'ask', 'free'].map((m) => (
                <button key={m} type="button" className={f.priceMode === m ? 'on' : ''}
                        onClick={() => set({ priceMode: m, price: m === 'num' ? f.price : '', unit: m === 'num' ? f.unit : '' })}>
                  {t(`post.mode.${m}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Đơn vị giá chỉ có nghĩa khi có con số, nhưng ô "đưa lên dải tin nổi bật"
              thì tin nào cũng dùng được. Giấu ô đó đi lúc chọn giá thoả thuận hay
              miễn phí thì tin vẫn được gửi đi kèm trạng thái nổi bật cũ, mà người
              đăng không thấy để bỏ dấu. */}
          <div className="f2" style={{ marginTop: 6 }}>
            {f.priceMode === 'num' ? (
              <div>
                <span className="flabel">{t('post.unit')}</span>
                <select className="ctl" value={f.unit} onChange={(e) => set({ unit: e.target.value })}
                        aria-label={t('post.unitLabel')}>
                  {UNIT_KEYS.map((u) => <option key={u} value={u}>{t(`unit.${u}`)}</option>)}
                </select>
              </div>
            ) : <div />}
            <div>
              <span className="flabel">{t('post.display')}</span>
              <label className="switch-row" style={{ height: 40 }}>
                <input type="checkbox" checked={f.featured} onChange={(e) => set({ featured: e.target.checked })} />
                {t('post.featured')}
              </label>
            </div>
          </div>
          <span className="err" id="e-price" role="alert">{err('price')}</span>
        </div>

        <div className="f2">
          <div className={row('city')}>
            <label htmlFor="f-city">{t('post.city')} <span className="req">*</span></label>
            <select id="f-city" className="ctl" {...bad('city')} value={f.city} onChange={(e) => set({ city: e.target.value })}>
              <option value="">{t('post.cityPick')}</option>
              {cities.map((c) => <option key={c} value={c}>{tCity(c)}</option>)}
            </select>
            <span className="err" id="e-city" role="alert">{err('city')}</span>
          </div>
          <div className="f-row">
            <label htmlFor="f-area">{t('post.area')}</label>
            <input id="f-area" className="ctl" maxLength={80} value={f.area}
                   onChange={(e) => set({ area: e.target.value })} placeholder={t('post.areaPh')} />
          </div>
        </div>

        <div className={row('descr')}>
          <label htmlFor="f-descr">{t('post.descr')} <span className="req">*</span></label>
          <textarea id="f-descr" className="ctl" {...bad('descr')} maxLength={4000} value={f.descr}
                    onChange={(e) => set({ descr: e.target.value })} placeholder={t('post.descrPh')} />
          <span className="hint">{t('post.descrHint', { n: f.descr.length })}</span>
          <span className="err" id="e-descr" role="alert">{err('descr')}</span>
        </div>

        <div className="f-row">
          <label>
            {t('post.images')} <span className="hint" style={{ fontWeight: 400 }}>{t('post.imagesHint')}</span>
          </label>
          <ImageUpload images={f.images} setImages={(images) => set({ images })} max={4} />
        </div>

        <div className="f2">
          <div className={row('seller')}>
            <label htmlFor="f-seller">{t('post.seller')} <span className="req">*</span></label>
            <input id="f-seller" className="ctl" {...bad('seller')} maxLength={60} value={f.seller}
                   onChange={(e) => set({ seller: e.target.value })} placeholder={t('post.sellerPh')} />
            <span className="err" id="e-seller" role="alert">{err('seller')}</span>
          </div>
          <div className={row('phone')}>
            <label htmlFor="f-phone">{t('post.phone')} <span className="req">*</span></label>
            <input id="f-phone" className="ctl" {...bad('phone')} inputMode="tel" value={f.phone}
                   onChange={(e) => set({ phone: phoneAsYouType(e.target.value) })} placeholder="(714) 555-0123" />
            <span className="err" id="e-phone" role="alert">{err('phone')}</span>
          </div>
        </div>

        <div className={row('email')}>
          <label htmlFor="f-email">
            {t('post.email')} <span className="hint" style={{ fontWeight: 400 }}>{t('post.emailHint')}</span>
          </label>
          <input id="f-email" className="ctl" {...bad('email')} type="email" maxLength={120} value={f.email}
                 onChange={(e) => set({ email: e.target.value })} placeholder="ban@email.com" />
          <span className="err" id="e-email" role="alert">{err('email')}</span>
        </div>

        <div className="form-actions">
          {onCancel && <button type="button" className="btn" onClick={onCancel}>{t('post.cancel')}</button>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            <Icon name="check" /> {busy ? t('post.sending') : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ *
 * Trang đăng tin — bắt buộc đăng nhập
 * ------------------------------------------------------------------ */
export function PostAd() {
  const { adDays } = useMeta();
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const { toast } = useToast();

  const [form, setForm] = useState(() => emptyForm(null));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [ready, setReady] = useState(false);

  // Khi biết ai đang đăng nhập thì điền sẵn tên và số điện thoại
  if (user && !ready) {
    setReady(true);
    setForm((f) => ({ ...f, seller: f.seller || user.name, phone: f.phone || user.phone || '' }));
  }

  if (loading) return <div className="wrap page"><div className="skel" style={{ height: 260 }} /></div>;
  if (!user) return <MustSignIn />;
  if (!user.emailVerified) return <NeedsVerification />;

  async function submit() {
    const local = localErrors(form);
    setErrors(local);
    if (Object.keys(local).length) {
      toast(t('post.fixErrors'), 'bad');
      document.querySelector('.f-row.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setBusy(true);
    try {
      const { ad } = await api.createAd(form);
      setDone(ad);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      if (e.fields) {
        setErrors(e.fields);
        toast(t('post.serverErrors'), 'bad');
        document.querySelector('.f-row.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        toast(apiMessage(e, t), 'bad');
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="wrap page narrow">
        <div className="page-head">
          <h1>{t('post.done.title')}</h1>
          <p className="sub">{t('post.done.sub', { n: adDays })}</p>
        </div>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary btn-lg" to={`/tin/${done.id}`}>
            <Icon name="eye" /> {t('post.done.view')}
          </Link>
          <Link className="btn btn-lg" to="/tin-cua-toi">
            <Icon name="list" /> {t('post.done.mine')}
          </Link>
          <button className="btn btn-lg" onClick={() => { setDone(null); setForm(emptyForm(user)); setErrors({}); }}>
            <Icon name="plus" /> {t('post.done.again')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap page narrow">
      <Crumbs items={[{ label: t('post.title') }]} />

      <div className="page-head">
        <h1>{t('post.title')}</h1>
        <p className="sub">{t('post.sub', { n: adDays })}</p>
      </div>

      <AdForm value={form} onChange={setForm} onSubmit={submit} busy={busy}
              submitLabel={t('post.submit')} errors={errors} />

      <div className="notice" style={{ marginTop: 16 }}>
        <Icon name="shield" />
        <div>
          <h4>{t('post.dontTitle')}</h4>
          <ul>
            <li>{t('post.dont1')}</li>
            <li>{t('post.dont2')}</li>
            <li>{t('post.dont3')}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Màn hình thay thế khi chưa đăng nhập mà vào trang đăng tin. */
export function MustSignIn({ to = '/dang-tin' }) {
  const { t } = useI18n();
  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <h1>{t('auth.mustSignIn')}</h1>
        <p className="sub">{t('auth.mustSignInSub')}</p>
      </div>

      <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 20 }}>
        <Link className="btn btn-primary btn-lg" to="/dang-nhap" state={{ from: to }}>
          <Icon name="lock" /> {t('auth.signInToPost')}
        </Link>
        <Link className="btn btn-lg" to="/mo-tai-khoan" state={{ from: to }}>
          <Icon name="user" /> {t('auth.signUpFree')}
        </Link>
      </div>

      <div className="notice info">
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
