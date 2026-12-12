/*!
 * N잡·프리랜서 3.3% 환급 & 종소세 계산소 — 계산 엔진
 * 2025년 귀속(2026년 5월 신고) 기준. 순수 함수만 두고 화면과 분리했습니다.
 * 근거: 소득세법 제55조 세율, 국세청 고시 제2026-14호(2025년 귀속 경비율),
 *       소득세법 시행령 제143조, 국민건강보험공단 2026년 보험료율 안내.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.FreelanceTax = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ============================================================
     상수 — 2025년 귀속 / 2026년 보험료율
     ============================================================ */

  var YEAR = '2025년 귀속(2026년 5월 신고)';

  /* 종합소득세 기본세율 (2023~2025년 귀속) */
  var BRACKETS = [
    { limit: 14000000, rate: 0.06, prog: 0 },
    { limit: 50000000, rate: 0.15, prog: 1260000 },
    { limit: 88000000, rate: 0.24, prog: 5760000 },
    { limit: 150000000, rate: 0.35, prog: 15440000 },
    { limit: 300000000, rate: 0.38, prog: 19940000 },
    { limit: 500000000, rate: 0.40, prog: 25940000 },
    { limit: 1000000000, rate: 0.42, prog: 35940000 },
    { limit: Infinity, rate: 0.45, prog: 65940000 }
  ];

  var RATES = {
    local: 0.1,              /* 지방소득세 = 소득세액의 10% */
    withholdingIncome: 0.03, /* 사업소득 원천징수 3% */
    withholdingLocal: 0.003, /* 지방소득세 0.3% */
    withholding: 0.033,
    basicDeduction: 1500000, /* 인적공제 1인당 */
    elderlyExtra: 1000000,   /* 경로우대 추가공제(70세 이상) */
    disabledExtra: 2000000,  /* 장애인 추가공제 */
    standardCredit: 70000,   /* 표준세액공제 */
    pensionLimit: 9000000,   /* 연금계좌 세액공제 납입한도(연금저축+IRP 합산) */
    pensionRateLow: 0.165,   /* 종합소득 4,500만원 이하 */
    pensionRateHigh: 0.132,
    pensionThreshold: 45000000,
    yellowLimit: 5000000,    /* 노란우산공제 소득공제 한도(소규모 사업자) */
    childFirst: 150000,      /* 자녀세액공제 1명 */
    childSecond: 350000,     /* 2명 */
    childEach: 300000,       /* 3명째부터 1명당 추가 */
    healthRate: 0.0719,      /* 2026년 건강보험료율 */
    ltcRate: 0.009448,       /* 2026년 장기요양보험료율 */
    healthFloor: 20160,      /* 지역가입자 월 보험료 하한(건강보험료) */
    healthCeil: 4591740,     /* 지역가입자 월 보험료 상한(건강보험료) */
    dependentIncomeLimit: 20000000 /* 피부양자 소득 기준(연 2,000만원) */
  };

  /* 업종별 경비율 — 국세청 고시 제2026-14호(2025년 귀속) 표에서 그대로 옮겼습니다.
     simple=단순경비율, base=기준경비율 기본율, extra=초과율, group=단순경비율 적용 기준 수입금액 */
  var INDUSTRIES = [
    { code: '940909', name: '컴퓨터프로그래머 (인적용역)', simple: 64.1, base: 49.7, extra: 17.4, group: 3600 },
    { code: '722000', name: '응용 소프트웨어 개발·공급', simple: 75.2, base: 24.7, extra: 0, group: 3600 },
    { code: '749910', name: '시각디자인', simple: 78.8, base: 19.1, extra: 0, group: 2400 },
    { code: '749915', name: '제품디자인', simple: 82.0, base: 21.0, extra: 0, group: 2400 },
    { code: '749902', name: '번역 및 통역', simple: 77.5, base: 26.3, extra: 0, group: 2400 },
    { code: '940100', name: '작가 (인적용역)', simple: 58.7, base: 42.2, extra: 7.2, group: 3600 },
    { code: '940306', name: '1인미디어콘텐츠창작자 (인적용역)', simple: 64.1, base: 49.7, extra: 12.1, group: 3600 },
    { code: '940903', name: '재단사 및 학원강사 (인적용역)', simple: 61.7, base: 46.4, extra: 15.4, group: 3600 },
    { code: '940600', name: '자문·감독·지도료·고문료 (인적용역)', simple: 58.4, base: 41.8, extra: 7.6, group: 3600 },
    { code: '741400', name: '경영컨설팅', simple: 77.3, base: 23.1, extra: 0, group: 2400 },
    { code: '743002', name: '광고대행', simple: 79.3, base: 27.6, extra: 0, group: 2400 },
    { code: '749402', name: '상업사진', simple: 87.1, base: 27.4, extra: 0, group: 2400 },
    { code: '525101', name: '전자상거래업 (온라인 판매)', simple: 86.0, base: 11.4, extra: 0, group: 6000 },
    { code: '525104', name: 'SNS마켓', simple: 86.0, base: 10.4, extra: 0, group: 6000 },
    { code: '930925', name: '기타 개인서비스', simple: 86.8, base: 21.9, extra: 0, group: 2400 }
  ];

  var SIMPLE_GATE = { 6000: '6,000만원', 3600: '3,600만원', 2400: '2,400만원' };
  var HUMAN_THRESHOLD = 40000000; /* 인적용역(940***) 단순경비율 기본율 구간 */

  /* ============================================================
     숫자 도구
     ============================================================ */

  function num(v) {
    if (typeof v === 'number') { return isFinite(v) ? v : 0; }
    if (v === null || v === undefined) { return 0; }
    var s = String(v).replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, num(v))); }
  function round(n) { return Math.round(num(n)); }
  function floorWon(n) { return Math.floor(num(n) / 10) * 10; }
  function comma(n) {
    var v = round(n);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return comma(n) + '원'; }
  function manwon(n) {
    var v = round(num(n));
    if (Math.abs(v) >= 100000000) {
      var eok = Math.floor(Math.abs(v) / 100000000);
      var rest = Math.abs(v) % 100000000;
      var man = Math.round(rest / 10000);
      return (v < 0 ? '-' : '') + eok + '억' + (man ? ' ' + comma(man) + '만' : '') + '원';
    }
    return comma(v / 10000) + '만원';
  }
  function pct(x, digits) {
    var d = (digits === undefined) ? 2 : digits;
    var v = num(x) * 100;
    var r = Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '%';
  }

  /* ============================================================
     세율
     ============================================================ */

  function bracketOf(base) {
    var b = Math.max(0, round(base));
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].limit) {
        return { base: b, rate: BRACKETS[i].rate, prog: BRACKETS[i].prog,
                 tax: Math.max(0, round(b * BRACKETS[i].rate - BRACKETS[i].prog)) };
      }
    }
    return { base: b, rate: 0.45, prog: 65940000, tax: Math.max(0, round(b * 0.45 - 65940000)) };
  }

  /* 근로소득공제 (소득세법 제47조) — 한도 2,000만원 */
  function wageDeduction(salary) {
    var s = Math.max(0, num(salary));
    var d;
    if (s <= 5000000) { d = s * 0.7; }
    else if (s <= 15000000) { d = 3500000 + (s - 5000000) * 0.4; }
    else if (s <= 45000000) { d = 7500000 + (s - 15000000) * 0.15; }
    else if (s <= 100000000) { d = 12000000 + (s - 45000000) * 0.05; }
    else { d = 14750000 + (s - 100000000) * 0.02; }
    return round(Math.min(d, 20000000));
  }

  function wageTaxCredit(tax, salary) {
    var t = Math.max(0, num(tax));
    var credit = t <= 1300000 ? t * 0.55 : 715000 + (t - 1300000) * 0.3;
    var cap = salary <= 33000000 ? 740000
      : salary <= 70000000 ? 660000
      : salary <= 120000000 ? 500000 : 200000;
    return round(Math.min(credit, cap));
  }

  function childCredit(children) {
    var n = Math.max(0, Math.floor(num(children)));
    if (n === 0) { return 0; }
    if (n === 1) { return RATES.childFirst; }
    if (n === 2) { return RATES.childSecond; }
    return RATES.childSecond + (n - 2) * RATES.childEach;
  }

  /* ============================================================
     사업소득 — 경비율 적용
     ============================================================ */

  function industryOf(code) {
    for (var i = 0; i < INDUSTRIES.length; i++) {
      if (INDUSTRIES[i].code === code) { return INDUSTRIES[i]; }
    }
    return null;
  }

  function isHuman(code) { return String(code).indexOf('940') === 0; }

  /**
   * @param {object} o
   *   revenue  연간 수입금액(세전)
   *   mode     'simple' | 'standard' | 'book'
   *   code     업종코드 (INDUSTRIES)
   *   simpleRate / baseRate / extraRate  직접 입력 시(%)
   *   mainExpense  주요경비(기준경비율) 또는 실제 경비(장부)
   */
  function expenseOf(o) {
    var rev = Math.max(0, num(o.revenue));
    var ind = industryOf(o.code);
    var mode = o.mode || 'simple';
    var result = { revenue: rev, mode: mode, code: o.code || '', industry: ind ? ind.name : '직접 입력',
                   expense: 0, income: 0, rule: '' };

    if (mode === 'book') {
      result.expense = Math.max(0, num(o.mainExpense));
      result.rule = '장부(실제 경비) — 입력한 경비를 그대로 뺍니다.';
    } else if (mode === 'standard') {
      var baseRate = (o.baseRate !== undefined && o.baseRate !== '') ? num(o.baseRate) : (ind ? ind.base : 0);
      var extraRate = (o.extraRate !== undefined && o.extraRate !== '') ? num(o.extraRate) : (ind ? ind.extra : 0);
      var main = Math.max(0, num(o.mainExpense));
      var extraPart = Math.max(0, rev - HUMAN_THRESHOLD) * extraRate / 100;
      result.expense = round(main + rev * baseRate / 100 + extraPart);
      result.baseRate = baseRate;
      result.extraRate = extraRate;
      result.mainExpense = main;
      result.rule = '기준경비율 — 주요경비 ' + won(main) + ' + 수입 × ' + baseRate + '%'
        + (extraRate ? ' + 4,000만원 초과분 × ' + extraRate + '%' : '');
    } else {
      var sRate = (o.simpleRate !== undefined && o.simpleRate !== '') ? num(o.simpleRate) : (ind ? ind.simple : 0);
      if (isHuman(o.code)) {
        var first = Math.min(rev, HUMAN_THRESHOLD);
        var over = Math.max(0, rev - HUMAN_THRESHOLD);
        var sExtra = (o.extraRate !== undefined && o.extraRate !== '') ? num(o.extraRate) : (ind ? ind.extra : 0);
        result.expense = round(first * sRate / 100 + over * sExtra / 100);
        result.simpleRate = sRate;
        result.extraRate = sExtra;
        result.rule = '단순경비율(인적용역) — 4,000만원까지 ' + sRate + '%, 초과분 ' + sExtra + '%';
      } else {
        result.expense = round(rev * sRate / 100);
        result.simpleRate = sRate;
        result.rule = '단순경비율 — 수입 × ' + sRate + '%';
      }
    }
    result.expense = Math.max(0, Math.min(result.expense, rev));
    result.income = Math.max(0, rev - result.expense);
    return result;
  }

  /* ============================================================
     공제 묶음
     ============================================================ */

  function deductionsOf(o, income) {
    var dependents = Math.max(0, num(o.dependents));
    var elderly = Math.max(0, num(o.elderly));
    var disabled = Math.max(0, num(o.disabled));
    var basic = RATES.basicDeduction * (1 + dependents + elderly + disabled);
    var extra = elderly * RATES.elderlyExtra + disabled * RATES.disabledExtra;
    var pension = Math.max(0, num(o.pension));
    var health = Math.max(0, num(o.healthFee));
    var yellow = Math.min(Math.max(0, num(o.yellow)), RATES.yellowLimit);

    var total = basic + extra + pension + health + yellow;
    return {
      dependents: dependents, elderly: elderly, disabled: disabled,
      basic: basic, extra: extra, pension: pension, health: health, yellow: yellow,
      total: round(total), capped: false, income: income
    };
  }

  function creditsOf(o, base) {
    var income = base; /* 연금계좌 공제율은 종합소득금액 기준 */
    var save = Math.min(Math.max(0, num(o.pensionSave)), RATES.pensionLimit);
    var rate = num(o.grossIncome) <= RATES.pensionThreshold ? RATES.pensionRateLow : RATES.pensionRateHigh;
    var pensionCredit = round(save * rate);
    var child = childCredit(o.children);
    var standard = RATES.standardCredit;
    return {
      pensionSave: save, pensionRate: rate, pension: pensionCredit,
      child: child, children: Math.max(0, num(o.children)),
      standard: standard, total: round(standard + pensionCredit + child)
    };
  }

  /* ============================================================
     ① 프리랜서·N잡러 3.3% 환급·종소세
     ============================================================ */

  function calcFreelance(input) {
    var o = input || {};
    var inc = expenseOf(o);
    var gross = inc.income; /* 사업소득금액 */
    var ded = deductionsOf(o, gross);
    var base = Math.max(0, gross - ded.total);
    var br = bracketOf(base);
    var grossTax = br.tax;
    var cr = creditsOf({ pensionSave: o.pensionSave, children: o.children, grossIncome: gross }, base);
    var incomeTax = Math.max(0, grossTax - cr.total);
    var localTax = round(incomeTax * RATES.local);

    var paidIncome = round(inc.revenue * RATES.withholdingIncome);
    var paidLocal = round(inc.revenue * RATES.withholdingLocal);
    var paid = paidIncome + paidLocal;

    var refundIncome = paidIncome - incomeTax;
    var refundLocal = paidLocal - localTax;
    var refund = refundIncome + refundLocal;

    return {
      year: YEAR,
      industry: inc.industry, code: inc.code, mode: inc.mode, rule: inc.rule,
      revenue: inc.revenue, expense: inc.expense, income: gross,
      expenseRatio: inc.revenue ? inc.expense / inc.revenue : 0,
      deductions: ded, base: base,
      grossTax: grossTax, bracketRate: br.rate, prog: br.prog,
      credits: cr, incomeTax: incomeTax, localTax: localTax,
      determined: incomeTax + localTax,
      paid: paid, paidIncome: paidIncome, paidLocal: paidLocal,
      refund: refund, refundIncome: refundIncome, refundLocal: refundLocal,
      effectiveRate: inc.revenue ? (incomeTax + localTax) / inc.revenue : 0,
      marginalRate: br.rate,
      /* 세액공제를 하나도 못 받았을 때와 비교 */
      noCreditTax: Math.max(0, grossTax) ,
      hasData: inc.revenue > 0
    };
  }

  /* ============================================================
     ② 직장인 부업 합산 종합소득세
     ============================================================ */

  function sideScenario(o, withSide) {
    var salary = Math.max(0, num(o.salary));
    var wd = wageDeduction(salary);
    var wageIncome = Math.max(0, salary - wd);

    var side = withSide ? expenseOf({
      revenue: o.sideRevenue, mode: o.mode, code: o.code,
      simpleRate: o.simpleRate, baseRate: o.baseRate, extraRate: o.extraRate,
      mainExpense: o.sideExpense
    }) : { revenue: 0, expense: 0, income: 0, rule: '' };

    var gross = wageIncome + side.income;
    var dependents = Math.max(0, num(o.dependents));
    var basic = RATES.basicDeduction * (1 + dependents);
    var insurance = withSide
      ? Math.max(0, num(o.insurance))
      : Math.max(0, num(o.insurance));
    var pension = Math.max(0, num(o.pension));
    var yellow = Math.min(Math.max(0, num(o.yellow)), RATES.yellowLimit);
    var dedTotal = basic + insurance + pension + yellow;
    var base = Math.max(0, gross - dedTotal);
    var br = bracketOf(base);

    var save = Math.min(Math.max(0, num(o.pensionSave)), RATES.pensionLimit);
    var rate = gross <= RATES.pensionThreshold ? RATES.pensionRateLow : RATES.pensionRateHigh;
    var pensionCredit = round(save * rate);
    var child = childCredit(o.children);
    var wageCredit = wageTaxCredit(br.tax, salary);
    var creditTotal = Math.min(br.tax, RATES.standardCredit + pensionCredit + child + wageCredit);
    var incomeTax = Math.max(0, br.tax - creditTotal);
    var localTax = round(incomeTax * RATES.local);

    return {
      salary: salary, wageDeduction: wd, wageIncome: wageIncome,
      side: side, gross: gross, basic: basic, insurance: insurance,
      pension: pension, yellow: yellow, dedTotal: round(dedTotal),
      base: base, grossTax: br.tax, bracketRate: br.rate,
      credit: { wage: wageCredit, standard: RATES.standardCredit, pension: pensionCredit,
                child: child, total: round(creditTotal) },
      incomeTax: incomeTax, localTax: localTax, determined: incomeTax + localTax
    };
  }

  function calcSideJob(input) {
    var o = input || {};
    var only = sideScenario(o, false);
    var both = sideScenario(o, true);
    var paidSide = round(both.side.revenue * RATES.withholdingIncome);
    var paidSideLocal = round(both.side.revenue * RATES.withholdingLocal);
    var alreadyPaid = only.determined + paidSide + paidSideLocal;
    var due = both.determined - alreadyPaid;

    return {
      year: YEAR,
      only: only, both: both,
      sideIncome: both.side.income, sideRevenue: both.side.revenue, sideExpense: both.side.expense,
      sideRule: both.side.rule, industry: both.side.industry,
      increaseTax: both.determined - only.determined,
      paidSide: paidSide + paidSideLocal,
      alreadyPaid: alreadyPaid,
      due: due,
      hasData: num(o.salary) > 0 || num(o.sideRevenue) > 0,
      effectiveRate: both.gross ? both.determined / both.gross : 0
    };
  }

  /* ============================================================
     ③ 지역가입자 건보료 변동
     ============================================================ */

  function healthOf(income) {
    var annual = Math.max(0, num(income));
    var monthIncome = annual / 12;
    var raw = round(monthIncome * RATES.healthRate);
    var base = raw;
    var flooredFlag = false;
    if (raw < RATES.healthFloor) { base = RATES.healthFloor; flooredFlag = true; }
    if (base > RATES.healthCeil) { base = RATES.healthCeil; }
    var ltc = round(base * (RATES.ltcRate / RATES.healthRate));
    return {
      annual: annual,
      monthlyIncome: round(monthIncome),
      incomePremium: base,
      rawPremium: raw,
      floored: flooredFlag,
      ltc: ltc,
      total: base + ltc,
      annualTotal: (base + ltc) * 12,
      rate: RATES.healthRate,
      ltcRatio: RATES.ltcRate / RATES.healthRate
    };
  }

  function calcHealth(input) {
    var o = input || {};
    var now = healthOf(o.income);
    var prev = healthOf(o.prevIncome);
    var spread = [12000000, 20000000, 30000000, 50000000, 80000000, 120000000].map(function (v) {
      var h = healthOf(v);
      return { income: v, premium: h.incomePremium, ltc: h.ltc, total: h.total, annual: h.annualTotal };
    });
    return {
      now: now, prev: prev,
      deltaMonthly: now.total - prev.total,
      deltaAnnual: (now.total - prev.total) * 12,
      dependent: {
        limit: RATES.dependentIncomeLimit,
        over: now.annual > RATES.dependentIncomeLimit,
        remaining: RATES.dependentIncomeLimit - now.annual
      },
      spread: spread,
      hasData: now.annual > 0
    };
  }

  /* ============================================================
     복사용 텍스트
     ============================================================ */

  function reportFreelance(r) {
    if (!r || !r.hasData) { return ''; }
    var lines = [];
    lines.push('[3.3% 환급·종소세] 수입 ' + won(r.revenue) + ' → ' + (r.refund >= 0 ? '환급 ' : '추가납부 ') + won(Math.abs(r.refund)));
    lines.push('· 업종: ' + r.industry + (r.code ? ' (' + r.code + ')' : ''));
    lines.push('· 필요경비: ' + won(r.expense) + ' (' + pct(r.expenseRatio, 1) + ')');
    lines.push('· 사업소득금액: ' + won(r.income));
    lines.push('· 소득공제: ' + won(r.deductions.total) + ' (인적 ' + won(r.deductions.basic + r.deductions.extra) + ' · 연금 ' + won(r.deductions.pension) + ' · 건보 ' + won(r.deductions.health) + ' · 노란우산 ' + won(r.deductions.yellow) + ')');
    lines.push('· 과세표준: ' + won(r.base) + ' → 산출세액 ' + won(r.grossTax) + ' (' + pct(r.bracketRate, 0) + ')');
    lines.push('· 세액공제: ' + won(r.credits.total) + ' → 결정세액 ' + won(r.determined) + ' (지방세 포함)');
    lines.push('· 기납부 3.3%: ' + won(r.paid));
    lines.push('· 결과: ' + (r.refund >= 0 ? '환급 ' : '추가납부 ') + won(Math.abs(r.refund)));
    lines.push('— N잡·프리랜서 3.3% 환급 & 종소세 계산소 · ydnhayla.github.io/freelance-tax-lab');
    return lines.join('\n');
  }

  function reportSide(r) {
    if (!r || !r.hasData) { return ''; }
    var lines = [];
    lines.push('[부업 합산] 부업 수입 ' + won(r.sideRevenue) + ' → ' + (r.due >= 0 ? '추가납부 ' : '환급 ') + won(Math.abs(r.due)));
    lines.push('· 부업 소득금액: ' + won(r.sideIncome) + ' (' + r.industry + ')');
    lines.push('· 근로소득금액: ' + won(r.both.wageIncome) + ' (총급여 ' + won(r.both.salary) + ' − 근로소득공제 ' + won(r.both.wageDeduction) + ')');
    lines.push('· 합산 과세표준: ' + won(r.both.base) + ' → 산출세액 ' + won(r.both.grossTax));
    lines.push('· 근로만 결정세액: ' + won(r.only.determined) + ' → 합산 결정세액 ' + won(r.both.determined));
    lines.push('· 세금 증가분: ' + won(r.increaseTax));
    lines.push('· 부업 3.3% 기납부: ' + won(r.paidSide));
    lines.push('· 5월에 낼 돈: ' + (r.due >= 0 ? '추가납부 ' : '환급 ') + won(Math.abs(r.due)));
    lines.push('— N잡·프리랜서 3.3% 환급 & 종소세 계산소 · ydnhayla.github.io/freelance-tax-lab');
    return lines.join('\n');
  }

  function reportHealth(r) {
    if (!r || !r.hasData) { return ''; }
    var lines = [];
    lines.push('[지역가입자 건보료] 연 소득 ' + won(r.now.annual) + ' → 월 ' + won(r.now.total) + ' (연 ' + won(r.now.annualTotal) + ')');
    lines.push('· 소득분 건보료: ' + won(r.now.incomePremium) + (r.now.floored ? ' (하한 적용)' : ''));
    lines.push('· 장기요양보험료: ' + won(r.now.ltc));
    lines.push('· 이전 소득 ' + won(r.prev.annual) + ' 대비: 월 ' + (r.deltaMonthly >= 0 ? '+' : '−') + won(Math.abs(r.deltaMonthly)) + ' (연 ' + (r.deltaAnnual >= 0 ? '+' : '−') + won(Math.abs(r.deltaAnnual)) + ')');
    lines.push('· 피부양자 소득 기준(연 2,000만원): ' + (r.dependent.over ? '초과 — 유지 어려움' : '이내 (' + won(r.dependent.remaining) + ' 여유)'));
    lines.push('— N잡·프리랜서 3.3% 환급 & 종소세 계산소 · ydnhayla.github.io/freelance-tax-lab');
    return lines.join('\n');
  }

  return {
    YEAR: YEAR,
    BRACKETS: BRACKETS,
    RATES: RATES,
    INDUSTRIES: INDUSTRIES,
    SIMPLE_GATE: SIMPLE_GATE,
    HUMAN_THRESHOLD: HUMAN_THRESHOLD,
    num: num, clamp: clamp, round: round, floorWon: floorWon,
    comma: comma, won: won, manwon: manwon, pct: pct,
    bracketOf: bracketOf,
    wageDeduction: wageDeduction,
    wageTaxCredit: wageTaxCredit,
    childCredit: childCredit,
    industryOf: industryOf,
    isHuman: isHuman,
    expenseOf: expenseOf,
    healthOf: healthOf,
    calcFreelance: calcFreelance,
    calcSideJob: calcSideJob,
    calcHealth: calcHealth,
    reportFreelance: reportFreelance,
    reportSide: reportSide,
    reportHealth: reportHealth
  };
});
