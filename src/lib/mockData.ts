import {
  AuditLog,
  DebtorRecord,
  ImportBatch,
  MonthlySnapshot,
  OfficerReview,
  PaymentHistoryItem,
} from '../types/ews';
import { evaluateRiskEngine } from './riskEngine';

interface SeedProfile {
  code: string;
  name: string;
  sector: string;
  buyer: string;
  credit_limit: number;
  outstanding_balance: number;
  dpd: number;
  late_payments_3m: number;
  monthly_income: number;
  monthly_cash_inflow: number;
  monthly_debt_payment: number;
  balance_3m_ago: number | null;
  last_payment_date: string;
  trend: 'stable' | 'worsening' | 'severe' | 'improving';
}

const SEED_PROFILES: SeedProfile[] = [
  { code: 'D001', name: 'บจก. สยามพรีซิชั่น เมทัล', sector: 'ผลิตชิ้นส่วนยานยนต์', buyer: 'บมจ. ไทยออโต้ แอสเซมบลี', credit_limit: 8_000_000, outstanding_balance: 7_450_000, dpd: 96, late_payments_3m: 3, monthly_income: 5_200_000, monthly_cash_inflow: 820_000, monthly_debt_payment: 1_150_000, balance_3m_ago: 5_600_000, last_payment_date: '2026-09-20', trend: 'severe' },
  { code: 'D002', name: 'บจก. บูรพาโลจิสติกส์ กรุ๊ป', sector: 'ขนส่งและคลังสินค้า', buyer: 'บจก. อีสเทิร์น รีเทล ดิสทริบิวชั่น', credit_limit: 6_500_000, outstanding_balance: 5_900_000, dpd: 68, late_payments_3m: 3, monthly_income: 4_100_000, monthly_cash_inflow: 710_000, monthly_debt_payment: 920_000, balance_3m_ago: 4_500_000, last_payment_date: '2026-10-18', trend: 'severe' },
  { code: 'D003', name: 'หจก. เจริญชัย วัสดุก่อสร้าง', sector: 'ค้าส่งวัสดุก่อสร้าง', buyer: 'บมจ. เมโทร คอนสตรัคชั่น', credit_limit: 5_000_000, outstanding_balance: 4_650_000, dpd: 92, late_payments_3m: 2, monthly_income: 3_400_000, monthly_cash_inflow: 650_000, monthly_debt_payment: 780_000, balance_3m_ago: 3_750_000, last_payment_date: '2026-09-24', trend: 'severe' },
  { code: 'D004', name: 'บจก. แพ็คเกจจิ้ง ไทยแลนด์', sector: 'บรรจุภัณฑ์อาหาร', buyer: 'บมจ. โกลบอล ฟู้ดส์ โปรดักส์', credit_limit: 7_000_000, outstanding_balance: 5_850_000, dpd: 44, late_payments_3m: 2, monthly_income: 4_800_000, monthly_cash_inflow: 890_000, monthly_debt_payment: 950_000, balance_3m_ago: 4_400_000, last_payment_date: '2026-11-11', trend: 'worsening' },
  { code: 'D005', name: 'บจก. นครหลวง อิเล็กทริคอล', sector: 'อุปกรณ์ไฟฟ้าโรงงาน', buyer: 'บจก. บางกอก อินดัสเตรียล เอ็นจิเนียริ่ง', credit_limit: 4_500_000, outstanding_balance: 3_950_000, dpd: 38, late_payments_3m: 2, monthly_income: 3_100_000, monthly_cash_inflow: 580_000, monthly_debt_payment: 640_000, balance_3m_ago: 3_100_000, last_payment_date: '2026-11-17', trend: 'worsening' },
  { code: 'D006', name: 'บจก. กรีนเวย์ ซัพพลาย เชน', sector: 'เคมีภัณฑ์เกษตร', buyer: 'บมจ. เกษตรไทย รีเทล', credit_limit: 9_000_000, outstanding_balance: 7_200_000, dpd: 62, late_payments_3m: 2, monthly_income: 6_300_000, monthly_cash_inflow: 1_120_000, monthly_debt_payment: 1_250_000, balance_3m_ago: 5_800_000, last_payment_date: '2026-10-24', trend: 'severe' },
  { code: 'D007', name: 'บจก. เอเชีย โพลีเมอร์ เทรดดิ้ง', sector: 'เม็ดพลาสติกและบรรจุภัณฑ์', buyer: 'บจก. แพ็คสยาม อินเตอร์', credit_limit: 6_000_000, outstanding_balance: 4_800_000, dpd: 24, late_payments_3m: 2, monthly_income: 4_500_000, monthly_cash_inflow: 740_000, monthly_debt_payment: 810_000, balance_3m_ago: 3_800_000, last_payment_date: '2026-12-01', trend: 'worsening' },
  { code: 'D008', name: 'บจก. สมาร์ท เมดิคอล ซัพพลาย', sector: 'อุปกรณ์การแพทย์', buyer: 'บมจ. โรงพยาบาลกลางธนบุรี', credit_limit: 10_000_000, outstanding_balance: 6_100_000, dpd: 18, late_payments_3m: 1, monthly_income: 7_200_000, monthly_cash_inflow: 1_350_000, monthly_debt_payment: 1_200_000, balance_3m_ago: 5_500_000, last_payment_date: '2026-12-07', trend: 'worsening' },
  { code: 'D009', name: 'บจก. ไทยเฟอร์นิเจอร์ ดีไซน์', sector: 'เฟอร์นิเจอร์สำนักงาน', buyer: 'บมจ. อาคารสีลม แอสเซท', credit_limit: 3_500_000, outstanding_balance: 2_850_000, dpd: 29, late_payments_3m: 1, monthly_income: 2_300_000, monthly_cash_inflow: 470_000, monthly_debt_payment: 420_000, balance_3m_ago: 2_250_000, last_payment_date: '2026-11-26', trend: 'worsening' },
  { code: 'D010', name: 'บจก. ฟู้ดเทค โปรเซสซิ่ง', sector: 'อาหารแปรรูปส่งออก', buyer: 'บมจ. เซ็นทรัล ฟู้ด โฮลเซลล์', credit_limit: 8_500_000, outstanding_balance: 6_400_000, dpd: 12, late_payments_3m: 1, monthly_income: 5_900_000, monthly_cash_inflow: 980_000, monthly_debt_payment: 900_000, balance_3m_ago: 5_800_000, last_payment_date: '2026-12-13', trend: 'worsening' },
  { code: 'D011', name: 'บจก. ยูไนเต็ด เพรซิชั่น ทูลส์', sector: 'เครื่องจักรและแม่พิมพ์', buyer: 'บจก. นวนคร เมทัลเวิร์ค', credit_limit: 5_500_000, outstanding_balance: 4_100_000, dpd: 19, late_payments_3m: 2, monthly_income: 3_600_000, monthly_cash_inflow: 690_000, monthly_debt_payment: 610_000, balance_3m_ago: 3_300_000, last_payment_date: '2026-12-06', trend: 'worsening' },
  { code: 'D012', name: 'หจก. พัฒนาการพิมพ์และบรรจุ', sector: 'โรงพิมพ์และฉลากสินค้า', buyer: 'บจก. เฮลท์แคร์ คอนซูเมอร์', credit_limit: 3_000_000, outstanding_balance: 2_250_000, dpd: 6, late_payments_3m: 1, monthly_income: 2_100_000, monthly_cash_inflow: 430_000, monthly_debt_payment: 390_000, balance_3m_ago: 2_050_000, last_payment_date: '2026-12-19', trend: 'stable' },
  { code: 'D013', name: 'บจก. ดับบลิวเค สตีล เทรด', sector: 'เหล็กและโครงสร้าง', buyer: 'บจก. อมตะ บิลด์ คอร์ป', credit_limit: 12_000_000, outstanding_balance: 9_600_000, dpd: 34, late_payments_3m: 1, monthly_income: 8_400_000, monthly_cash_inflow: 1_540_000, monthly_debt_payment: 1_400_000, balance_3m_ago: 8_600_000, last_payment_date: '2026-11-21', trend: 'worsening' },
  { code: 'D014', name: 'บจก. โอเชี่ยน โคลด์ เชน', sector: 'ห้องเย็นและขนส่งอาหาร', buyer: 'บมจ. ซีฟู้ด มาร์เก็ต', credit_limit: 7_500_000, outstanding_balance: 5_200_000, dpd: 9, late_payments_3m: 0, monthly_income: 5_100_000, monthly_cash_inflow: 860_000, monthly_debt_payment: 780_000, balance_3m_ago: 4_800_000, last_payment_date: '2026-12-16', trend: 'stable' },
  { code: 'D015', name: 'บจก. เซาท์เทิร์น รับเบอร์ อินดัสทรี', sector: 'ผลิตภัณฑ์ยางอุตสาหกรรม', buyer: 'บจก. สยามไทร์ คอมโพเนนท์', credit_limit: 6_000_000, outstanding_balance: 4_950_000, dpd: 0, late_payments_3m: 2, monthly_income: 4_200_000, monthly_cash_inflow: 710_000, monthly_debt_payment: 760_000, balance_3m_ago: 3_800_000, last_payment_date: '2026-12-22', trend: 'worsening' },
  { code: 'D016', name: 'บจก. เอ็นเนอร์จี โซลาร์ เซอร์วิส', sector: 'ติดตั้งโซลาร์รูฟท็อป', buyer: 'บมจ. นิคมอุตสาหกรรมภาคตะวันออก', credit_limit: 11_000_000, outstanding_balance: 6_800_000, dpd: 5, late_payments_3m: 1, monthly_income: 7_500_000, monthly_cash_inflow: 1_450_000, monthly_debt_payment: 1_280_000, balance_3m_ago: 6_200_000, last_payment_date: '2026-12-20', trend: 'improving' },
  { code: 'D017', name: 'บจก. เอ็มเอสไอ เท็กซ์ไทล์', sector: 'สิ่งทอและยูนิฟอร์มองค์กร', buyer: 'บมจ. โรงแรมริเวอร์ไซด์', credit_limit: 4_000_000, outstanding_balance: 2_400_000, dpd: 4, late_payments_3m: 0, monthly_income: 3_000_000, monthly_cash_inflow: 720_000, monthly_debt_payment: 480_000, balance_3m_ago: 2_300_000, last_payment_date: '2026-12-21', trend: 'stable' },
  { code: 'D018', name: 'บจก. แสงอรุณ ฮาร์ดแวร์ ซัพพลาย', sector: 'เครื่องมือช่างและฮาร์ดแวร์', buyer: 'บมจ. โฮมโปรเจกต์ รีเทล', credit_limit: 5_000_000, outstanding_balance: 2_900_000, dpd: 0, late_payments_3m: 1, monthly_income: 4_200_000, monthly_cash_inflow: 890_000, monthly_debt_payment: 560_000, balance_3m_ago: 2_700_000, last_payment_date: '2026-12-23', trend: 'stable' },
  { code: 'D019', name: 'บจก. โปรเฟสชั่นแนล คลีนนิ่ง เซอร์วิส', sector: 'บริการทำความสะอาดอาคาร', buyer: 'บมจ. สาทร ออฟฟิศ ทาวเวอร์', credit_limit: 2_500_000, outstanding_balance: 1_250_000, dpd: 0, late_payments_3m: 0, monthly_income: 2_400_000, monthly_cash_inflow: 610_000, monthly_debt_payment: 320_000, balance_3m_ago: 1_300_000, last_payment_date: '2026-12-22', trend: 'stable' },
  { code: 'D020', name: 'บจก. สยามคอสเมติคส์ แล็บ', sector: 'รับจ้างผลิตเครื่องสำอาง', buyer: 'บจก. บิวตี้ แชนแนล ไทยแลนด์', credit_limit: 6_500_000, outstanding_balance: 3_100_000, dpd: 0, late_payments_3m: 0, monthly_income: 5_600_000, monthly_cash_inflow: 1_280_000, monthly_debt_payment: 740_000, balance_3m_ago: 3_050_000, last_payment_date: '2026-12-24', trend: 'improving' },
  { code: 'D021', name: 'บจก. ธนบุรี ออโต้ พาร์ท', sector: 'อะไหล่รถยนต์ทดแทน', buyer: 'บจก. ศูนย์บริการแฟรนไชส์ไทย', credit_limit: 4_500_000, outstanding_balance: 2_600_000, dpd: 0, late_payments_3m: 0, monthly_income: 3_800_000, monthly_cash_inflow: 920_000, monthly_debt_payment: 550_000, balance_3m_ago: 2_500_000, last_payment_date: '2026-12-24', trend: 'stable' },
  { code: 'D022', name: 'บจก. นวัตกรรม ไอที โซลูชั่นส์', sector: 'วางระบบไอทีและเครือข่าย', buyer: 'บมจ. โทรคมนาคมสยาม', credit_limit: 9_500_000, outstanding_balance: 5_100_000, dpd: 0, late_payments_3m: 0, monthly_income: 8_200_000, monthly_cash_inflow: 2_100_000, monthly_debt_payment: 1_050_000, balance_3m_ago: 4_900_000, last_payment_date: '2026-12-23', trend: 'stable' },
  { code: 'D023', name: 'บจก. เอเวอร์กรีน เบฟเวอเรจ', sector: 'เครื่องดื่มเพื่อสุขภาพ', buyer: 'บมจ. มินิมาร์ท เอ็กซ์เพรส', credit_limit: 7_000_000, outstanding_balance: 3_800_000, dpd: 2, late_payments_3m: 0, monthly_income: 6_100_000, monthly_cash_inflow: 1_360_000, monthly_debt_payment: 860_000, balance_3m_ago: 3_600_000, last_payment_date: '2026-12-21', trend: 'stable' },
  { code: 'D024', name: 'บจก. โมเดิร์น วู้ด คราฟท์', sector: 'ไม้แปรรูปและพาเลท', buyer: 'บจก. ปทุมธานี คอนซูเมอร์ โลจิสติกส์', credit_limit: 3_800_000, outstanding_balance: 1_900_000, dpd: 0, late_payments_3m: 0, monthly_income: 2_900_000, monthly_cash_inflow: 710_000, monthly_debt_payment: 420_000, balance_3m_ago: 1_850_000, last_payment_date: '2026-12-24', trend: 'stable' },
  { code: 'D025', name: 'บจก. เชียงใหม่ ออร์แกนิค ฟาร์ม', sector: 'เกษตรแปรรูป', buyer: 'บมจ. ซูเปอร์มาร์เก็ต กรีน', credit_limit: 3_200_000, outstanding_balance: 1_750_000, dpd: 0, late_payments_3m: 1, monthly_income: 2_600_000, monthly_cash_inflow: 640_000, monthly_debt_payment: 380_000, balance_3m_ago: 1_700_000, last_payment_date: '2026-12-20', trend: 'improving' },
  { code: 'D026', name: 'บจก. เคพีซี แพ็ค อินเตอร์', sector: 'กล่องลูกฟูกและลังพลาสติก', buyer: 'บมจ. อีคอมเมิร์ซ ฟูลฟิลเมนต์', credit_limit: 8_000_000, outstanding_balance: 4_400_000, dpd: 0, late_payments_3m: 0, monthly_income: 6_900_000, monthly_cash_inflow: 1_550_000, monthly_debt_payment: 920_000, balance_3m_ago: 4_200_000, last_payment_date: '2026-12-24', trend: 'stable' },
  { code: 'D027', name: 'บจก. เอ็นพี ซิเคียวริตี้ การ์ด', sector: 'บริการรักษาความปลอดภัย', buyer: 'บมจ. คลังสินค้าสุวรรณภูมิ', credit_limit: 4_200_000, outstanding_balance: 2_100_000, dpd: 0, late_payments_3m: 0, monthly_income: 3_900_000, monthly_cash_inflow: 980_000, monthly_debt_payment: 510_000, balance_3m_ago: 2_200_000, last_payment_date: '2026-12-23', trend: 'improving' },
  { code: 'D028', name: 'บจก. เมทริกซ์ เคเบิล เน็ตเวิร์ค', sector: 'สายสัญญาณและอุปกรณ์สื่อสาร', buyer: 'บจก. ดิจิทัล อินฟราสตรัคเจอร์', credit_limit: 6_000_000, outstanding_balance: 3_500_000, dpd: 0, late_payments_3m: 0, monthly_income: 4_900_000, monthly_cash_inflow: 1_120_000, monthly_debt_payment: 740_000, balance_3m_ago: 3_400_000, last_payment_date: '2026-12-22', trend: 'stable' },
  { code: 'D029', name: 'บจก. สหไทย ลาเบล แอนด์ พริ้นท์', sector: 'สติ๊กเกอร์อุตสาหกรรม', buyer: 'บจก. เครื่องดื่มสยาม', credit_limit: 3_500_000, outstanding_balance: 2_150_000, dpd: 3, late_payments_3m: 0, monthly_income: 3_100_000, monthly_cash_inflow: 750_000, monthly_debt_payment: 480_000, balance_3m_ago: 1_650_000, last_payment_date: '2026-12-18', trend: 'worsening' },
  { code: 'D030', name: 'บจก. วีอาร์ อิเล็คทรอนิคส์ เอสเอ็มอี', sector: 'แผงวงจรควบคุมไฟฟ้า', buyer: 'บมจ. เครื่องใช้ไฟฟ้าไทย', credit_limit: 5_500_000, outstanding_balance: 3_100_000, dpd: 0, late_payments_3m: 0, monthly_income: 4_400_000, monthly_cash_inflow: 1_050_000, monthly_debt_payment: 680_000, balance_3m_ago: 3_000_000, last_payment_date: '2026-12-24', trend: 'stable' },
];

