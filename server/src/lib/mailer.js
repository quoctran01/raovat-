import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, MAIL, APP_URL } from '../config.js';

/* ==========================================================================
   Gửi email. Có khai báo SMTP trong .env thì gửi thật qua nodemailer;
   chưa khai báo thì ghi ra data/emails.log và in ra màn hình, để lúc dựng
   trang vẫn thử được luồng quên mật khẩu mà không cần nhà cung cấp email.
   ========================================================================== */

const LOG_FILE = path.join(DATA_DIR, 'emails.log');
// Logo ở đầu thư. Phải là địa chỉ tuyệt đối mà máy chủ thư của người nhận tải
// được, nên lấy theo APP_URL (trên production là https://gocraovatviet.com).
const LOGO_URL = `${APP_URL}/email-logo.png`;
let transport = null;
let transportTried = false;

async function getTransport() {
  if (transportTried) return transport;
  transportTried = true;

  if (!MAIL.host || !MAIL.user) return null;
  try {
    const nodemailer = await import('nodemailer');
    const nm = nodemailer.default ?? nodemailer;
    transport = nm.createTransport({
      host: MAIL.host,
      port: MAIL.port,
      secure: MAIL.port === 465,
      auth: { user: MAIL.user, pass: MAIL.pass },
    });
    return transport;
  } catch (e) {
    console.error('[mail] Khong nap duoc nodemailer. Chay: npm install nodemailer');
    console.error('[mail]', e.message);
    return null;
  }
}

/**
 * @param {{to:string, subject:string, text:string, html?:string}} msg
 * @returns {Promise<{sent:boolean, reason?:string}>}
 */
export async function sendMail(msg) {
  const t = await getTransport();

  if (!t) {
    const entry =
      `\n===== ${new Date().toISOString()} =====\n` +
      `To: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n`;
    try {
      fs.appendFileSync(LOG_FILE, entry, 'utf8');
    } catch { /* khong ghi duoc thi thoi */ }
    console.log(entry);
    console.log('[mail] Chua khai bao SMTP trong .env nen email chi duoc ghi vao', LOG_FILE);
    return { sent: false, reason: 'no-smtp' };
  }

  try {
    await t.sendMail({ from: MAIL.from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html });
    console.log('[mail] Da gui:', msg.subject);
    return { sent: true };
  } catch (e) {
    console.error('[mail] Gui that bai cho', msg.to, '-', e.message);
    return { sent: false, reason: e.message };
  }
}

/* ------------------------------------------------------------------ *
 * Thư đặt lại mật khẩu, viết cả tiếng Việt lẫn tiếng Anh
 * ------------------------------------------------------------------ */
