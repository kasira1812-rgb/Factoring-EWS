import React, { useState } from 'react';
import { CheckCircle2, Play, Square, CheckSquare, XCircle } from 'lucide-react';
import { RiskRuleTestCase } from '../types/ews';
import { RULE_VERSION, runBlueprintMinimumTestCases } from '../lib/riskEngine';

const APPENDIX_B_ITEMS = [
  'ยืนยันนิยาม DPD และวันที่อ้างอิง (Data Cutoff / Due Date) ตามเกณฑ์องค์กร',
  'ยืนยันนิยาม Cash Inflow และ Debt Payment ให้ใช้ช่วงเวลาและหน่วยเดียวกัน',
  'ระบุแหล่งข้อมูลหลักและ Data Owner ของแต่ละ Field ใน Data Dictionary',
  'ขออนุมัติสูตร Risk Score, Weight, Threshold และ Urgent Trigger จาก Credit Risk',
  'กำหนดนโยบายจัดการข้อมูลผิดพลาดและการนำเข้าซ้ำ (Idempotency / Upsert Rule)',
  'ยืนยันสถานะ Officer Review และสิทธิ์การปรับผล (Maker-Checker / Supervisor)',
  'ออกแบบ Authentication / RBAC และ Audit Log ก่อนเปิดใช้กับผู้ใช้จริง',
  'ประเมินค่าใช้จ่ายและข้อจำกัด Cloud Hosting (Vercel, Railway, n8n Cloud)',
  'ขออนุมัตินโยบายข้อมูล IT Security, PDPA และ Cloud Vendor Risk ก่อนใช้ข้อมูลจริง',
];

const STACK_COMPARISON = [
  {
    layer: 'Frontend',
    blueprint: 'Next.js + TypeScript + Tailwind CSS (Vercel)',
    assessment: 'เหมาะสมสำหรับทีมที่ต้องการ SSR/App Router แต่ Prototype ภายในอาจเริ่มด้วย React SPA เพื่อลดความซับซ้อน',
    note: 'ผ่าน — ปรับได้ตามทักษะทีม',
  },
  {
    layer: 'Backend API',
    blueprint: 'Python FastAPI (Railway)',
    assessment: 'จุดแข็งคือพร้อมต่อยอด Pandas/openpyxl และโมเดล ML (V3.0) ในภาษาเดียว และเป็น Single Source of Truth สำหรับ Risk Engine',
    note: 'แนะนำสูง',
  },
  {
    layer: 'Database',
    blueprint: 'Railway PostgreSQL (6 ตาราง + JSONB + UUID)',
    assessment: 'ออกแบบ Schema ดีมาก แยกประวัติ Assessment ไม่เขียนทับ และเก็บ alert_reasons เป็น JSONB ควรเพิ่ม Unique Constraint (debtor_id, data_date)',
    note: 'ผ่าน — ควรเพิ่ม Constraint',
  },
  {
    layer: 'Automation',
    blueprint: 'n8n Cloud (Google Sheets / Schedule / Notify)',
    assessment: 'ถูกต้องที่ให้ n8n ทำเพียง orchestration/notification และไม่ใส่สูตร Risk Scoring ซ้ำ เพื่อกัน Logic แตกต่างกัน 2 ที่',
    note: 'ผ่าน — เริ่มเฟส V1.1',
  },
  {
    layer: 'Auth & Security',
    blueprint: 'ยังไม่ระบุสมบูรณ์ใน V1.0',
    assessment: 'ความเสี่ยงสำคัญก่อนขึ้น Pilot: ควรเพิ่ม Authentication, RBAC (4 บทบาท), Private Networking, File Size Limit และ Rate Limit',
    note: 'ต้องเติมก่อน Pilot',
  },
];

