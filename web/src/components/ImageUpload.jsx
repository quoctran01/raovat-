import { useRef, useState } from 'react';
import { Icon } from '../icons';
import { api } from '../api';
import { useToast } from '../store';
import { useI18n } from '../i18n';
import { apiMessage } from '../lib/format';
import { thuNhoNhieuHinh } from '../lib/anh';

/**
 * Mức chặn hình thô, trước khi thu nhỏ.
 *
 * Để rộng tay vì hình sẽ được thu nhỏ ngay sau đó. Mức này chỉ để chặn tệp
 * lớn bất thường, tránh việc giải mã nó làm treo máy người dùng.
 */
const MAX_BYTES = 24 * 1024 * 1024;

/**
 * Chọn hình, thu nhỏ, tải lên kho hình rồi trả về danh sách đường dẫn.
 * images: mảng đường dẫn đã tải lên (địa chỉ đầy đủ của kho hình)
 */
export function ImageUpload({ images, setImages, max = 4 }) {
  const fileRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(0);
  const { toast } = useToast();
  const { t } = useI18n();

  async function handleFiles(fileList) {
    const picked = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!picked.length) return;

    const room = max - images.length - busy;
    if (room <= 0) {
      toast(t('upload.max', { n: max }), 'bad');
      return;
    }

    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    for (const f of tooBig) toast(t('upload.tooBig', { name: f.name }), 'bad');

    const ok = picked.filter((f) => f.size <= MAX_BYTES).slice(0, room);
    if (picked.length - tooBig.length > room) toast(t('upload.room', { n: room }), 'bad');
    if (!ok.length) return;

    setBusy((n) => n + ok.length);
    let conLai = ok.length;
    try {
      const nho = await thuNhoNhieuHinh(ok);

      // Gửi từng hình một, không gộp cả bốn vào một yêu cầu. Vercel chỉ cho
      // thân yêu cầu tối đa 4,5 MB tính cả gói, nên gộp lại là có lúc vượt —
      // mà lúc đó cả bốn hình cùng thất bại, kể cả hình vốn không có vấn đề.
      let daCo = images;
      for (const tep of nho) {
        const { urls } = await api.uploadImages([tep]);
        daCo = [...daCo, ...urls].slice(0, max);
        setImages(daCo);                      // hiện dần, không chờ đủ bộ
        conLai -= 1;
        setBusy((n) => Math.max(0, n - 1));
      }
    } catch (e) {
      toast(apiMessage(e, t), 'bad');
    } finally {
      // Chỉ trừ đi phần của chính lượt này. Đặt thẳng về 0 thì một lượt chọn
      // khác đang chạy song song sẽ bị mất số đếm và ô "đang tải" biến mất
      // trong khi hình vẫn đang gửi.
      if (conLai > 0) setBusy((n) => Math.max(0, n - conLai));
    }
  }

  return (
    <div>
      <div
        className={`dropzone${drag ? ' drag' : ''}`}
        tabIndex={0}
        role="button"
        aria-label={t('upload.label')}
        onClick={() => fileRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); }
        }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
      >
        <Icon name="camera" />
        <b>{t('upload.pick')}</b>
        <small>{t('upload.hint', { n: max })}</small>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }}
      />

      {(images.length > 0 || busy > 0) && (
        <div className="previews">
          {images.map((src, i) => (
            <div className="prev" key={src}>
              <img src={src} alt={t('upload.remove', { n: i + 1 })} />
              <button
                type="button"
                onClick={() => setImages(images.filter((x) => x !== src))}
                aria-label={t('upload.remove', { n: i + 1 })}
              >
                <Icon name="x" />
              </button>
            </div>
          ))}
          {Array.from({ length: busy }).map((_, i) => (
            <div className="prev loading sk-pulse" key={`b${i}`}>{t('upload.loading')}</div>
          ))}
        </div>
      )}
    </div>
  );
}