const MONTHS = [
  { month: '2026-07', label: 'ก.ค. 69' },
  { month: '2026-08', label: 'ส.ค. 69' },
  { month: '2026-09', label: 'ก.ย. 69' },
  { month: '2026-10', label: 'ต.ค. 69' },
  { month: '2026-11', label: 'พ.ย. 69' },
  { month: '2026-12', label: 'ธ.ค. 69' },
];

function buildMonthlyHistory(p: SeedProfile): MonthlySnapshot[] {
  const prevBalance = p.balance_3m_ago ?? p.outstanding_balance;
  const startBalance = Math.round(prevBalance * (p.trend === 'severe' ? 0.88 : p.trend === 'worsening' ? 0.92 : 0.98));
  return MONTHS.map((m, idx) => {
    const t = idx / (MONTHS.length - 1); // 0 -> 1
    const bal = Math.round(startBalance + (p.outstanding_balance - startBalance) * t);
    let dpd = p.dpd;
    let cfFactor = 1;
    let lateCount = p.late_payments_3m;

    if (p.trend === 'severe') {
      dpd = idx === 5 ? p.dpd : Math.max(0, Math.round(p.dpd * Math.max(0.05, (idx - 0.5) / 4.5)));
      cfFactor = 1.48 - idx * 0.095;
      lateCount = idx < 2 ? 0 : idx < 4 ? Math.max(1, p.late_payments_3m - 1) : p.late_payments_3m;
    } else if (p.trend === 'worsening') {
      dpd = idx === 5 ? p.dpd : idx < 2 ? 0 : Math.round(p.dpd * ((idx - 1) / 4));
      cfFactor = 1.32 - idx * 0.064;
      lateCount = idx < 2 ? 0 : idx < 4 ? Math.max(0, p.late_payments_3m - 1) : p.late_payments_3m;
    } else if (p.trend === 'improving') {
      dpd = Math.max(0, p.dpd + (5 - idx) * 2);
      cfFactor = 0.9 + idx * 0.02;
      lateCount = idx < 2 ? Math.min(2, p.late_payments_3m + 1) : p.late_payments_3m;
    } else {
      dpd = idx === 5 ? p.dpd : Math.max(0, p.dpd - (idx % 2 === 0 ? 1 : 0));
      cfFactor = 1.05 - idx * 0.01;
      lateCount = idx < 3 ? Math.max(0, p.late_payments_3m - 1) : p.late_payments_3m;
    }

    const inflow = Math.round(p.monthly_cash_inflow * cfFactor);
    const snap = evaluateRiskEngine({
      debtor_code: p.code,
      debtor_name: p.name,
      credit_limit: p.credit_limit,
      outstanding_balance: bal,
      dpd,
      late_payments_3m: lateCount,
      monthly_income: p.monthly_income,
      monthly_cash_inflow: inflow,
      monthly_debt_payment: p.monthly_debt_payment,
      balance_3m_ago: idx === 0 ? Math.round(startBalance * 0.96) : prevBalance,
      last_payment_date: p.last_payment_date,
      data_date: `${m.month}-25`,
    });

    return {
      month: m.month,
      label: m.label,
      outstanding_balance: bal,
      monthly_cash_inflow: inflow,
      monthly_debt_payment: p.monthly_debt_payment,
      dpd,
      risk_score: snap.risk_score ?? 0,
      risk_level: snap.risk_level ?? 'LOW',
    };
  });
}