const KEY_FINDINGS = [
  {
    severity: 'ควรแก้ไข',
    title: 'เพดานคะแนนสูงสุดตามสูตรจริงเท่ากับ 95 (ไม่ใช่ 100)',
    detail:
      'ผลรวมน้ำหนักสูงสุดในข้อ 8 คือ DPD >60 (+50) + Late ≥2 (+10) + CF <1.0 (+25) + Growth >20% (+10) = 95 คะแนน ควรปรับ Threshold หรือเพิ่มปัจจัยอีก 5 คะแนน เช่น Credit Limit Utilization เพื่อไม่ให้สเกล 0–100 คลาดเคลื่อน',
  },
  {
    severity: 'ควรปรับปรุง',
    title: 'มี Field ใน Data Dictionary ที่ยังไม่ถูกนำไปคำนวณ',
    detail:
      'credit_limit และ monthly_income ถูกบังคับนำเข้าแต่ยังไม่มีกฎใช้งานใน Risk Engine V1.0 แนะนำให้ใช้คำนวณ Utilization Rate (outstanding / credit_limit) และ Debt-to-Income เพื่อลด Blind Spot',
  },
  {
    severity: 'สำคัญมาก',
    title: 'ความเสี่ยงเฉพาะของธุรกิจ Factoring ยังไม่ครอบคลุมฝั่ง Buyer/Payer',
    detail:
      'พิมพ์เขียวข้อ 6.1 และ 12.1 ระบุถูกต้องว่าต้องเพิ่ม Invoice-level, Buyer/Payer History, Aging Bucket, Dilution และ Buyer Concentration ในรุ่นถัดไป มิฉะนั้นจะจับความเสี่ยงกรณีลูกค้าดีแต่ Buyer เบี้ยวหนี้ไม่ได้',
  },
  {
    severity: 'ควรระวัง',
    title: 'ไม่ควรเชื่อค่า DPD จากไฟล์นำเข้าโดยไม่ตรวจทานจาก Due Date จริง',
    detail:
      'ในระดับ Pilot/Production ระบบควรคำนวณ DPD ฝั่ง Backend จาก Invoice Due Date และ Paid Date ตามปฏิทินทำการองค์กร เพื่อลด Human Error จากไฟล์ Excel/CSV ต้นทาง',
  },
  {
    severity: 'ควรระวัง',
    title: 'KPI Recall / Precision ต้องใช้ Ground Truth จากผลลัพธ์จริงในอนาคต',
    detail:
      'ห้ามนำระดับคะแนนของระบบเองมาเป็นตัววัด Recall ≥ 85% หรือ Precision ≥ 80% ตามที่ระบุในข้อ 13.1 ต้องนิยาม Default/NPL และ Prediction Horizon (เช่น 90 วันถัดไป) ให้ชัดเจนก่อนวัดผลจริง',
  },
  {
    severity: 'ข้อเสนอแนะ',
    title: 'จัดการสิทธิ์ Maker-Checker และ Idempotency ของการนำเข้าไฟล์',
    detail:
      'ควรกันการอัปโหลดไฟล์เดิมซ้ำ (เช่น hash ของไฟล์ + data_date) และกำหนดว่าผู้ปรับลดระดับความเสี่ยงจาก HIGH → LOW ต้องมี Supervisor อนุมัติ (Maker-Checker) พร้อมบังคับกรอกเหตุผลทุกครั้ง',
  },
];

interface BlueprintReviewViewProps {
  checklist: Record<number, boolean>;
  onToggleChecklist: (idx: number) => void;
}

