import { Link } from 'react-router-dom';
import { Icon } from '../icons';
import { useMeta, usePrefs, useToast } from '../store';
import { useI18n, localeOf } from '../i18n';
import { fmtPrice, groupVars, timeAgo } from '../lib/format';

export function Price({ price, unit, className = '' }) {
  const { t } = useI18n();
  const p = fmtPrice(price, unit, t);
  return (
    <div className={`price ${p.cls} ${className}`}>
      {p.txt}
      {p.unit ? <span className="u"> {p.unit}</span> : null}
    </div>
  );
}

/**
 * Thẻ tin trong danh sách. Không hiện hình: danh sách để đọc cho nhanh,
 * hình chỉ xem ở trang chi tiết. Tin có hình thì chỉ đánh dấu bằng số hình.
 */
export function AdCard({ ad, mine = false }) {
  const { subById, groupOf } = useMeta();
  const { saved, toggleSaved } = usePrefs();
  const { t, tCat, tCity, lang } = useI18n();
  const { toast } = useToast();

  const group = groupOf(ad.cat);
  const isSaved = saved.has(ad.id);
  const nimg = ad.images?.length || 0;
  const place = [ad.area, tCity(ad.city)].filter(Boolean).join(', ') || t('card.nowhere');
  const excerpt = String(ad.descr || '').split('\n')[0];

  function onFav() {
    toggleSaved(ad.id);
    toast(isSaved ? t('saved.off') : t('saved.on'));
  }

  return (
    <article className="card" style={groupVars(group)}>
      <Link className="card-open" to={`/tin/${ad.id}`} aria-label={t('card.open', { title: ad.title })} />

      <button
        className={`fav${isSaved ? ' on' : ''}`}
        onClick={onFav}
        aria-pressed={isSaved}
        aria-label={isSaved ? t('card.unsave') : t('card.save')}
      >
        <Icon name="heart" />
      </button>

      <div className="card-body">
        <div className="card-cat">
          <Icon name={group?.icon || 'tag'} />
          {tCat(subById.get(ad.cat)?.sub)}
        </div>

        <h3>{ad.title}</h3>
        <Price price={ad.price} unit={ad.unit} />

        {excerpt && <p className="excerpt">{excerpt}</p>}

        {(mine || ad.featured || ad.price === 0 || ad.status === 'hidden' || ad.expired) && (
          <div className="badges">
            {mine && <span className="badge mine">{t('card.mine')}</span>}
            {ad.featured && <span className="badge hot">{t('card.featured')}</span>}
            {ad.price === 0 && <span className="badge free">{t('card.free')}</span>}
            {ad.status === 'hidden' && <span className="badge off">{t('card.hidden')}</span>}
            {ad.expired && <span className="badge off">{t('card.expired')}</span>}
          </div>
        )}

        <div className="card-meta">
          <span><Icon name="pin" /><span className="tx">{place}</span></span>
          <span><Icon name="clock" />{timeAgo(ad.createdAt, t, localeOf(lang))}</span>
          {nimg > 0 && (
            <span className="has-photo" title={t('card.photos', { n: nimg })}>
              <Icon name="camera" />{nimg}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function CardSkeleton() {
  return (
    <div className="skel" aria-hidden="true">
      <div className="sk-line short" />
      <div className="sk-line" />
      <div className="sk-line" />
      <div className="sk-line last short" />
    </div>
  );
}