function buildPayments(p: SeedProfile, debtorId: string): PaymentHistoryItem[] {
  const baseAmt = Math.round(p.outstanding_balance * 0.28);
  const invYear = '2026';
  const items: PaymentHistoryItem[] = [
    {
      payment_id: `pay-${p.code}-4`,
      debtor_id: debtorId,
      invoice_no: `INV-${invYear}-${p.code.slice(1)}04`,
      buyer_name: p.buyer,
      due_date: p.dpd > 0 ? (p.dpd > 60 ? '2026-10-15' : '2026-11-28') : '2027-01-10',
      paid_date: p.dpd > 0 ? null : '2026-12-22',
      amount: baseAmt,
      dpd_days: p.dpd,
      status: p.dpd > 0 ? 'OVERDUE' : 'PAID_ON_TIME',
    },
    {
      payment_id: `pay-${p.code}-3`,
      debtor_id: debtorId,
      invoice_no: `INV-${invYear}-${p.code.slice(1)}03`,
      buyer_name: p.buyer,
      due_date: '2026-11-15',
      paid_date: p.late_payments_3m >= 1 ? '2026-11-24' : '2026-11-14',
      amount: Math.round(baseAmt * 0.92),
      dpd_days: p.late_payments_3m >= 1 ? 9 : 0,
      status: p.late_payments_3m >= 1 ? 'PAID_LATE' : 'PAID_ON_TIME',
    },
    {
      payment_id: `pay-${p.code}-2`,
      debtor_id: debtorId,
      invoice_no: `INV-${invYear}-${p.code.slice(1)}02`,
      buyer_name: p.buyer,
      due_date: '2026-10-15',
      paid_date: p.late_payments_3m >= 2 ? '2026-10-29' : '2026-10-14',
      amount: Math.round(baseAmt * 1.05),
      dpd_days: p.late_payments_3m >= 2 ? 14 : 0,
      status: p.late_payments_3m >= 2 ? 'PAID_LATE' : 'PAID_ON_TIME',
    },
    {
      payment_id: `pay-${p.code}-1`,
      debtor_id: debtorId,
      invoice_no: `INV-${invYear}-${p.code.slice(1)}01`,
      buyer_name: p.buyer,
      due_date: '2026-09-15',
      paid_date: '2026-09-15',
      amount: Math.round(baseAmt * 0.88),
      dpd_days: 0,
      status: 'PAID_ON_TIME',
    },
  ];
  return items;
}

