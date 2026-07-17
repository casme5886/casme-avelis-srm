'use client';

/**
 * ✅ SENIOR REVIEW FIX: `xlsx` (~500KB+) endi STATIK import qilinmaydi.
 * Avval `import * as XLSX from 'xlsx'` modul darajasida edi — bu
 * `ExportButtons` ishlatilgan HAR BIR hisobot sahifasining client
 * bundle'iga xlsx'ni qo'shar edi, foydalanuvchi "Excel" tugmasini
 * bosmasa ham. Endi faqat `exportToExcel()` HAQIQATAN chaqirilganda
 * (`await import('xlsx')`) yuklanadi.
 */

/**
 * Har qanday obyektlar massivini CSV faylga aylantirib yuklab beradi.
 * Butunlay client-side ishlaydi — serverga qo'shimcha so'rov kerak emas.
 */
export function exportToCSV(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;

  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const value = row[h] ?? '';
          const stringValue = String(value).replace(/"/g, '""');
          return `"${stringValue}"`;
        })
        .join(',')
    ),
  ];

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${filename}.csv`);
}

export async function exportToExcel(
  filename: string,
  rows: Record<string, unknown>[],
  sheetName = 'Hisobot'
) {
  if (rows.length === 0) return;

  const XLSX = await import('xlsx');

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
