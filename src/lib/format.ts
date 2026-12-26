import { ReviewStatus, RiskLevel } from '../types/ews';

export function formatCurrencyTHB(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (compact) {
    if (Math.abs(value) >= 1_000_000) {
      return `฿${(value / 1_000_000).toFixed(2)}M`;
    }
    if (Math.abs(value) >= 1_000) {
      return `฿${(value / 1_000).toFixed(0)}K`;
    }
  }
  return `฿${Math.round(value).toLocaleString('th-TH')}`;
}

export function formatDateTimeTH(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    year: '2-digit',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTH(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('th-TH', {
    year: '2-digit',
    month: 'short',
    day: 'numeric',
  });
}

export function riskLevelLabelTH(level: RiskLevel | null): string {
  if (!level) return 'ข้อมูลไม่ถูกต้อง';
  switch (level) {
    case 'HIGH':
      return 'สูง (HIGH)';
    case 'MEDIUM':
      return 'ปานกลาง (MEDIUM)';
    case 'LOW':
      return 'ต่ำ (LOW)';
  }
}

export function riskLevelTextColor(level: RiskLevel | null): string {
  if (!level) return 'text-slate-600';
  switch (level) {
    case 'HIGH':
      return 'text-red-700';
    case 'MEDIUM':
      return 'text-amber-700';
    case 'LOW':
      return 'text-emerald-700';
  }
}

export function reviewStatusLabelTH(status: ReviewStatus): string {
  switch (status) {
    case 'PENDING':
      return 'รอตรวจสอบ';
    case 'CONFIRMED':
      return 'ยืนยันตามระบบ';
    case 'ADJUSTED':
      return 'ปรับระดับความเสี่ยง';
    case 'NOT_CONFIRMED':
      return 'ไม่ยืนยันสัญญาณ';
    case 'MORE_INFO_REQUIRED':
      return 'ขอข้อมูลเพิ่มเติม';
  }
}

export function reviewStatusColor(status: ReviewStatus): string {
  switch (status) {
    case 'PENDING':
      return 'text-slate-700';
    case 'CONFIRMED':
      return 'text-red-700';
    case 'ADJUSTED':
      return 'text-blue-700';
    case 'NOT_CONFIRMED':
      return 'text-emerald-700';
    case 'MORE_INFO_REQUIRED':
      return 'text-amber-700';
  }
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const bom = mimeType.includes('csv') ? '\uFEFF' : '';
  const blob = new Blob([bom + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
