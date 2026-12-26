import {
  AlertReason,
  DataQualityStatus,
  DebtorInputRecord,
  RiskAssessment,
  RiskLevel,
  RiskRuleTestCase,
  ValidationRowResult,
} from '../types/ews';

export const RULE_VERSION = 'v1.0.0';

export const REQUIRED_COLUMNS = [
  'debtor_code',
  'debtor_name',
  'credit_limit',
  'outstanding_balance',
  'dpd',
  'late_payments_3m',
  'monthly_income',
  'monthly_cash_inflow',
  'monthly_debt_payment',
  'balance_3m_ago',
  'last_payment_date',
  'data_date',
] as const;

export function isValidIsoDate(value: string): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const parsed = new Date(`${value.trim()}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value.trim());
}

export function validateDebtorInput(input: Partial<DebtorInputRecord>): string[] {
  const errors: string[] = [];

  if (!input.debtor_code || String(input.debtor_code).trim() === '') {
    errors.push('ขาดรหัสลูกหนี้ (debtor_code)');
  }
  if (!input.debtor_name || String(input.debtor_name).trim() === '') {
    errors.push('ขาดชื่อลูกหนี้ (debtor_name)');
  }

  const nonNegativeFields: Array<[keyof DebtorInputRecord, string]> = [
    ['credit_limit', 'วงเงินสินเชื่อ (credit_limit)'],
    ['outstanding_balance', 'ยอดหนี้คงค้าง (outstanding_balance)'],
    ['dpd', 'จำนวนวันค้างชำระ (dpd)'],
    ['late_payments_3m', 'จำนวนครั้งจ่ายล่าช้าใน 3 เดือน (late_payments_3m)'],
    ['monthly_income', 'รายได้ต่อเดือน (monthly_income)'],
    ['monthly_cash_inflow', 'เงินสดรับต่อเดือน (monthly_cash_inflow)'],
    ['monthly_debt_payment', 'ภาระชำระหนี้ต่อเดือน (monthly_debt_payment)'],
  ];

  for (const [key, label] of nonNegativeFields) {
    const val = input[key];
    if (val === undefined || val === null || Number.isNaN(Number(val))) {
      errors.push(`ข้อมูลจำเป็นไม่ครบหรือไม่ใช่ตัวเลข: ${label}`);
    } else if (Number(val) < 0) {
      errors.push(`ค่าต้องไม่ติดลบ: ${label} (${val})`);
    }
  }

  if (input.credit_limit !== undefined && Number(input.credit_limit) === 0) {
    errors.push('วงเงินสินเชื่อ (credit_limit) ต้องมากกว่า 0');
  }

  if (
    input.dpd !== undefined &&
    !Number.isNaN(Number(input.dpd)) &&
    !Number.isInteger(Number(input.dpd))
  ) {
    errors.push(`จำนวนวันค้างชำระ (dpd) ต้องเป็นจำนวนเต็ม (${input.dpd})`);
  }

  if (
    input.late_payments_3m !== undefined &&
    !Number.isNaN(Number(input.late_payments_3m)) &&
    !Number.isInteger(Number(input.late_payments_3m))
  ) {
    errors.push(`จำนวนครั้งจ่ายล่าช้า (late_payments_3m) ต้องเป็นจำนวนเต็ม (${input.late_payments_3m})`);
  }

  if (
    input.balance_3m_ago !== null &&
    input.balance_3m_ago !== undefined &&
    (Number.isNaN(Number(input.balance_3m_ago)) || Number(input.balance_3m_ago) < 0)
  ) {
    errors.push(`ยอดหนี้ 3 เดือนก่อน (balance_3m_ago) ไม่ถูกต้อง (${input.balance_3m_ago})`);
  }

  if (!input.last_payment_date || !isValidIsoDate(input.last_payment_date)) {
    errors.push(`รูปแบบวันที่ชำระล่าสุดไม่ถูกต้อง (last_payment_date: ${input.last_payment_date || 'ว่าง'}) ต้องเป็น YYYY-MM-DD`);
  }

  if (!input.data_date || !isValidIsoDate(input.data_date)) {
    errors.push(`รูปแบบวันที่อ้างอิงข้อมูลไม่ถูกต้อง (data_date: ${input.data_date || 'ว่าง'}) ต้องเป็น YYYY-MM-DD`);
  }

  return errors;
}

export function classifyRiskLevel(score: number): RiskLevel {
  if (score >= 60) return 'HIGH';
  if (score >= 30) return 'MEDIUM';
  return 'LOW';
}

export function recommendedActionFor(level: RiskLevel, urgent: boolean, quality: DataQualityStatus): string {
  if (quality === 'DATA_INVALID') {
    return 'ระงับการคำนวณคะแนน ส่งคืนข้อมูลให้ Data Operator แก้ไขและนำเข้าใหม่';
  }
  if (urgent) {
    return 'เร่งเข้าพบผู้บริหารลูกหนี้ ตรวจสอบเอกสารสิทธิ์ Invoice/Buyer และนำเข้าที่ประชุม Credit Risk เร่งด่วน (DPD > 90 วัน)';
  }
  if (level === 'HIGH') {
    return 'เร่งตรวจสอบสาเหตุ ติดตามกระแสเงินสดและเอกสารวางบิล และจัดทำแผนติดตามเชิงรุกภายใน 3 วันทำการ';
  }
  if (level === 'MEDIUM') {
    return 'เพิ่มความถี่ในการติดตามการชำระหนี้ ตรวจสอบแนวโน้ม Cash Inflow และติดต่อประสานงานลูกหนี้';
  }
  return 'ติดตามตามรอบปกติ (Monitoring Routine)';
}

export function evaluateRiskEngine(
  input: Partial<DebtorInputRecord>,
  options?: { debtor_id?: string; assessment_id?: string; timestamp?: string }
): RiskAssessment {
  const errors = validateDebtorInput(input);
  const timestamp = options?.timestamp ?? new Date().toISOString();
  const debtorId = options?.debtor_id ?? `d-${input.debtor_code ?? 'unknown'}`;
  const assessmentId = options?.assessment_id ?? `asm-${input.debtor_code ?? 'unknown'}-${Date.now()}`;

  const safeSnapshot: DebtorInputRecord = {
    debtor_code: String(input.debtor_code ?? ''),
    debtor_name: String(input.debtor_name ?? ''),
    credit_limit: Number(input.credit_limit ?? 0),
    outstanding_balance: Number(input.outstanding_balance ?? 0),
    dpd: Number(input.dpd ?? 0),
    late_payments_3m: Number(input.late_payments_3m ?? 0),
    monthly_income: Number(input.monthly_income ?? 0),
    monthly_cash_inflow: Number(input.monthly_cash_inflow ?? 0),
    monthly_debt_payment: Number(input.monthly_debt_payment ?? 0),
    balance_3m_ago:
      input.balance_3m_ago === null || input.balance_3m_ago === undefined
        ? null
        : Number(input.balance_3m_ago),
    last_payment_date: String(input.last_payment_date ?? ''),
    data_date: String(input.data_date ?? ''),
    sector: input.sector,
  };

  if (errors.length > 0) {
    return {
      assessment_id: assessmentId,
      debtor_id: debtorId,
      debtor_code: safeSnapshot.debtor_code,
      debtor_name: safeSnapshot.debtor_name,
      rule_version: RULE_VERSION,
      assessment_timestamp: timestamp,
      data_date: safeSnapshot.data_date,
      risk_score: null,
      risk_level: null,
      effective_risk_level: null,
      alert_reasons: [
        {
          rule_code: 'DQ_INVALID',
          factor: 'DATA_QUALITY',
          condition_label: 'ข้อมูลไม่ครบหรือผิดรูปแบบ',
          points: 0,
          detail: errors.join('; '),
        },
      ],
      cash_flow_coverage: null,
      outstanding_growth_pct: null,
      utilization_pct: null,
      recommended_action: recommendedActionFor('LOW', false, 'DATA_INVALID'),
      urgent_review: false,
      data_quality_status: 'DATA_INVALID',
      data_quality_errors: errors,
      snapshot: safeSnapshot,
    };
  }

  let score = 0;
  let qualityStatus: DataQualityStatus = 'VALID';
  const qualityWarnings: string[] = [];
  const reasons: AlertReason[] = [];

  // 1. DPD — Non-overlapping bands (select exactly one highest matching band)
  if (safeSnapshot.dpd > 60) {
    score += 50;
    reasons.push({
      rule_code: 'DPD_GT_60',
      factor: 'DPD',
      condition_label: 'DPD > 60 วัน',
      points: 50,
      detail: `ค้างชำระ ${safeSnapshot.dpd} วัน (เกิน 60 วัน)`,
    });
  } else if (safeSnapshot.dpd >= 31) {
    score += 40;
    reasons.push({
      rule_code: 'DPD_31_60',
      factor: 'DPD',
      condition_label: 'DPD 31–60 วัน',
      points: 40,
      detail: `ค้างชำระ ${safeSnapshot.dpd} วัน`,
    });
  } else if (safeSnapshot.dpd >= 8) {
    score += 25;
    reasons.push({
      rule_code: 'DPD_8_30',
      factor: 'DPD',
      condition_label: 'DPD 8–30 วัน',
      points: 25,
      detail: `ค้างชำระ ${safeSnapshot.dpd} วัน`,
    });
  } else if (safeSnapshot.dpd >= 1) {
    score += 15;
    reasons.push({
      rule_code: 'DPD_1_7',
      factor: 'DPD',
      condition_label: 'DPD 1–7 วัน',
      points: 15,
      detail: `ค้างชำระ ${safeSnapshot.dpd} วัน`,
    });
  }

  // Urgent Review Trigger — separate from score when DPD > 90
  const urgentReview = safeSnapshot.dpd > 90;
  if (urgentReview) {
    reasons.push({
      rule_code: 'URGENT_DPD_GT_90',
      factor: 'URGENT_TRIGGER',
      condition_label: 'DPD > 90 วัน (Urgent Trigger)',
      points: 0,
      detail: `เข้าเกณฑ์ตรวจสอบเร่งด่วนตามนโยบายองค์กร (ค้างชำระ ${safeSnapshot.dpd} วัน)`,
    });
  }

  // 2. Late Payment in 3 months
  if (safeSnapshot.late_payments_3m >= 2) {
    score += 10;
    reasons.push({
      rule_code: 'LATE_GE_2',
      factor: 'LATE_PAYMENT',
      condition_label: 'จ่ายล่าช้า ≥ 2 ครั้งใน 3 เดือน',
      points: 10,
      detail: `พบการชำระล่าช้า ${safeSnapshot.late_payments_3m} ครั้งในรอบ 3 เดือน`,
    });
  } else if (safeSnapshot.late_payments_3m === 1) {
    score += 5;
    reasons.push({
      rule_code: 'LATE_EQ_1',
      factor: 'LATE_PAYMENT',
      condition_label: 'จ่ายล่าช้า 1 ครั้งใน 3 เดือน',
      points: 5,
      detail: 'พบการชำระล่าช้า 1 ครั้งในรอบ 3 เดือน',
    });
  }

  // 3. Cash Flow Coverage = monthly_cash_inflow / monthly_debt_payment (guarded against divide-by-zero)
  let coverage: number | null = null;
  if (safeSnapshot.monthly_debt_payment === 0) {
    qualityStatus = 'REVIEW_REQUIRED';
    qualityWarnings.push('ภาระชำระหนี้ต่อเดือนเท่ากับ 0 จึงไม่สามารถคำนวณ Cash Flow Coverage ได้');
    reasons.push({
      rule_code: 'CF_DIV_ZERO',
      factor: 'DATA_QUALITY',
      condition_label: 'ตรวจสอบภาระหนี้เป็นศูนย์',
      points: 0,
      detail: 'monthly_debt_payment = 0 ต้องให้เจ้าหน้าที่ตรวจสอบเพิ่มเติม (ไม่ตีความเป็นความเสี่ยงต่ำอัตโนมัติ)',
    });
  } else {
    coverage = safeSnapshot.monthly_cash_inflow / safeSnapshot.monthly_debt_payment;
    if (coverage < 1.0) {
      score += 25;
      reasons.push({
        rule_code: 'CF_LT_1',
        factor: 'CASH_FLOW_COVERAGE',
        condition_label: 'Cash Flow Coverage < 1.0',
        points: 25,
        detail: `อัตราส่วน ${coverage.toFixed(2)}x (เงินสดรับไม่เพียงพอชำระหนี้รายเดือน)`,
      });
    } else if (coverage < 1.2) {
      score += 15;
      reasons.push({
        rule_code: 'CF_1_TO_1_2',
        factor: 'CASH_FLOW_COVERAGE',
        condition_label: 'Cash Flow Coverage 1.0–1.19',
        points: 15,
        detail: `อัตราส่วน ${coverage.toFixed(2)}x (สภาพคล่องอยู่ในช่วงเฝ้าระวัง)`,
      });
    }
  }

  // 4. Outstanding Growth vs 3 months ago (guarded against zero / null)
  let growthPct: number | null = null;
  if (safeSnapshot.balance_3m_ago === null || safeSnapshot.balance_3m_ago === 0) {
    if (safeSnapshot.outstanding_balance > 0) {
      qualityWarnings.push('ไม่มียอดหนี้ 3 เดือนก่อน (0 หรือว่าง) จึงไม่คำนวณอัตราการเติบโตของยอดหนี้');
    }
  } else {
    growthPct = ((safeSnapshot.outstanding_balance - safeSnapshot.balance_3m_ago) / safeSnapshot.balance_3m_ago) * 100;
    if (growthPct > 20) {
      score += 10;
      reasons.push({
        rule_code: 'GROWTH_GT_20',
        factor: 'OUTSTANDING_GROWTH',
        condition_label: 'ยอดหนี้เพิ่ม > 20% จาก 3 เดือนก่อน',
        points: 10,
        detail: `ยอดหนี้เติบโต +${growthPct.toFixed(1)}% (จาก ${safeSnapshot.balance_3m_ago.toLocaleString('th-TH')} เป็น ${safeSnapshot.outstanding_balance.toLocaleString('th-TH')} บาท)`,
      });
    }
  }

  const utilizationPct =
    safeSnapshot.credit_limit > 0
      ? (safeSnapshot.outstanding_balance / safeSnapshot.credit_limit) * 100
      : null;

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = classifyRiskLevel(clampedScore);

  return {
    assessment_id: assessmentId,
    debtor_id: debtorId,
    debtor_code: safeSnapshot.debtor_code,
    debtor_name: safeSnapshot.debtor_name,
    rule_version: RULE_VERSION,
    assessment_timestamp: timestamp,
    data_date: safeSnapshot.data_date,
    risk_score: clampedScore,
    risk_level: riskLevel,
    effective_risk_level: riskLevel,
    alert_reasons: reasons,
    cash_flow_coverage: coverage,
    outstanding_growth_pct: growthPct,
    utilization_pct: utilizationPct,
    recommended_action: recommendedActionFor(riskLevel, urgentReview, qualityStatus),
    urgent_review: urgentReview,
    data_quality_status: qualityStatus,
    data_quality_errors: qualityWarnings,
    snapshot: safeSnapshot,
  };
}

/**
 * Simple RFC 4180-compatible CSV parser for client-side Prototype V1.0 validation
 */
export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const cleaned = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const char = cleaned[i];
    if (char === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === '\n' && !inQuotes) {
      if (current.trim().length > 0) lines.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim().length > 0) lines.push(current);

  if (lines.length === 0) return { headers: [], rows: [] };

  const splitLine = (line: string): string[] => {
    const result: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        result.push(field.trim());
        field = '';
      } else {
        field += ch;
      }
    }
    result.push(field.trim());
    return result;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim().toLowerCase());
  const rows = lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export function validateImportRows(
  rows: Record<string, string>[],
  existingCodes: Set<string>
): ValidationRowResult[] {
  const seenInBatch = new Set<string>();

  return rows.map((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed header
    const errors: string[] = [];
    const code = (raw.debtor_code ?? '').trim();

    if (code && seenInBatch.has(code)) {
      errors.push(`พบรหัสลูกหนี้ซ้ำในไฟล์นำเข้าเดียวกัน (${code})`);
    }
    if (code) seenInBatch.add(code);

    const parseOptionalNumber = (v: string | undefined): number | null => {
      if (v === undefined || v.trim() === '') return null;
      const n = Number(v.replace(/,/g, ''));
      return Number.isNaN(n) ? Number.NaN : n;
    };

    const parseRequiredNumber = (v: string | undefined): number => {
      if (v === undefined || v.trim() === '') return Number.NaN;
      return Number(v.replace(/,/g, ''));
    };

    const candidate: Partial<DebtorInputRecord> = {
      debtor_code: code,
      debtor_name: (raw.debtor_name ?? '').trim(),
      credit_limit: parseRequiredNumber(raw.credit_limit),
      outstanding_balance: parseRequiredNumber(raw.outstanding_balance),
      dpd: parseRequiredNumber(raw.dpd),
      late_payments_3m: parseRequiredNumber(raw.late_payments_3m),
      monthly_income: parseRequiredNumber(raw.monthly_income),
      monthly_cash_inflow: parseRequiredNumber(raw.monthly_cash_inflow),
      monthly_debt_payment: parseRequiredNumber(raw.monthly_debt_payment),
      balance_3m_ago: parseOptionalNumber(raw.balance_3m_ago),
      last_payment_date: (raw.last_payment_date ?? '').trim(),
      data_date: (raw.data_date ?? '').trim(),
      sector: raw.sector?.trim() || (existingCodes.has(code) ? undefined : 'SME ทั่วไป'),
    };

    const validationErrors = validateDebtorInput(candidate);
    errors.push(...validationErrors);

    if (errors.length > 0) {
      return {
        row_number: rowNumber,
        raw,
        parsed: null,
        status: 'INVALID',
        errors,
      };
    }

    const parsed = candidate as DebtorInputRecord;
    const assessment = evaluateRiskEngine(parsed);
    return {
      row_number: rowNumber,
      raw,
      parsed,
      status: 'VALID',
      errors: [],
      assessment,
    };
  });
}

/**
 * Executes the 8 minimum test cases from Blueprint Section 13.1
 */
export function runBlueprintMinimumTestCases(): RiskRuleTestCase[] {
  const base: DebtorInputRecord = {
    debtor_code: 'TEST',
    debtor_name: 'Test Company',
    credit_limit: 5_000_000,
    outstanding_balance: 2_000_000,
    dpd: 0,
    late_payments_3m: 0,
    monthly_income: 3_000_000,
    monthly_cash_inflow: 800_000,
    monthly_debt_payment: 500_000,
    balance_3m_ago: 2_000_000,
    last_payment_date: '2026-12-20',
    data_date: '2026-12-25',
  };

  const t1 = evaluateRiskEngine({ ...base, debtor_code: 'TC-01' });
  const t2 = evaluateRiskEngine({ ...base, debtor_code: 'TC-02', dpd: 15 });
  const t3 = evaluateRiskEngine({
    ...base,
    debtor_code: 'TC-03',
    monthly_cash_inflow: 400_000,
    monthly_debt_payment: 500_000,
  });
  const t4 = evaluateRiskEngine({
    ...base,
    debtor_code: 'TC-04',
    outstanding_balance: 2_600_000,
    balance_3m_ago: 2_000_000,
  });
  const t5 = evaluateRiskEngine({
    ...base,
    debtor_code: 'TC-05',
    debtor_name: '',
    credit_limit: Number.NaN,
  });
  const t6 = evaluateRiskEngine({
    ...base,
    debtor_code: 'TC-06',
    dpd: -5,
    outstanding_balance: -100_000,
  });
  const t7 = evaluateRiskEngine({ ...base, debtor_code: 'TC-07', dpd: 95 });
  const t8 = evaluateRiskEngine({ ...base, debtor_code: 'TC-08', dpd: 35, monthly_cash_inflow: 420_000 });

  return [
    {
      id: 'TC-01',
      title: 'DPD = 0 ไม่มีปัจจัยเตือน',
      input_summary: 'DPD 0 วัน · Late 0 · CF Coverage 1.60x · Growth 0%',
      expected: 'Score 0 และระดับ LOW',
      actual: `Score ${t1.risk_score} · ระดับ ${t1.risk_level}`,
      passed: t1.risk_score === 0 && t1.risk_level === 'LOW' && t1.alert_reasons.length === 0,
      score: t1.risk_score,
      level: t1.risk_level,
      urgent: t1.urgent_review,
      quality: t1.data_quality_status,
    },
    {
      id: 'TC-02',
      title: 'DPD 8–30 วัน (ตรวจไม่ให้คะแนนซ้อนช่วง)',
      input_summary: 'DPD 15 วัน · ไม่มีปัจจัยเสี่ยงอื่น',
      expected: 'ได้คะแนนช่วง DPD เดียว (+25) ไม่บวกช่วง 1–7 ซ้ำ',
      actual: `Score ${t2.risk_score} · กฎที่ติด: ${t2.alert_reasons.map((r) => r.rule_code).join(', ')}`,
      passed:
        t2.risk_score === 25 &&
        t2.alert_reasons.filter((r) => r.factor === 'DPD').length === 1,
      score: t2.risk_score,
      level: t2.risk_level,
      urgent: t2.urgent_review,
      quality: t2.data_quality_status,
    },
    {
      id: 'TC-03',
      title: 'Cash Inflow < Debt Payment',
      input_summary: 'Inflow 400,000 / Debt 500,000 (0.80x)',
      expected: 'แจ้งเตือน Cash Flow Alert (+25)',
      actual: `Score ${t3.risk_score} · CF ${t3.cash_flow_coverage?.toFixed(2)}x · ${t3.alert_reasons[0]?.condition_label}`,
      passed: t3.risk_score === 25 && t3.alert_reasons.some((r) => r.rule_code === 'CF_LT_1'),
      score: t3.risk_score,
      level: t3.risk_level,
      urgent: t3.urgent_review,
      quality: t3.data_quality_status,
    },
    {
      id: 'TC-04',
      title: 'Outstanding เพิ่มเกินเกณฑ์ (> 20%)',
      input_summary: 'ยอดหนี้ 2.6M จาก 3 เดือนก่อน 2.0M (+30.0%)',
      expected: 'แจ้งเตือน Outstanding Growth Alert (+10)',
      actual: `Score ${t4.risk_score} · Growth +${t4.outstanding_growth_pct?.toFixed(1)}%`,
      passed: t4.risk_score === 10 && t4.alert_reasons.some((r) => r.rule_code === 'GROWTH_GT_20'),
      score: t4.risk_score,
      level: t4.risk_level,
      urgent: t4.urgent_review,
      quality: t4.data_quality_status,
    },
    {
      id: 'TC-05',
      title: 'ข้อมูลจำเป็นหายไป',
      input_summary: 'debtor_name ว่าง และ credit_limit เป็น NaN',
      expected: 'ไม่คำนวณคะแนนเป็น 0 และระบุ DATA_INVALID',
      actual: `Score ${t5.risk_score === null ? 'null' : t5.risk_score} · Status ${t5.data_quality_status}`,
      passed: t5.risk_score === null && t5.data_quality_status === 'DATA_INVALID',
      score: t5.risk_score,
      level: t5.risk_level,
      urgent: t5.urgent_review,
      quality: t5.data_quality_status,
    },
    {
      id: 'TC-06',
      title: 'ค่าเป็นลบ / รูปแบบผิด',
      input_summary: 'DPD = -5 และ outstanding_balance = -100,000',
      expected: 'แยกเป็นรายการผิดพลาด (DATA_INVALID)',
      actual: `Status ${t6.data_quality_status} · พบ ${t6.data_quality_errors.length} ข้อผิดพลาด`,
      passed: t6.data_quality_status === 'DATA_INVALID' && t6.data_quality_errors.length >= 2,
      score: t6.risk_score,
      level: t6.risk_level,
      urgent: t6.urgent_review,
      quality: t6.data_quality_status,
    },
    {
      id: 'TC-07',
      title: 'DPD > 90 วัน (Urgent Review Trigger)',
      input_summary: 'DPD = 95 วัน',
      expected: 'Score 50 (จากช่วง >60) และตั้ง urgent_review = true',
      actual: `Score ${t7.risk_score} · urgent_review = ${t7.urgent_review}`,
      passed: t7.risk_score === 50 && t7.urgent_review === true,
      score: t7.risk_score,
      level: t7.risk_level,
      urgent: t7.urgent_review,
      quality: t7.data_quality_status,
    },
    {
      id: 'TC-08',
      title: 'กรณีเจ้าหน้าที่ปรับระดับ (จำลอง Human-in-the-loop)',
      input_summary: 'DPD 35 วัน + CF 0.84x (ระบบให้ HIGH 65)',
      expected: 'ระบบออกคำแนะนำเท่านั้น ไม่ล็อกสถานะ NPL อัตโนมัติ',
      actual: `Score ${t8.risk_score} · Level ${t8.risk_level} · รองรับ ADJUSTED ในหน้า Officer Review`,
      passed: t8.risk_score === 65 && t8.risk_level === 'HIGH' && t8.recommended_action.length > 0,
      score: t8.risk_score,
      level: t8.risk_level,
      urgent: t8.urgent_review,
      quality: t8.data_quality_status,
    },
  ];
}
