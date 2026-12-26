import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { ImportBatch, ValidationRowResult } from '../types/ews';
import { CSV_TEMPLATE_HEADER, SAMPLE_TEST_CSV } from '../lib/mockData';
import { parseCsvText, validateImportRows, REQUIRED_COLUMNS } from '../lib/riskEngine';
import { downloadTextFile, escapeCsvCell, formatDateTimeTH, riskLevelTextColor } from '../lib/format';

interface DataImportViewProps {
  existingCodes: Set<string>;
  importBatches: ImportBatch[];
  onCommitImport: (filename: string, validRows: ValidationRowResult[], invalidRows: ValidationRowResult[]) => void;
}

export const DataImportView: React.FC<DataImportViewProps> = ({
  existingCodes,
  importBatches,
  onCommitImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filename, setFilename] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [results, setResults] = useState<ValidationRowResult[] | null>(null);
  const [committedMessage, setCommittedMessage] = useState<string>('');

  const missingHeaders = useMemo(() => {
    if (headers.length === 0) return [];
    return REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  }, [headers]);

  const summary = useMemo(() => {
    if (!results) return null;
    const valid = results.filter((r) => r.status === 'VALID');
    const invalid = results.filter((r) => r.status === 'INVALID');
    const passRate = results.length > 0 ? (valid.length / results.length) * 100 : 0;
    return { total: results.length, valid, invalid, passRate };
  }, [results]);

  const processCsv = (name: string, content: string) => {
    setCommittedMessage('');
    const parsed = parseCsvText(content);
    setFilename(name);
    setHeaders(parsed.headers);
    const validated = validateImportRows(parsed.rows, existingCodes);
    setResults(validated);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      processCsv(file.name, String(reader.result ?? ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDownloadErrors = () => {
    if (!summary || summary.invalid.length === 0) return;
    const lines = [
      'row_number,debtor_code,debtor_name,validation_errors',
      ...summary.invalid.map((row) =>
        [
          row.row_number,
          escapeCsvCell(row.raw.debtor_code),
          escapeCsvCell(row.raw.debtor_name),
          escapeCsvCell(row.errors.join(' | ')),
        ].join(',')
      ),
    ];
    downloadTextFile(`import_errors_${filename || 'batch'}.csv`, lines.join('\n'));
  };

  const handleCommit = () => {
    if (!summary || summary.valid.length === 0) return;
    onCommitImport(filename || 'uploaded_batch.csv', summary.valid, summary.invalid);
    setCommittedMessage(
      `บันทึกข้อมูลที่ผ่านการตรวจสอบจำนวน ${summary.valid.length} รายการเข้าสู่ Risk Engine เรียบร้อยแล้ว (แยกออก ${summary.invalid.length} รายการที่ไม่ผ่าน)`
    );
    setResults(null);
    setFilename('');
    setHeaders([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Data Import & Validation · พิมพ์เขียวข้อ 6 และ 9
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            นำเข้าและตรวจสอบคุณภาพข้อมูลลูกหนี้ (CSV)
          </h1>
        </div>
        <button
          onClick={() => downloadTextFile('factoring_ews_template_v1.csv', CSV_TEMPLATE_HEADER)}
          className="inline-flex items-center gap-2 self-start whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 sm:self-auto"
        >
          <Download className="h-4 w-4 text-slate-500" />
          <span>ดาวน์โหลดแม่แบบ CSV</span>
        </button>
      </div>

      {/* Upload Box */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-400" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">
          อัปโหลดไฟล์ CSV ตาม Data Dictionary V1.0
        </h2>
        <p className="mx-auto mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
          ระบบจะตรวจสอบความครบถ้วนของคอลัมน์ รูปแบบวันที่ (YYYY-MM-DD) ค่าติดลบ จำนวนเต็ม และข้อมูลซ้ำก่อนส่งเข้าคำนวณ Risk Score รายการที่ผิดพลาดจะถูกแยกออกเป็น DATA_INVALID และไม่คำนวณเป็นคะแนน 0
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            <span>เลือกไฟล์ CSV</span>
          </button>
          <button
            onClick={() => processCsv('sample_mixed_validation_batch.csv', SAMPLE_TEST_CSV)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <span>โหลดชุดทดสอบ (5 แถว: ผ่าน 3 / ไม่ผ่าน 2)</span>
          </button>
        </div>
      </div>

      {committedMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{committedMessage}</span>
        </div>
      )}

      {/* Validation Preview */}
      {summary && results && (
        <div className="space-y-4">
          {missingHeaders.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900">
              คำเตือน: ไม่พบคอลัมน์ตาม Data Dictionary ต่อไปนี้ —{' '}
              <span className="font-mono font-medium">{missingHeaders.join(', ')}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">ไฟล์นำเข้า</div>
              <div className="mt-1 truncate text-sm font-semibold text-slate-900" title={filename}>
                {filename}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">ทั้งหมด {summary.total} แถว</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">ผ่าน Validation</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {summary.valid.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">ไม่ผ่าน Validation</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-700">
                {summary.invalid.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Data Quality Pass Rate</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary.passRate.toFixed(1)}%
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">เป้าหมายทดลอง ≥ 98%</div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-semibold text-slate-900">ผลการตรวจสอบรายแถว</h3>
              <div className="flex flex-wrap items-center gap-2">
                {summary.invalid.length > 0 && (
                  <button
                    onClick={handleDownloadErrors}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>ดาวน์โหลดข้อผิดพลาด CSV</span>
                  </button>
                )}
                <button
                  onClick={handleCommit}
                  disabled={summary.valid.length === 0}
                  className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  นำเข้ารายการที่ผ่าน ({summary.valid.length} ราย) เข้าสู่ Risk Engine
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="px-4 py-2.5">แถว</th>
                    <th className="px-3 py-2.5">รหัส / ชื่อลูกหนี้</th>
                    <th className="px-3 py-2.5">ผลตรวจสอบ</th>
                    <th className="px-3 py-2.5 text-right">DPD</th>
                    <th className="px-3 py-2.5 text-right">คะแนนเบื้องต้น</th>
                    <th className="px-4 py-2.5">รายละเอียด / สาเหตุข้อผิดพลาด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((r) => (
                    <tr key={r.row_number} className={r.status === 'INVALID' ? 'bg-red-50/40' : ''}>
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-500">
                        #{r.row_number}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">
                          {r.raw.debtor_name || <span className="italic text-red-700">(ชื่อว่าง)</span>}
                        </div>
                        <div className="font-mono text-xs text-slate-500">{r.raw.debtor_code || '(รหัสว่าง)'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs font-medium">
                        {r.status === 'VALID' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> VALID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700">
                            <XCircle className="h-3.5 w-3.5" /> DATA_INVALID
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {r.raw.dpd || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {r.assessment ? (
                          <span className={`font-semibold ${riskLevelTextColor(r.assessment.risk_level)}`}>
                            {r.assessment.risk_score} · {r.assessment.risk_level}
                            {r.assessment.urgent_review ? ' (Urgent)' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">ไม่คำนวณ</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {r.status === 'INVALID'
                          ? r.errors.join(' · ')
                          : r.assessment?.alert_reasons.map((a) => a.condition_label).join(' · ') || 'ไม่พบปัจจัยเสี่ยง'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Import Batch History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">ประวัติการนำเข้าข้อมูล (Import Batches)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-5 py-2.5">Batch ID / ไฟล์</th>
                <th className="px-3 py-2.5">ผู้นำเข้า</th>
                <th className="px-3 py-2.5 text-right">ทั้งหมด</th>
                <th className="px-3 py-2.5 text-right">ผ่าน</th>
                <th className="px-3 py-2.5 text-right">ไม่ผ่าน</th>
                <th className="px-3 py-2.5 text-right">Pass Rate</th>
                <th className="px-5 py-2.5 text-right">วันเวลา</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {importBatches.map((b) => (
                <tr key={b.batch_id}>
                  <td className="px-5 py-2.5">
                    <div className="font-medium text-slate-900">{b.filename}</div>
                    <div className="font-mono text-xs text-slate-500">{b.batch_id}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">{b.uploaded_by}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">{b.total_rows}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">{b.valid_rows}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-red-700">{b.invalid_rows}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">{b.pass_rate.toFixed(1)}%</td>
                  <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
                    {formatDateTimeTH(b.uploaded_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
