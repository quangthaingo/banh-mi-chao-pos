/**
 * Online Bill PDF Export & Print Module — 100% Be Vietnam Pro
 * - Hiển thị rõ Giờ vào (Check-in), Giờ thanh toán (Check-out), thời gian phục vụ
 * - Xuất file PDF tiếng Việt sắc nét + ảnh QR cố định của quán
 */

import { formatMoney } from './api.js';

function formatTimeVN(isoStr) {
  if (!isoStr) return '—';
  try {
    return new Date(isoStr).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  } catch (e) {
    return isoStr || '';
  }
}

function formatClockShort(isoStr) {
  if (!isoStr) return '—';
  try {
    return new Date(isoStr).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return '';
  }
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildPdfBlobFromJpeg(jpegDataUrl, imgWidthPx, imgHeightPx) {
  const base64 = jpegDataUrl.split(',')[1];
  const binaryStr = atob(base64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  const pageW = 260;
  const pageH = Math.max(240, Math.round((imgHeightPx / imgWidthPx) * pageW));

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLength = 0;

  const pushStr = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const startObj = (num) => {
    offsets[num] = byteLength;
    pushStr(`${num} 0 obj\n`);
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefPos = byteLength;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}

export async function renderBillCanvas(bill, config, paymentMethodOverride) {
  const width = 760;
  const pad = 44;
  const contentW = width - pad * 2;
  const [qrImg, logoImg] = await Promise.all([
    loadImageSafe(config.qr_image_url),
    loadImageSafe('assets/logo-27.png')
  ]);

  const items = bill.items || [];
  let estHeight = 440 + items.length * 64 + (logoImg ? 130 : 0);
  if (bill.note) estHeight += 72;
  if (qrImg) estHeight += 320;
  else estHeight += 90;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = estHeight;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, estHeight);

  ctx.fillStyle = '#4263EC';
  ctx.fillRect(0, 0, width, 12);

  let y = 44;

  if (logoImg) {
    const logoSize = 112;
    ctx.drawImage(logoImg, (width - logoSize) / 2, y, logoSize, logoSize);
    y += logoSize + 32;
  } else {
    y = 58;
  }

  ctx.fillStyle = '#20253B';
  ctx.font = '800 32px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(config.shop_name || 'Ốp La Chảo 27', width / 2, y);
  y += 30;

  ctx.fillStyle = '#52525B';
  ctx.font = '500 20px "Be Vietnam Pro", sans-serif';
  if (config.shop_address) {
    for (const ln of wrapLines(ctx, config.shop_address, contentW)) {
      ctx.fillText(ln, width / 2, y);
      y += 26;
    }
  }
  if (config.shop_phone) {
    ctx.fillText(`Hotline: ${config.shop_phone}`, width / 2, y);
    y += 30;
  }

  y += 8;
  ctx.fillStyle = '#18181B';
  ctx.font = '800 24px "Be Vietnam Pro", sans-serif';
  ctx.fillText('HÓA ĐƠN THANH TOÁN', width / 2, y);
  y += 26;

  const drawDashed = (yy) => {
    ctx.save();
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(pad, yy);
    ctx.lineTo(width - pad, yy);
    ctx.stroke();
    ctx.restore();
  };

  drawDashed(y);
  y += 32;

  ctx.textAlign = 'left';
  ctx.font = '600 20px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#52525B';
  ctx.fillText('Mã bill:', pad, y);
  ctx.fillStyle = '#18181B';
  ctx.font = '700 20px "Be Vietnam Pro", sans-serif';
  ctx.fillText(`${bill.id}  (STT #${String(bill.queueNo).padStart(2, '0')})`, pad + 110, y);
  y += 28;

  ctx.font = '600 20px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#52525B';
  ctx.fillText('Bàn / Khách:', pad, y);
  ctx.fillStyle = '#18181B';
  ctx.font = '700 20px "Be Vietnam Pro", sans-serif';
  ctx.fillText(bill.tableName || 'Khách lẻ', pad + 132, y);
  y += 28;

  ctx.font = '600 19px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#52525B';
  ctx.fillText('Giờ vào:', pad, y);
  ctx.fillStyle = '#18181B';
  ctx.fillText(formatTimeVN(bill.checkInAt || bill.createdAt), pad + 110, y);
  y += 26;

  if (bill.checkOutAt) {
    ctx.fillStyle = '#52525B';
    ctx.fillText('Giờ ra:', pad, y);
    ctx.fillStyle = '#18181B';
    const dur = bill.serviceDurationMin ? ` (${bill.serviceDurationMin} phút)` : '';
    ctx.fillText(`${formatClockShort(bill.checkOutAt)}${dur}`, pad + 110, y);
    y += 26;
  }

  drawDashed(y);
  y += 34;

  items.forEach((it) => {
    const qty = Number(it.qty) || 0;
    const price = Number(it.unitPrice) || 0;
    const eggSuffix = it.eggStyle ? ` (${it.eggStyle})` : '';
    const extraTag = it.isAddonOrder ? ' [+Thêm]' : '';

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = '700 21px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${qty}x ${it.name}${eggSuffix}${extraTag}`, pad, y);

    ctx.textAlign = 'right';
    ctx.font = '700 21px "Be Vietnam Pro", sans-serif';
    ctx.fillText(formatMoney(qty * price), width - pad, y);

    y += 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717A';
    ctx.font = '500 18px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${formatMoney(price)} × ${qty}`, pad + 26, y);
    y += 34;
  });

  if (bill.note) {
    ctx.fillStyle = '#92400E';
    ctx.font = '600 18px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'left';
    for (const ln of wrapLines(ctx, `Ghi chú: ${bill.note}`, contentW)) {
      ctx.fillText(ln, pad, y);
      y += 24;
    }
    y += 8;
  }

  drawDashed(y);
  y += 42;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181B';
  ctx.font = '800 26px "Be Vietnam Pro", sans-serif';
  ctx.fillText('TỔNG CỘNG', pad, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D9531E';
  ctx.font = '800 34px "Be Vietnam Pro", sans-serif';
  ctx.fillText(formatMoney(bill.total), width - pad, y);
  y += 34;

  const method = paymentMethodOverride || bill.paymentMethod;
  const methodText =
    method === 'qr'
      ? 'Chuyển khoản QR'
      : method === 'cash'
      ? 'Tiền mặt'
      : bill.paymentStatus === 'paid'
      ? 'Đã thanh toán'
      : 'Chưa thanh toán';

  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = '600 20px "Be Vietnam Pro", sans-serif';
  ctx.fillText(`Hình thức: ${methodText}`, pad, y);
  y += 34;

  if (qrImg) {
    drawDashed(y);
    y += 24;
    const qrSize = 230;
    ctx.drawImage(qrImg, (width - qrSize) / 2, y, qrSize, qrSize);
    y += qrSize + 28;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#52525B';
    ctx.font = '600 18px "Be Vietnam Pro", sans-serif';
    ctx.fillText(config.qr_note || 'Quét mã QR để thanh toán cho quán', width / 2, y);
    y += 34;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#71717A';
  ctx.font = '600 19px "Be Vietnam Pro", sans-serif';
  ctx.fillText('Cảm ơn quý khách & Hẹn gặp lại!', width / 2, y + 8);
  y += 48;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = y;
  finalCanvas.getContext('2d').drawImage(canvas, 0, 0);
  return finalCanvas;
}

export async function exportBillToPdf(bill, config, paymentMethodOverride) {
  const canvas = await renderBillCanvas(bill, config, paymentMethodOverride);
  const jpegUrl = canvas.toDataURL('image/jpeg', 0.94);
  const blob = buildPdfBlobFromJpeg(jpegUrl, canvas.width, canvas.height);

  const fileName = `Bill-${bill.id}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}

export function printBillReceipt(bill, config, paymentMethodOverride) {
  const area = document.getElementById('printReceiptArea');
  if (!area) return;

  const method = paymentMethodOverride || bill.paymentMethod;
  const methodLabel =
    method === 'qr' ? 'Chuyển khoản QR' : method === 'cash' ? 'Tiền mặt' : 'Chưa thanh toán';

  const itemsHtml = (bill.items || [])
    .map((it) => {
      const egg = it.eggStyle ? ` <span style="font-size:11px;">(${it.eggStyle})</span>` : '';
      const addTag = it.isAddonOrder ? ` <span style="font-size:10px;">[+Thêm]</span>` : '';
      return `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div><strong>${it.qty}x ${it.name}</strong>${egg}${addTag}</div>
          <div style="font-weight:700;font-variant-numeric:tabular-nums;">${formatMoney(it.qty * it.unitPrice)}</div>
        </div>
      `;
    })
    .join('');

  const qrHtml = config.qr_image_url
    ? `
      <div style="text-align:center;margin-top:12px;padding-top:10px;border-top:1px dashed #999;">
        <img src="${config.qr_image_url}" alt="QR quán" style="width:170px;height:170px;object-fit:contain;" />
        <div style="font-size:11px;margin-top:4px;">${config.qr_note || 'Quét mã QR thanh toán'}</div>
      </div>
    `
    : '';

  area.innerHTML = `
    <div style="text-align:center;margin-bottom:10px;font-family:'Be Vietnam Pro',sans-serif;">
      <img src="assets/logo-27.png" alt="Ốp La Chảo 27" style="width:68px;height:68px;border-radius:50%;margin-bottom:6px;" />
      <div style="font-size:18px;font-weight:800;">${config.shop_name || 'Ốp La Chảo 27'}</div>
      ${config.shop_address ? `<div style="font-size:11px;">${config.shop_address}</div>` : ''}
      ${config.shop_phone ? `<div style="font-size:11px;">SĐT: ${config.shop_phone}</div>` : ''}
      <div style="font-size:14px;font-weight:800;margin-top:8px;">HÓA ĐƠN THANH TOÁN</div>
    </div>
    <div style="border-top:1px dashed #999;border-bottom:1px dashed #999;padding:8px 0;margin-bottom:10px;font-size:12px;">
      <div>Mã bill: <strong>${bill.id}</strong> (STT #${String(bill.queueNo).padStart(2, '0')})</div>
      <div>Bàn / Khách: <strong>${bill.tableName}</strong></div>
      <div>Giờ vào: ${formatTimeVN(bill.checkInAt || bill.createdAt)}</div>
      ${bill.checkOutAt ? `<div>Giờ ra: ${formatClockShort(bill.checkOutAt)} (${bill.serviceDurationMin || 1} phút)</div>` : ''}
    </div>
    <div style="margin-bottom:10px;">${itemsHtml}</div>
    ${bill.note ? `<div style="font-size:12px;margin-bottom:8px;"><em>Ghi chú: ${bill.note}</em></div>` : ''}
    <div style="border-top:1px dashed #999;padding-top:8px;display:flex;justify-content:space-between;font-size:16px;font-weight:800;">
      <span>TỔNG CỘNG</span>
      <span style="font-variant-numeric:tabular-nums;">${formatMoney(bill.total)}</span>
    </div>
    <div style="font-size:12px;margin-top:4px;">Thanh toán: <strong>${methodLabel}</strong></div>
    ${qrHtml}
    <div style="text-align:center;font-size:11px;margin-top:14px;">Cảm ơn quý khách &amp; Hẹn gặp lại!</div>
  `;

  window.print();
}