export function resetEmail({ to, name, token, minutes }) {
  const link = `${APP_URL}/dat-lai-mat-khau?token=${encodeURIComponent(token)}`;

  const text = [
    `Chào ${name},`,
    '',
    'Có người vừa xin đặt lại mật khẩu cho tài khoản Góc Rao Vặt Việt của bạn.',
    `Bấm vào đường dẫn dưới đây để đặt mật khẩu mới. Đường dẫn hết hạn sau ${minutes} phút và chỉ dùng được một lần.`,
    '',
    link,
    '',
    'Nếu không phải bạn xin, cứ bỏ qua thư này. Mật khẩu hiện tại vẫn giữ nguyên.',
    '',
    '— — —',
    '',
    `Hello ${name},`,
    '',
    'Someone asked to reset the password for your Goc Rao Vat Viet account.',
    `Open the link below to set a new password. It expires in ${minutes} minutes and works only once.`,
    '',
    link,
    '',
    'If this was not you, ignore this email. Your current password stays as it is.',
    '',
    'Góc Rao Vặt Việt',
  ].join('\n');

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141821">
  <div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e0e5ec;border-radius:16px;padding:28px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:18px"><tr>
      <td style="padding-right:10px"><img src="${LOGO_URL}" width="40" height="40" alt="" style="display:block;border-radius:9px"></td>
      <td style="font-size:19px;font-weight:700;color:#c2102c">Góc Rao Vặt Việt</td>
    </tr></table>

    <p style="margin:0 0 12px">Chào ${esc(name)},</p>
    <p style="margin:0 0 12px;color:#596377;line-height:1.6">
      Có người vừa xin đặt lại mật khẩu cho tài khoản của bạn. Bấm nút dưới đây để đặt mật khẩu mới.
      Đường dẫn hết hạn sau ${minutes} phút và chỉ dùng được một lần.
    </p>

    <p style="margin:22px 0">
      <a href="${esc(link)}" style="display:inline-block;background:#c2102c;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">
        Đặt mật khẩu mới · Set a new password
      </a>
    </p>

    <p style="margin:0 0 20px;color:#88909f;font-size:13px;word-break:break-all">${esc(link)}</p>

    <hr style="border:0;border-top:1px solid #e0e5ec;margin:22px 0">

    <p style="margin:0 0 12px">Hello ${esc(name)},</p>
    <p style="margin:0 0 12px;color:#596377;line-height:1.6">
      Someone asked to reset the password for your account. Use the button above to set a new one.
      The link expires in ${minutes} minutes and works only once.
    </p>
    <p style="margin:0;color:#596377;line-height:1.6">
      If this was not you, ignore this email — nothing changes.<br>
      Nếu không phải bạn xin, cứ bỏ qua thư này.
    </p>
  </div>
</body></html>`;

  return {
    to,
    subject: 'Đặt lại mật khẩu Góc Rao Vặt Việt · Reset your password',
    text,
    html,
  };
}

/* ------------------------------------------------------------------ *
 * Thư xác minh địa chỉ email, viết cả tiếng Việt lẫn tiếng Anh
 * ------------------------------------------------------------------ */
export function verifyEmailMessage({ to, name, token, hours }) {
  const link = `${APP_URL}/xac-minh-email?token=${encodeURIComponent(token)}`;

  const text = [
    `Chào ${name},`,
    '',
    'Cảm ơn bạn đã mở tài khoản trên Góc Rao Vặt Việt.',
    `Bấm vào đường dẫn dưới đây để xác minh địa chỉ email. Đường dẫn hết hạn sau ${hours} giờ.`,
    '',
    link,
    '',
    'Xác minh xong bạn mới đăng tin được. Chúng tôi làm vậy để trang bớt tin rác.',
    'Nếu không phải bạn mở tài khoản, cứ bỏ qua thư này.',
    '',
    '— — —',
    '',
    `Hello ${name},`,
    '',
    'Thanks for creating an account on Goc Rao Vat Viet.',
    `Open the link below to verify your email address. It expires in ${hours} hours.`,
    '',
    link,
    '',
    'Posting is enabled once your email is verified. This keeps junk off the board.',
    'If you did not sign up, ignore this email.',
    '',
    'Góc Rao Vặt Việt',
  ].join('\n');

  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141821">
  <div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e0e5ec;border-radius:16px;padding:28px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:18px"><tr>
      <td style="padding-right:10px"><img src="${LOGO_URL}" width="40" height="40" alt="" style="display:block;border-radius:9px"></td>
      <td style="font-size:19px;font-weight:700;color:#c2102c">Góc Rao Vặt Việt</td>
    </tr></table>

    <p style="margin:0 0 12px">Chào ${esc(name)},</p>
    <p style="margin:0 0 12px;color:#596377;line-height:1.6">
      Cảm ơn bạn đã mở tài khoản. Bấm nút dưới đây để xác minh địa chỉ email.
      Xác minh xong bạn mới đăng tin được. Đường dẫn hết hạn sau ${hours} giờ.
    </p>

    <p style="margin:22px 0">
      <a href="${esc(link)}" style="display:inline-block;background:#c2102c;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">
        Xác minh email · Verify my email
      </a>
    </p>

    <p style="margin:0 0 20px;color:#88909f;font-size:13px;word-break:break-all">${esc(link)}</p>

    <hr style="border:0;border-top:1px solid #e0e5ec;margin:22px 0">

    <p style="margin:0 0 12px">Hello ${esc(name)},</p>
    <p style="margin:0 0 12px;color:#596377;line-height:1.6">
      Thanks for signing up. Use the button above to verify your email address.
      Posting is enabled once it is verified. The link expires in ${hours} hours.
    </p>
    <p style="margin:0;color:#596377;line-height:1.6">
      If you did not sign up, ignore this email.<br>
      Nếu không phải bạn mở tài khoản, cứ bỏ qua thư này.
    </p>
  </div>
</body></html>`;

  return { to, subject: 'Xác minh email Góc Rao Vặt Việt · Verify your email', text, html };
}