export function createInitialSeedData(): {
  debtors: DebtorRecord[];
  reviews: OfficerReview[];
  auditLogs: AuditLog[];
  importBatches: ImportBatch[];
} {
  const debtors: DebtorRecord[] = SEED_PROFILES.map((p, idx) => {
    const debtorId = `debtor-${p.code}`;
    const assessment = evaluateRiskEngine(
      {
        debtor_code: p.code,
        debtor_name: p.name,
        credit_limit: p.credit_limit,
        outstanding_balance: p.outstanding_balance,
        dpd: p.dpd,
        late_payments_3m: p.late_payments_3m,
        monthly_income: p.monthly_income,
        monthly_cash_inflow: p.monthly_cash_inflow,
        monthly_debt_payment: p.monthly_debt_payment,
        balance_3m_ago: p.balance_3m_ago,
        last_payment_date: p.last_payment_date,
        data_date: '2026-12-25',
        sector: p.sector,
      },
      {
        debtor_id: debtorId,
        assessment_id: `asm-${p.code}-202612`,
        timestamp: `2026-12-25T08:${String(10 + (idx % 45)).padStart(2, '0')}:00.000Z`,
      }
    );

    return {
      debtor_id: debtorId,
      debtor_code: p.code,
      debtor_name: p.name,
      sector: p.sector,
      credit_limit: p.credit_limit,
      outstanding_balance: p.outstanding_balance,
      dpd: p.dpd,
      late_payments_3m: p.late_payments_3m,
      monthly_income: p.monthly_income,
      monthly_cash_inflow: p.monthly_cash_inflow,
      monthly_debt_payment: p.monthly_debt_payment,
      balance_3m_ago: p.balance_3m_ago,
      last_payment_date: p.last_payment_date,
      data_date: '2026-12-25',
      latest_assessment: assessment,
      history: buildMonthlyHistory(p),
      payments: buildPayments(p, debtorId),
      reviews: [],
    };
  });

  const seededReviews: OfficerReview[] = [
    {
      review_id: 'rev-seed-001',
      assessment_id: 'asm-D004-202612',
      debtor_id: 'debtor-D004',
      debtor_code: 'D004',
      status: 'CONFIRMED',
      original_level: 'HIGH',
      adjusted_level: 'HIGH',
      reviewer_name: 'กษิรา วัฒนกุล',
      reviewer_role: 'Credit Review Officer',
      reason: 'ยืนยันสัญญาณเสี่ยงจริง พบ Buyer ชะลอการอนุมัติรับสินค้าชั่วคราว และ Cash Flow Coverage ต่ำกว่า 1.0x ต่อเนื่อง',
      action_plan: 'โทรยืนยันกำหนดจ่ายกับฝ่ายการเงิน Buyer และนัดประชุมทบทวนวงเงินภายในวันที่ 29 ธ.ค. 2569',
      reviewed_at: '2026-12-25T10:15:00.000Z',
    },
    {
      review_id: 'rev-seed-002',
      assessment_id: 'asm-D008-202612',
      debtor_id: 'debtor-D008',
      debtor_code: 'D008',
      status: 'ADJUSTED',
      original_level: 'MEDIUM',
      adjusted_level: 'LOW',
      reviewer_name: 'ณัฐพงศ์ ศิริรัตน์',
      reviewer_role: 'Credit Risk Supervisor',
      reason: 'ตรวจสอบแล้ว Buyer เป็นโรงพยาบาลขนาดใหญ่มีรอบวางบิลราชการ/ประกันสังคมล่าช้าเพียงชั่วคราว และมีหนังสือยืนยันจ่ายครบวันที่ 28 ธ.ค.',
      action_plan: 'ติดตามยอดโอนเข้าตามกำหนดวันที่ 28 ธ.ค. 2569 หากไม่เข้าให้ปรับกลับระดับ MEDIUM ทันที',
      reviewed_at: '2026-12-25T11:40:00.000Z',
    },
    {
      review_id: 'rev-seed-003',
      assessment_id: 'asm-D013-202612',
      debtor_id: 'debtor-D013',
      debtor_code: 'D013',
      status: 'MORE_INFO_REQUIRED',
      original_level: 'MEDIUM',
      adjusted_level: 'MEDIUM',
      reviewer_name: 'กษิรา วัฒนกุล',
      reviewer_role: 'Credit Review Officer',
      reason: 'ขอดู Bank Statement ย้อนหลัง 3 เดือน และรายการ Aging Invoice แยกราย Buyer เพื่อประเมินความกระจุกตัว',
      action_plan: 'รอเอกสารจากเจ้าหน้าที่ RM ภายในวันที่ 27 ธ.ค. 2569',
      reviewed_at: '2026-12-25T13:05:00.000Z',
    },
  ];

  // Link seeded reviews onto debtor records & effective level
  for (const rev of seededReviews) {
    const d = debtors.find((item) => item.debtor_id === rev.debtor_id);
    if (d) {
      d.reviews = [rev];
      if (rev.status === 'ADJUSTED' && rev.adjusted_level) {
        d.latest_assessment.effective_risk_level = rev.adjusted_level;
      }
    }
  }

  const auditLogs: AuditLog[] = [
    {
      log_id: 'log-001',
      actor: 'Data Operator (System Seed)',
      action: 'IMPORT_BATCH',
      entity: 'import_batches',
      entity_id: 'batch-20261225-01',
      timestamp: '2026-12-25T08:05:00.000Z',
      old_value: '-',
      new_value: '30/30 VALID (100.0%)',
      reason: 'นำเข้าข้อมูลจำลองรอบเดือนธันวาคม 2569 ตาม Data Dictionary Prototype V1.0',
    },
    {
      log_id: 'log-002',
      actor: 'กษิรา วัฒนกุล',
      action: 'REVIEW_CONFIRMED',
      entity: 'officer_reviews',
      entity_id: 'D004',
      timestamp: '2026-12-25T10:15:00.000Z',
      old_value: 'PENDING (HIGH)',
      new_value: 'CONFIRMED (HIGH)',
      reason: seededReviews[0].reason,
    },
    {
      log_id: 'log-003',
      actor: 'ณัฐพงศ์ ศิริรัตน์',
      action: 'REVIEW_ADJUSTED',
      entity: 'officer_reviews',
      entity_id: 'D008',
      timestamp: '2026-12-25T11:40:00.000Z',
      old_value: 'PENDING (MEDIUM)',
      new_value: 'ADJUSTED (LOW)',
      reason: seededReviews[1].reason,
    },
    {
      log_id: 'log-004',
      actor: 'กษิรา วัฒนกุล',
      action: 'REVIEW_MORE_INFO',
      entity: 'officer_reviews',
      entity_id: 'D013',
      timestamp: '2026-12-25T13:05:00.000Z',
      old_value: 'PENDING (MEDIUM)',
      new_value: 'MORE_INFO_REQUIRED (MEDIUM)',
      reason: seededReviews[2].reason,
    },
  ];

  const importBatches: ImportBatch[] = [
    {
      batch_id: 'batch-20261225-01',
      filename: 'factoring_portfolio_2026_12.csv',
      source: 'SAMPLE_BATCH',
      uploaded_at: '2026-12-25T08:05:00.000Z',
      uploaded_by: 'Data Operator',
      total_rows: 30,
      valid_rows: 30,
      invalid_rows: 0,
      pass_rate: 100,
      status: 'COMPLETED',
      errors_preview: [],
    },
  ];

  return { debtors, reviews: seededReviews, auditLogs, importBatches };
}