export const BlueprintReviewView: React.FC<BlueprintReviewViewProps> = ({
  checklist,
  onToggleChecklist,
}) => {
  const [testResults, setTestResults] = useState<RiskRuleTestCase[]>(() =>
    runBlueprintMinimumTestCases()
  );
  const [lastRunAt, setLastRunAt] = useState<string>('ทำงานอัตโนมัติเมื่อเปิดหน้า');

  const handleRerunTests = () => {
    setTestResults(runBlueprintMinimumTestCases());
    setLastRunAt(new Date().toLocaleTimeString('th-TH'));
  };

  const passedCount = testResults.filter((t) => t.passed).length;
  const checkedCount = APPENDIX_B_ITEMS.filter((_, i) => checklist[i]).length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Blueprint Technical Review · Early_Warning_System_NPL_Project_Blueprint (Prototype V1.0)
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          ผลศึกษาโครงการและตรวจสอบแนวทางพัฒนาเว็บแพลตฟอร์ม
        </h1>
      </div>

      {/* Verdict Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">ความพร้อมของพิมพ์เขียว</div>
          <div className="mt-1.5 text-lg font-semibold text-slate-900">
            พร้อมพัฒนา Prototype V1.0
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            แนวคิดชัดเจน โปร่งใส ตรวจสอบเหตุผลได้ และวางขอบเขตความปลอดภัย (ไม่ใช้ข้อมูลจริงก่อนผ่าน PDPA) ได้อย่างเหมาะสม
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">ข้อค้นพบเชิงเทคนิค</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-amber-700">
            {KEY_FINDINGS.length} ประเด็นควรทบทวน
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            เช่น เพดานคะแนนจริง 95/100, Field ที่ยังไม่ถูกนำมาคิดคะแนน, การขาดข้อมูลฝั่ง Buyer/Payer และเกณฑ์ Auth/RBAC ก่อนขึ้น Pilot
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">ผลทดสอบกฎความเสี่ยง (ข้อ 13.1)</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-emerald-700">
            ผ่าน {passedCount} / {testResults.length} กรณี
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            รันสดบน Risk Engine {RULE_VERSION} ที่ใช้งานจริงในเว็บแอพนี้ (ตรวจสอบ DPD ไม่ซ้อนช่วง, Division by Zero และ DATA_INVALID)
          </p>
        </div>
      </div>

      {/* Key Technical Findings */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            1. ประเด็นสำคัญที่ตรวจพบจากเอกสารพิมพ์เขียว
          </h2>
          <p className="text-xs text-slate-500">
            วิเคราะห์เชิงสถาปัตยกรรม โครงสร้างข้อมูล สูตรคะแนน และข้อกำหนดธุรกิจแฟคเตอริง
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {KEY_FINDINGS.map((item, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-12 sm:gap-4">
              <div className="sm:col-span-2">
                <span
                  className={`text-xs font-semibold ${
                    item.severity === 'สำคัญมาก'
                      ? 'text-red-700'
                      : item.severity === 'ควรแก้ไข'
                        ? 'text-amber-700'
                        : 'text-blue-700'
                  }`}
                >
                  {item.severity}
                </span>
              </div>
              <div className="sm:col-span-10">
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tech Stack Review Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            2. ตรวจสอบสถาปัตยกรรมและ Technology Stack (พิมพ์เขียวข้อ 5)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="px-5 py-3">องค์ประกอบ</th>
                <th className="px-3 py-3">เทคโนโลยีตามพิมพ์เขียว</th>
                <th className="px-3 py-3">ผลการวิเคราะห์แนวทางพัฒนา</th>
                <th className="px-5 py-3">ข้อสรุป</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {STACK_COMPARISON.map((row) => (
                <tr key={row.layer}>
                  <td className="px-5 py-3 align-top font-semibold text-slate-900">{row.layer}</td>
                  <td className="px-3 py-3 align-top font-mono text-slate-700">{row.blueprint}</td>
                  <td className="px-3 py-3 align-top leading-relaxed text-slate-600">{row.assessment}</td>
                  <td className="whitespace-nowrap px-5 py-3 align-top font-medium text-slate-800">
                    {row.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Risk Engine Test Cases Runner */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. ชุดทดสอบขั้นต่ำของ Risk Engine (พิมพ์เขียวข้อ 13.1)
            </h2>
            <p className="text-xs text-slate-500">
              ทดสอบอัตโนมัติกับโค้ด Risk Engine {RULE_VERSION} · รันล่าสุด: {lastRunAt}
            </p>
          </div>
          <button
            onClick={handleRerunTests}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 sm:self-auto"
          >
            <Play className="h-3.5 w-3.5" />
            <span>รันชุดทดสอบอีกครั้ง</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="px-5 py-2.5">รหัส</th>
                <th className="px-3 py-2.5">กรณีทดสอบ / ข้อมูลจำลอง</th>
                <th className="px-3 py-2.5">ผลที่คาดหวัง</th>
                <th className="px-3 py-2.5">ผลลัพธ์จริงจากระบบ</th>
                <th className="px-5 py-2.5 text-right">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {testResults.map((tc) => (
                <tr key={tc.id}>
                  <td className="px-5 py-2.5 align-top font-mono font-medium text-slate-700">{tc.id}</td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="font-medium text-slate-900">{tc.title}</div>
                    <div className="text-[11px] text-slate-500">{tc.input_summary}</div>
                  </td>
                  <td className="px-3 py-2.5 align-top text-slate-600">{tc.expected}</td>
                  <td className="px-3 py-2.5 align-top font-mono text-[11px] text-slate-800">
                    {tc.actual}
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-right align-top font-semibold">
                    {tc.passed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700">
                        <XCircle className="h-3.5 w-3.5" /> FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Appendix B Checklist */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4. รายการที่ต้องยืนยันก่อนพัฒนาจริง (ภาคผนวก B)
            </h2>
            <p className="text-xs text-slate-500">
              คลิกเพื่อทำเครื่องหมายความคืบหน้า (บันทึกไว้ในเบราว์เซอร์ของคุณ)
            </p>
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-slate-700">
            ยืนยันแล้ว {checkedCount} / {APPENDIX_B_ITEMS.length}
          </div>
        </div>

        <div className="mt-3 divide-y divide-slate-100">
          {APPENDIX_B_ITEMS.map((text, idx) => {
            const done = Boolean(checklist[idx]);
            return (
              <button
                key={idx}
                onClick={() => onToggleChecklist(idx)}
                className="flex w-full items-start gap-3 py-2.5 text-left text-sm transition-colors hover:bg-slate-50"
              >
                {done ? (
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                ) : (
                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                )}
                <span className={done ? 'text-slate-400 line-through' : 'text-slate-800'}>
                  {idx + 1}. {text}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
