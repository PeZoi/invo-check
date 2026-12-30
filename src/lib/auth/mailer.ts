import nodemailer from 'nodemailer';
import { getRuntimeRateConfig } from '@/lib/config/public-config';
import { recordSecurityEventSafe } from '@/lib/config/security-log';
import { consumeRateLimit } from './rate-limit';

export interface SendAuthCodeEmailParams {
  userId: string;
  toEmail: string;
  username: string;
  code: string;
  purpose: 'verify_email' | 'reset_password';
}

export interface SendMailResult {
  sent: boolean;
  reason?: 'smtp_unconfigured' | 'rate_limited' | 'smtp_error';
}

function getGmailTransporter() {
  const user = process.env.GMAIL_SMTP_USER?.trim();
  const pass = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s+/g, '');
  if (!user || !pass) return null;

  return {
    from: `InvoCheck <${user}>`,
    transporter: nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
    }),
  };
}

/**
 * Gửi mã xác minh 6 số qua Gmail SMTP (cổng 465, TLS).
 * Giới hạn 5 thư/tài khoản/ngày và 450 thư/toàn hệ thống/ngày (Gmail thường ~500 thư/ngày).
 */
export async function sendAuthCodeEmail(
  params: SendAuthCodeEmailParams
): Promise<SendMailResult> {
  const smtp = getGmailTransporter();
  if (!smtp) {
    return { sent: false, reason: 'smtp_unconfigured' };
  }

  const rateConfig = await getRuntimeRateConfig();
  const hourBucket = new Date().toISOString().slice(0, 13);
  const dayKey = new Date().toISOString().slice(0, 10);
  const [userQuota, globalQuota] = await Promise.all([
    consumeRateLimit(
      `mail:user:${params.userId}:${hourBucket}`,
      rateConfig.maxAuthEmailsPerHour,
      3600
    ),
    consumeRateLimit(`mail:global:${dayKey}`, 450, 86400),
  ]);

  if (!userQuota.allowed || !globalQuota.allowed) {
    return { sent: false, reason: 'rate_limited' };
  }

  const isVerify = params.purpose === 'verify_email';
  const subject = isVerify
    ? `[InvoCheck] Mã xác minh email khôi phục: ${params.code}`
    : `[InvoCheck] Mã đặt lại mật khẩu: ${params.code}`;

  const heading = isVerify
    ? 'Xác minh email khôi phục tài khoản'
    : 'Yêu cầu đặt lại mật khẩu InvoCheck';

  const intro = isVerify
    ? `Bạn vừa thêm địa chỉ email này làm email khôi phục cho tài khoản <strong>${params.username}</strong> trên InvoCheck.`
    : `Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${params.username}</strong>.`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F6F4EE; padding:28px 16px; color:#14211C;">
      <div style="max-width:520px; margin:0 auto; background:#FFFDF8; border:1px solid #DCD8CC; border-radius:12px; padding:28px;">
        <div style="font-size:13px; font-weight:600; color:#0F5C45; letter-spacing:0.06em; text-transform:uppercase;">InvoCheck</div>
        <h1 style="font-size:20px; line-height:1.35; margin:8px 0 12px; color:#14211C;">${heading}</h1>
        <p style="font-size:14px; line-height:1.65; color:#55625B; margin:0 0 20px;">${intro}</p>
        <div style="background:#F6F4EE; border:1px dashed #0F5C45; border-radius:10px; padding:18px; text-align:center; margin-bottom:20px;">
          <div style="font-size:12px; color:#55625B; margin-bottom:6px;">Mã xác minh 6 chữ số (hết hạn sau 15 phút)</div>
          <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size:30px; font-weight:700; letter-spacing:0.25em; color:#14211C;">${params.code}</div>
        </div>
        <p style="font-size:13px; line-height:1.6; color:#55625B; margin:0;">
          Mã có hiệu lực trong 15 phút và tối đa 5 lần nhập sai. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua thư này.
        </p>
      </div>
    </div>
  `;

  const text = `${heading}\n\nTài khoản: ${params.username}\nMã xác minh của bạn: ${params.code}\nMã có hiệu lực trong 15 phút (tối đa 5 lần nhập sai).\nNếu bạn không yêu cầu, hãy bỏ qua email này.`;

  try {
    await smtp.transporter.sendMail({
      from: smtp.from,
      to: params.toEmail,
      subject,
      text,
      html,
    });
    void recordSecurityEventSafe('email_sent', params.username, {
      purpose: params.purpose,
      sent: true,
    });
    return { sent: true };
  } catch {
    void recordSecurityEventSafe('email_sent', params.username, {
      purpose: params.purpose,
      sent: false,
      reason: 'smtp_error',
    });
    return { sent: false, reason: 'smtp_error' };
  }
}