export const SAMPLE_TEST_CSV = `debtor_code,debtor_name,credit_limit,outstanding_balance,dpd,late_payments_3m,monthly_income,monthly_cash_inflow,monthly_debt_payment,balance_3m_ago,last_payment_date,data_date
D031,บจก. ไทยแอลเอ็นจี ซัพพลาย,5000000,4200000,35,2,3800000,590000,680000,3100000,2026-11-20,2026-12-25
D032,บจก. คลาสสิค เซรามิค,4000000,2200000,0,0,3400000,820000,500000,2100000,2026-12-23,2026-12-25
D033,บจก. เอ็กซ์เพรส คาร์โก้ (DPD > 90),6000000,5400000,98,3,4100000,600000,850000,4000000,2026-09-18,2026-12-25
D034,,3000000,1500000,10,1,2000000,500000,400000,1400000,2026-12-10,2026-12-25
D035,บจก. ทดสอบค่าติดลบ,2500000,-120000,-5,0,1500000,400000,300000,1000000,2026-12-20,2026-12-25`;

export const CSV_TEMPLATE_HEADER = `debtor_code,debtor_name,credit_limit,outstanding_balance,dpd,late_payments_3m,monthly_income,monthly_cash_inflow,monthly_debt_payment,balance_3m_ago,last_payment_date,data_date
D099,บจก. ตัวอย่างธุรกิจแฟคเตอริง,5000000,2500000,12,1,3500000,750000,650000,2000000,2026-12-13,2026-12-25`;
