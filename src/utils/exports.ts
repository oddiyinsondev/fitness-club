import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Sale } from '../types/fitness';
import { formatCurrency } from './analytics';

function pdfSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019\u02BC\u02BB]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-');
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number | boolean | null | undefined>[]
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportTableToPdf(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(`KHANFIT OS - ${title}`), 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafe(`${subtitle} | Sana: ${new Date().toLocaleString()}`), 14, 25);

  autoTable(doc, {
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((row) => row.map((cell) => pdfSafe(String(cell)))),
    startY: 31,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [0, 180, 166], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${filename}.pdf`);
}

async function loadLogoPngDataUrl(): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const tryLoad = (src: string) =>
    new Promise<{ dataUrl: string; width: number; height: number } | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const w = img.naturalWidth || 400;
          const h = img.naturalHeight || 160;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });

  return (await tryLoad('/khanfit-logo.webp')) ?? (await tryLoad('/khanfit-logo.jpg'));
}

export async function exportPosReceiptPdf(
  sale: Sale,
  customerName: string,
  staffName: string
): Promise<void> {
  const receiptHeight = Math.max(165, 95 + sale.items.length * 5);
  const doc = new jsPDF({ unit: 'mm', format: [80, receiptHeight] });
  const logo = await loadLogoPngDataUrl();

  doc.setFillColor(8, 12, 16);
  doc.rect(0, 0, 80, 24, 'F');

  if (logo) {
    const targetH = 14;
    const ratio = logo.height > 0 ? logo.width / logo.height : 2.5;
    const targetW = Math.min(58, targetH * ratio);
    doc.addImage(logo.dataUrl, 'PNG', (80 - targetW) / 2, 2.5, targetW, targetH);
  } else {
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text('KHAN FIT CLUB', 40, 11, { align: 'center' });
  }

  doc.setFontSize(7.5);
  doc.setTextColor(0, 223, 200);
  doc.text('RASMIY POS SAVDO CHEKI', 40, 20.5, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  let y = 30;
  doc.setFontSize(8);
  doc.text(pdfSafe(`Chek: ${sale.receiptNumber}`), 6, y);
  y += 4;
  doc.text(pdfSafe(`Sana: ${new Date(sale.timestamp).toLocaleString()}`), 6, y);
  y += 4;
  doc.text(pdfSafe(`Mijoz: ${customerName}`), 6, y);
  y += 4;
  doc.text(pdfSafe(`Kassir: ${staffName}`), 6, y);
  y += 4;
  doc.text(pdfSafe(`To'lov: ${sale.paymentMethod.toUpperCase()}`), 6, y);
  y += 3;
  doc.line(6, y, 74, y);
  y += 5;

  sale.items.forEach((item) => {
    doc.text(pdfSafe(`${item.productName.slice(0, 22)} x${item.quantity}`), 6, y);
    doc.text(pdfSafe(formatCurrency(item.lineTotal)), 74, y, { align: 'right' });
    y += 4.5;
  });

  y += 1;
  doc.line(6, y, 74, y);
  y += 5;
  doc.text('Jami:', 6, y);
  doc.text(pdfSafe(formatCurrency(sale.subtotal)), 74, y, { align: 'right' });
  y += 4;
  if (sale.discountAmount > 0) {
    doc.text(pdfSafe(`Chegirma (${sale.discountPercent}%):`), 6, y);
    doc.text(pdfSafe(`-${formatCurrency(sale.discountAmount)}`), 74, y, { align: 'right' });
    y += 4;
  }
  doc.setFontSize(10);
  doc.text("TO'LANDI:", 6, y);
  doc.text(pdfSafe(formatCurrency(sale.totalAmount)), 74, y, { align: 'right' });
  y += 8;
  doc.setFontSize(7.5);
  doc.text('Xaridingiz uchun rahmat! Soglom hayot!', 40, y, { align: 'center' });

  doc.save(`chek-${sale.receiptNumber}.pdf`);
}
