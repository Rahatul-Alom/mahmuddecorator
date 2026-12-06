import { db, uid } from './db';

interface TemplateVars {
  customer_name?: string;
  booking_code?: string;
  service_title?: string;
  event_date?: string;
  venue?: string;
  business_phone?: string;
  invoice_number?: string;
  total_amount?: string;
  paid_amount?: string;
  due_amount?: string;
}

function interpolateTemplate(tpl: string, vars: TemplateVars): string {
  return tpl
    .replaceAll('{customer_name}', vars.customer_name ?? '')
    .replaceAll('{booking_code}', vars.booking_code ?? '')
    .replaceAll('{service_title}', vars.service_title ?? '')
    .replaceAll('{event_date}', vars.event_date ?? '')
    .replaceAll('{venue}', vars.venue ?? '')
    .replaceAll('{business_phone}', vars.business_phone ?? '+8801711000000')
    .replaceAll('{invoice_number}', vars.invoice_number ?? '')
    .replaceAll('{total_amount}', vars.total_amount ?? '')
    .replaceAll('{paid_amount}', vars.paid_amount ?? '')
    .replaceAll('{due_amount}', vars.due_amount ?? '');
}

export async function dispatchNotification(params: {
  bookingId: string | null;
  recipientPhone: string;
  recipientEmail?: string;
  eventKey: 'booking_submitted' | 'booking_confirmed' | 'booking_cancelled' | 'payment_recorded' | 'invoice_generated';
  vars: TemplateVars;
  idempotencySeed: string;
}): Promise<void> {
  const settings = db.prepare('SELECT primary_phone, sms_enabled, email_enabled FROM website_settings LIMIT 1').get() as
    | { primary_phone: string; sms_enabled: number; email_enabled: number }
    | undefined;
  const tpl = db.prepare('SELECT * FROM notification_templates WHERE event_key = ? AND is_active = 1 LIMIT 1').get(params.eventKey) as
    | { sms_template_bn: string; email_subject_bn: string; email_template_bn: string }
    | undefined;

  if (!tpl) return;

  const vars: TemplateVars = {
    ...params.vars,
    business_phone: params.vars.business_phone ?? settings?.primary_phone ?? '+8801711000000',
  };

  // SMS Dispatch with idempotency
  if (settings?.sms_enabled && params.recipientPhone) {
    const smsIdemKey = `sms:${params.eventKey}:${params.idempotencySeed}`;
    const existing = db.prepare('SELECT id FROM notification_logs WHERE idempotency_key = ?').get(smsIdemKey);
    if (!existing) {
      const messageBn = interpolateTemplate(tpl.sms_template_bn, vars);
      const result = await sendSmsViaGateway(params.recipientPhone, messageBn);
      db.prepare(`
        INSERT INTO notification_logs (id, booking_id, recipient, channel, event_key, message_bn, status, error_message, idempotency_key)
        VALUES (?, ?, ?, 'sms', ?, ?, ?, ?, ?)
      `).run(
        uid('nlog'),
        params.bookingId,
        params.recipientPhone,
        params.eventKey,
        messageBn,
        result.status,
        result.errorMessage,
        smsIdemKey
      );
    }
  }

  // Optional Email Dispatch via Resend
  if (settings?.email_enabled && params.recipientEmail) {
    const emailIdemKey = `email:${params.eventKey}:${params.idempotencySeed}`;
    const existing = db.prepare('SELECT id FROM notification_logs WHERE idempotency_key = ?').get(emailIdemKey);
    if (!existing) {
      const subject = interpolateTemplate(tpl.email_subject_bn, vars);
      const body = interpolateTemplate(tpl.email_template_bn, vars);
      const result = await sendEmailViaResend(params.recipientEmail, subject, body);
      db.prepare(`
        INSERT INTO notification_logs (id, booking_id, recipient, channel, event_key, message_bn, status, error_message, idempotency_key)
        VALUES (?, ?, ?, 'email', ?, ?, ?, ?, ?)
      `).run(
        uid('nlog'),
        params.bookingId,
        params.recipientEmail,
        params.eventKey,
        `${subject}\n${body}`,
        result.status,
        result.errorMessage,
        emailIdemKey
      );
    }
  }
}

export async function sendSmsViaGateway(
  phone: string,
  messageBn: string
): Promise<{ status: 'sent' | 'skipped_no_gateway' | 'failed'; errorMessage: string | null }> {
  const apiUrl = (process.env.SMS_PROVIDER_API_URL ?? '').trim();
  const apiKey = (process.env.SMS_PROVIDER_API_KEY ?? '').trim();
  const senderId = (process.env.SMS_SENDER_ID ?? 'MahmudSound').trim();

  if (!apiUrl || !apiKey) {
    return {
      status: 'skipped_no_gateway',
      errorMessage: 'এসএমএস গেটওয়ে এপিআই কনফিগার করা হয়নি (লোকাল লগে সংরক্ষিত)',
    };
  }

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        api_key: apiKey,
        senderid: senderId,
        number: phone,
        message: messageBn,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return {
        status: 'failed',
        errorMessage: `এসএমএস গেটওয়ে ত্রুটি (${response.status})`,
      };
    }
    return { status: 'sent', errorMessage: null };
  } catch (err) {
    return {
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'অজানা নেটওয়ার্ক ত্রুটি',
    };
  }
}

export async function sendEmailViaResend(
  toEmail: string,
  subject: string,
  textBody: string
): Promise<{ status: 'sent' | 'skipped_no_gateway' | 'failed'; errorMessage: string | null }> {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  const from = (process.env.EMAIL_FROM ?? 'noreply@mahmuddecorator.com').trim();
  if (!apiKey) {
    return {
      status: 'skipped_no_gateway',
      errorMessage: 'ইমেইল গেটওয়ে (Resend) এপিআই কী কনফিগার করা হয়নি',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject,
        text: textBody,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return {
        status: 'failed',
        errorMessage: `ইমেইল প্রেরণে ত্রুটি (${response.status})`,
      };
    }
    return { status: 'sent', errorMessage: null };
  } catch (err) {
    return {
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'ইমেইল নেটওয়ার্ক ত্রুটি',
    };
  }
}

export async function retryNotificationLog(logId: string): Promise<{ ok: boolean; status: string; error: string | null }> {
  const log = db.prepare('SELECT * FROM notification_logs WHERE id = ?').get(logId) as
    | { id: string; recipient: string; channel: string; message_bn: string; retry_count: number }
    | undefined;
  if (!log) throw new Error('নোটিফিকেশন লগ পাওয়া যায়নি');

  let result: { status: 'sent' | 'skipped_no_gateway' | 'failed'; errorMessage: string | null };
  if (log.channel === 'sms') {
    result = await sendSmsViaGateway(log.recipient, log.message_bn);
  } else if (log.channel === 'email') {
    const [subject, ...rest] = log.message_bn.split('\n');
    result = await sendEmailViaResend(log.recipient, subject || 'বিজ্ঞপ্তি', rest.join('\n'));
  } else {
    result = { status: 'sent', errorMessage: null };
  }

  db.prepare('UPDATE notification_logs SET status = ?, error_message = ?, retry_count = ? WHERE id = ?').run(
    result.status,
    result.errorMessage,
    log.retry_count + 1,
    log.id
  );
  return { ok: result.status === 'sent', status: result.status, error: result.errorMessage };
}
