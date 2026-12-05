import fs from 'node:fs';
import path from 'node:path';
import {
  formatBDT,
  formatBengaliDate,
  formatBengaliDateRange,
  formatBengaliTime12h,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  PAYMENT_TYPE_LABELS,
  toBengaliDigits,
} from '../src/utils/bengali';
import type { Invoice, Payment, WebsiteSettings } from '../src/types';

function resolveBengaliFont(bold = false): string | null {
  const candidates = bold
    ? [
        path.resolve(process.cwd(), 'public/fonts/NotoSansBengali-Bold.ttf'),
        path.resolve(process.cwd(), 'dist/fonts/NotoSansBengali-Bold.ttf'),
        '/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf',
      ]
    : [
        path.resolve(process.cwd(), 'public/fonts/NotoSansBengali-Regular.ttf'),
        path.resolve(process.cwd(), 'dist/fonts/NotoSansBengali-Regular.ttf'),
        '/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf',
      ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function generateInvoicePdfBuffer(params: {
  invoice: Invoice;
  payments: Payment[];
  settings: WebsiteSettings;
}): Promise<Buffer> {
  const pdfkitMod = (await import('pdfkit')) as { default?: new (opts?: Record<string, unknown>) => any };
  const PDFDocument = (pdfkitMod.default ?? pdfkitMod) as new (opts?: Record<string, unknown>) => any;
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 42 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const regularFont = resolveBengaliFont(false);
      const boldFont = resolveBengaliFont(true) ?? regularFont;
      if (regularFont) doc.registerFont('BnRegular', regularFont);
      if (boldFont) doc.registerFont('BnBold', boldFont);

      const useRegular = regularFont ? 'BnRegular' : 'Helvetica';
      const useBold = boldFont ? 'BnBold' : 'Helvetica-Bold';

      const { invoice, payments, settings } = params;

      // Brand header banner
      doc.rect(42, 42, 511, 86).fill('#1F1930');
      doc.fillColor('#FF8FD0').font(useBold).fontSize(19).text(settings.business_name_bn, 58, 56);
      doc.fillColor('#E9D5FF').font(useRegular).fontSize(10).text(settings.address_bn, 58, 84);
      doc.fillColor('#FFFFFF').font(useRegular).fontSize(9.5).text(
        `মোবাইল: ${toBengaliDigits(settings.primary_phone)}   |   ইমেইল: ${settings.email}`,
        58,
        102
      );

      // Invoice badge on right
      doc.fillColor('#FFFFFF').font(useBold).fontSize(14).text('ইনভয়েস', 430, 58, { width: 108, align: 'right' });
      doc.fillColor('#F7B6DC').font(useRegular).fontSize(10).text(invoice.invoice_number, 400, 80, { width: 138, align: 'right' });
      doc.fillColor('#D8B4FE').font(useRegular).fontSize(9).text(
        `তারিখ: ${formatBengaliDate(invoice.issued_at)}`,
        400,
        98,
        { width: 138, align: 'right' }
      );

      // Customer & Event Info Grid
      let y = 148;
      doc.roundedRect(42, y, 248, 96, 6).strokeColor('#E5E7EB').lineWidth(1).stroke();
      doc.fillColor('#7C3AED').font(useBold).fontSize(11).text('গ্রাহকের তথ্য', 54, y + 10);
      doc.fillColor('#1F1930').font(useBold).fontSize(10.5).text(invoice.customer_name, 54, y + 30);
      doc.fillColor('#4B5563').font(useRegular).fontSize(9.5)
        .text(`মোবাইল: ${toBengaliDigits(invoice.customer_phone)}`, 54, y + 48)
        .text(`ঠিকানা: ${invoice.customer_address || 'উল্লেখ নেই'}`, 54, y + 64, { width: 224 });

      doc.roundedRect(305, y, 248, 96, 6).strokeColor('#E5E7EB').lineWidth(1).stroke();
      doc.fillColor('#7C3AED').font(useBold).fontSize(11).text('বুকিং ও ইভেন্টের তথ্য', 317, y + 10);
      doc.fillColor('#1F1930').font(useRegular).fontSize(9.5)
        .text(`বুকিং আইডি: ${invoice.booking_code}`, 317, y + 30)
        .text(`ইভেন্টের তারিখ: ${formatBengaliDateRange(invoice.event_date, invoice.end_date)}`, 317, y + 46, { width: 224 })
        .text(`সময়: ${invoice.event_time}`, 317, y + 66)
        .text(`ভেন্যু: ${invoice.venue}`, 317, y + 81, { width: 224 });

      // Charges Table
      y = 266;
      doc.rect(42, y, 511, 28).fill('#FFF1F8');
      doc.fillColor('#1F1930').font(useBold).fontSize(10)
        .text('বিবরণ', 54, y + 8)
        .text('পরিমাণ (টাকা)', 410, y + 8, { width: 130, align: 'right' });

      y += 34;
      const rows = [
        { label: `মূল সার্ভিস: ${invoice.service_title_bn} (${invoice.package_name_bn || 'কাস্টম'})`, val: formatBDT(invoice.service_price) },
        { label: 'অতিরিক্ত চার্জ / ইকুইপমেন্ট ও লজিস্টিকস', val: formatBDT(invoice.additional_charges) },
        { label: 'বিশেষ ছাড় (ডিসকাউন্ট)', val: `- ${formatBDT(invoice.discount)}` },
      ];
      for (const row of rows) {
        doc.fillColor('#1F1930').font(useRegular).fontSize(10)
          .text(row.label, 54, y, { width: 340 })
          .text(row.val, 410, y, { width: 130, align: 'right' });
        y += 24;
        doc.moveTo(42, y - 4).lineTo(553, y - 4).strokeColor('#F3F4F6').stroke();
      }

      // Totals Summary
      y += 10;
      doc.roundedRect(305, y, 248, 108, 6).fill('#F8F7FA');
      const statusBn = PAYMENT_STATUS_META[invoice.payment_status]?.label ?? invoice.payment_status;
      doc.fillColor('#1F1930').font(useBold).fontSize(10.5)
        .text('মোট বিল:', 318, y + 12)
        .text(formatBDT(invoice.total_amount), 420, y + 12, { width: 120, align: 'right' });
      doc.fillColor('#059669').font(useRegular).fontSize(10)
        .text('পরিশোধিত:', 318, y + 34)
        .text(formatBDT(invoice.paid_amount), 420, y + 34, { width: 120, align: 'right' });
      doc.fillColor('#DC2626').font(useBold).fontSize(11)
        .text('বকেয়া পরিমাণ:', 318, y + 56)
        .text(formatBDT(invoice.due_amount), 420, y + 56, { width: 120, align: 'right' });
      doc.fillColor('#7C3AED').font(useBold).fontSize(10)
        .text(`পেমেন্ট অবস্থা: ${statusBn}`, 318, y + 80);

      // Payment History Table
      y += 130;
      if (payments.length > 0) {
        doc.fillColor('#1F1930').font(useBold).fontSize(11).text('পেমেন্টের বিবরণী', 42, y);
        y += 18;
        doc.rect(42, y, 511, 24).fill('#F3E8FF');
        doc.fillColor('#1F1930').font(useBold).fontSize(9)
          .text('তারিখ', 52, y + 7)
          .text('ধরন', 155, y + 7)
          .text('মাধ্যম', 255, y + 7)
          .text('রেফারেন্স', 355, y + 7)
          .text('টাকা', 460, y + 7, { width: 82, align: 'right' });
        y += 28;
        for (const p of payments) {
          doc.fillColor('#374151').font(useRegular).fontSize(9)
            .text(formatBengaliDate(p.paid_at), 52, y)
            .text(PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type, 155, y)
            .text(PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method, 255, y)
            .text(p.reference || '—', 355, y)
            .text(formatBDT(p.amount), 460, y, { width: 82, align: 'right' });
          y += 20;
        }
      }

      // Footer note
      doc.fillColor('#6B7280').font(useRegular).fontSize(9).text(
        'ধন্যবাদ! যেকোনো প্রয়োজনে যোগাযোগ করুন — ' + settings.business_name_bn,
        42,
        755,
        { width: 511, align: 'center' }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
