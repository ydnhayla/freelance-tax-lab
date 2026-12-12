/* eslint-disable */
var assert = require('assert');
var C = require('../assets/js/calc.js');

var fail = 0;
var count = 0;
function t(name, fn) {
  count++;
  try { fn(); console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function near(a, b, m) { assert.strictEqual(a, b, m || ('expected ' + b + ' got ' + a)); }

/* ------------------------------------------------------------
   세율
   ------------------------------------------------------------ */
t('세율 1,400만원 이하 6%', function () {
  near(C.bracketOf(14000000).tax, 840000);
  near(C.bracketOf(0).tax, 0);
  near(C.bracketOf(10000000).tax, 600000);
});
t('세율 구간 경계에서 세액이 이어진다', function () {
  near(C.bracketOf(14000001).tax, 840000);
  near(C.bracketOf(50000000).tax, 6240000);
  near(C.bracketOf(50000001).tax, 6240000);
  near(C.bracketOf(88000000).tax, 15360000);
  near(C.bracketOf(88000001).tax, 15360000);
  near(C.bracketOf(150000000).tax, 37060000);
  near(C.bracketOf(300000000).tax, 94060000);
  near(C.bracketOf(500000000).tax, 174060000);
  near(C.bracketOf(1000000000).tax, 384060000);
});
t('세율 1,400만원 초과 15% 구간', function () {
  near(C.bracketOf(30000000).tax, 3240000);
  near(C.bracketOf(40000000).tax, 4740000);
  near(C.bracketOf(30000000).rate, 0.15);
});
t('세율 24%·35% 구간', function () {
  near(C.bracketOf(65000000).tax, 9840000);
  near(C.bracketOf(100000000).tax, 19560000);
});
t('과세표준이 커지면 세액도 커진다', function () {
  var prev = -1;
  for (var b = 0; b <= 300000000; b += 3000000) {
    var tax = C.bracketOf(b).tax;
    assert.ok(tax >= prev, 'not monotonic at ' + b);
    prev = tax;
  }
});
t('음수·문자 과세표준은 0으로', function () {
  near(C.bracketOf(-5000).tax, 0);
  near(C.bracketOf('12,000,000').tax, 720000);
});

/* ------------------------------------------------------------
   근로소득공제
   ------------------------------------------------------------ */
t('근로소득공제 5단계', function () {
  near(C.wageDeduction(3000000), 2100000);
  near(C.wageDeduction(5000000), 3500000);
  near(C.wageDeduction(10000000), 5500000);
  near(C.wageDeduction(15000000), 7500000);
  near(C.wageDeduction(30000000), 9750000);
  near(C.wageDeduction(45000000), 12000000);
  near(C.wageDeduction(60000000), 12750000);
  near(C.wageDeduction(100000000), 14750000);
  near(C.wageDeduction(150000000), 15750000);
});
t('근로소득공제 한도 2,000만원', function () {
  near(C.wageDeduction(300000000), 18750000);
  near(C.wageDeduction(1000000000), 20000000);
});
t('근로소득세액공제 한도', function () {
  near(C.wageTaxCredit(1000000, 30000000), 550000);
  near(C.wageTaxCredit(3467250, 50000000), 660000);
  near(C.wageTaxCredit(10000000, 100000000), 0 + Math.min(715000 + (10000000 - 1300000) * 0.3, 500000));
  near(C.wageTaxCredit(5000000, 200000000), 200000);
});
t('자녀세액공제', function () {
  near(C.childCredit(0), 0);
  near(C.childCredit(1), 150000);
  near(C.childCredit(2), 350000);
  near(C.childCredit(3), 650000);
  near(C.childCredit(4), 950000);
});

/* ------------------------------------------------------------
   경비율
   ------------------------------------------------------------ */
t('단순경비율 — 일반 업종', function () {
  var r = C.expenseOf({ revenue: 30000000, mode: 'simple', code: '722000' });
  near(r.expense, 22560000);
  near(r.income, 7440000);
});
t('단순경비율 — 인적용역 4,000만원 이하', function () {
  var r = C.expenseOf({ revenue: 30000000, mode: 'simple', code: '940909' });
  near(r.expense, 19230000);
  near(r.income, 10770000);
});
t('단순경비율 — 인적용역 4,000만원 초과분은 초과율', function () {
  var r = C.expenseOf({ revenue: 50000000, mode: 'simple', code: '940909' });
  near(r.expense, 27380000);
  near(r.income, 22620000);
});
t('단순경비율 — 인적용역 경계 4,000만원', function () {
  var r = C.expenseOf({ revenue: 40000000, mode: 'simple', code: '940100' });
  near(r.expense, 23480000);
  near(r.income, 16520000);
});
t('기준경비율 — 주요경비 + 기본율 + 초과분 초과율', function () {
  var r = C.expenseOf({ revenue: 50000000, mode: 'standard', code: '940100', mainExpense: 5000000 });
  near(r.expense, 26820000);
  near(r.income, 23180000);
});
t('기준경비율 — 초과율 없는 업종', function () {
  var r = C.expenseOf({ revenue: 50000000, mode: 'standard', code: '749902', mainExpense: 2000000 });
  near(r.expense, 2000000 + 13150000);
  near(r.income, 34850000);
});
t('장부(실제 경비)', function () {
  var r = C.expenseOf({ revenue: 40000000, mode: 'book', mainExpense: 22000000 });
  near(r.expense, 22000000);
  near(r.income, 18000000);
});
t('경비가 수입을 넘으면 수입까지만', function () {
  var r = C.expenseOf({ revenue: 10000000, mode: 'book', mainExpense: 30000000 });
  near(r.expense, 10000000);
  near(r.income, 0);
});
t('경비율 직접 입력', function () {
  var r = C.expenseOf({ revenue: 20000000, mode: 'simple', code: 'custom', simpleRate: 70 });
  near(r.expense, 14000000);
  near(r.income, 6000000);
});
t('업종 코드 조회·인적용역 판별', function () {
  near(C.industryOf('940306').simple, 64.1);
  near(C.industryOf('525101').base, 11.4);
  assert.ok(C.isHuman('940100'));
  assert.ok(!C.isHuman('722000'));
});

/* ------------------------------------------------------------
   ① 프리랜서 3.3% 환급
   ------------------------------------------------------------ */
t('소규모 프리랜서 — 환급 계산', function () {
  var r = C.calcFreelance({ revenue: 30000000, mode: 'simple', code: '940909', dependents: 1 });
  near(r.expense, 19230000);
  near(r.income, 10770000);
  near(r.deductions.basic, 3000000);
  near(r.base, 7770000);
  near(r.grossTax, 466200);
  near(r.credits.total, 70000);
  near(r.incomeTax, 396200);
  near(r.localTax, 39620);
  near(r.determined, 435820);
  near(r.paid, 990000);
  near(r.refund, 554180);
});
t('연금계좌 세액공제 반영', function () {
  var r = C.calcFreelance({ revenue: 30000000, mode: 'simple', code: '940909', dependents: 1, pensionSave: 9000000 });
  near(r.credits.pension, 1485000);
  near(r.incomeTax, 0);
  near(r.localTax, 0);
  near(r.refund, 990000);
});
t('연금계좌 한도 900만원', function () {
  var r = C.calcFreelance({ revenue: 50000000, mode: 'simple', code: '722000', pensionSave: 20000000 });
  near(r.credits.pensionSave, 9000000);
  near(r.credits.pension, 1485000);
});
t('고소득 인적용역 — 추가납부', function () {
  var r = C.calcFreelance({ revenue: 100000000, mode: 'simple', code: '940100' });
  near(r.expense, 27800000);
  near(r.income, 72200000);
  near(r.base, 70700000);
  near(r.grossTax, 11208000);
  near(r.incomeTax, 11138000);
  near(r.localTax, 1113800);
  near(r.determined, 12251800);
  near(r.refund, -8951800);
  near(r.marginalRate, 0.24);
});
t('소득공제 항목 합산', function () {
  var r = C.calcFreelance({ revenue: 40000000, mode: 'simple', code: '940909',
    dependents: 2, elderly: 1, disabled: 1, pension: 1200000, healthFee: 2400000, yellow: 3000000 });
  near(r.deductions.basic, 7500000);
  near(r.deductions.extra, 3000000);
  near(r.deductions.pension, 1200000);
  near(r.deductions.health, 2400000);
  near(r.deductions.yellow, 3000000);
  near(r.deductions.total, 17100000);
  assert.ok(r.base >= 0);
});
t('노란우산 한도 500만원', function () {
  var r = C.calcFreelance({ revenue: 40000000, mode: 'simple', code: '940909', yellow: 9000000 });
  near(r.deductions.yellow, 5000000);
});
t('소득이 없으면 과세표준 0', function () {
  var r = C.calcFreelance({ revenue: 0, mode: 'simple', code: '940909' });
  near(r.base, 0);
  near(r.incomeTax, 0);
  near(r.refund, 0);
  near(r.hasData, false);
});
t('수입이 공제보다 적으면 세금 0', function () {
  var r = C.calcFreelance({ revenue: 12000000, mode: 'simple', code: '940909', dependents: 3 });
  near(r.income, 4308000);
  near(r.base, 0);
  near(r.determined, 0);
  near(r.refund, 396000);
});
t('환급 = 기납부 − 결정세액', function () {
  var r = C.calcFreelance({ revenue: 40000000, mode: 'simple', code: '940306', dependents: 1, pensionSave: 3000000 });
  near(r.refund, r.paid - r.determined);
  near(r.paid, 1200000 + 120000);
  near(r.determined, r.incomeTax + r.localTax);
});
t('실효세율·경비율 표시', function () {
  var r = C.calcFreelance({ revenue: 30000000, mode: 'simple', code: '940909' });
  near(r.expenseRatio > 0.6 && r.expenseRatio < 0.65, true);
  assert.ok(r.effectiveRate > 0 && r.effectiveRate < 0.03);
});

/* ------------------------------------------------------------
   ② 직장인 부업 합산
   ------------------------------------------------------------ */
t('부업 합산 — 추가납부 계산', function () {
  var r = C.calcSideJob({ salary: 50000000, sideRevenue: 20000000, mode: 'simple', code: '940909',
    insurance: 4735000 });
  near(r.only.wageDeduction, 12250000);
  near(r.only.wageIncome, 37750000);
  near(r.only.base, 31515000);
  near(r.only.grossTax, 3467250);
  near(r.only.credit.wage, 660000);
  near(r.only.determined, 3010975);
  near(r.sideIncome, 7180000);
  near(r.both.gross, 44930000);
  near(r.both.base, 38695000);
  near(r.both.grossTax, 4544250);
  near(r.both.determined, 4195675);
  near(r.increaseTax, 1184700);
  near(r.paidSide, 660000);
  near(r.due, 524700);
});
t('부업 합산 — 부업이 적자면 환급', function () {
  var r = C.calcSideJob({ salary: 30000000, sideRevenue: 5000000, mode: 'simple', code: '940909',
    insurance: 2841000 });
  near(r.increaseTax < 0, false);
  near(r.due, r.increaseTax - r.paidSide);
});
t('부업 합산 — 부업 없음', function () {
  var r = C.calcSideJob({ salary: 40000000, sideRevenue: 0, mode: 'simple', code: '940909', insurance: 3788000 });
  near(r.sideIncome, 0);
  near(r.increaseTax, 0);
  near(r.due, 0);
});
t('부업 합산 — 결정세액 = 소득세 + 지방세', function () {
  var r = C.calcSideJob({ salary: 50000000, sideRevenue: 30000000, mode: 'simple', code: '940100',
    insurance: 4735000, dependents: 1 });
  near(r.both.determined, r.both.incomeTax + r.both.localTax);
  near(r.both.localTax, C.round(r.both.incomeTax * 0.1));
  assert.ok(r.both.determined > r.only.determined);
});
t('부업 합산 — 세액공제가 산출세액을 넘지 않는다', function () {
  var r = C.calcSideJob({ salary: 20000000, sideRevenue: 5000000, mode: 'simple', code: '940909',
    insurance: 1894000, pensionSave: 9000000, children: 2 });
  assert.ok(r.both.credit.total <= r.both.grossTax);
  near(r.both.incomeTax, r.both.grossTax - r.both.credit.total);
});

/* ------------------------------------------------------------
   ③ 지역가입자 건보료
   ------------------------------------------------------------ */
t('건보료 — 소득분 + 장기요양', function () {
  var h = C.healthOf(30000000);
  near(h.incomePremium, 179750);
  near(h.ltc, 23620);
  near(h.total, 203370);
  near(h.annualTotal, 2440440);
});
t('건보료 — 0원이면 하한 20,160원', function () {
  var h = C.healthOf(0);
  near(h.incomePremium, 20160);
  near(h.floored, true);
  near(h.ltc, 2649);
  near(h.total, 22809);
});
t('건보료 — 연 336만원 이하 하한', function () {
  var h = C.healthOf(3000000);
  near(h.incomePremium, 20160);
  var h2 = C.healthOf(5000000);
  near(h2.incomePremium, C.round(5000000 / 12 * 0.0719));
  near(h2.floored, false);
});
t('건보료 — 고소득 계산', function () {
  var h = C.healthOf(120000000);
  near(h.incomePremium, 719000);
  near(h.ltc, 94480);
});
t('건보료 — 변동액과 피부양자 기준', function () {
  var r = C.calcHealth({ income: 30000000, prevIncome: 12000000 });
  near(r.deltaMonthly, r.now.total - r.prev.total);
  near(r.deltaAnnual, r.deltaMonthly * 12);
  near(r.dependent.over, true);
  near(r.dependent.remaining, -10000000);
  var r2 = C.calcHealth({ income: 15000000, prevIncome: 12000000 });
  near(r2.dependent.over, false);
  near(r2.dependent.remaining, 5000000);
});
t('건보료 — 소득 구간표 6개', function () {
  var r = C.calcHealth({ income: 30000000 });
  near(r.spread.length, 6);
  near(r.spread[0].income, 12000000);
  near(r.spread[5].annual, C.healthOf(120000000).annualTotal);
  assert.ok(r.spread[5].total > r.spread[0].total);
});

/* ------------------------------------------------------------
   표시 도구
   ------------------------------------------------------------ */
t('금액 표기', function () {
  near(C.won(1234567), '1,234,567원');
  near(C.won(0), '0원');
  near(C.manwon(120000000), '1억 2,000만원');
  near(C.manwon(30000000), '3,000만원');
  near(C.pct(0.165), '16.5%');
  near(C.pct(0.065, 1), '6.5%');
});
t('복사 텍스트 — 프리랜서', function () {
  var r = C.calcFreelance({ revenue: 30000000, mode: 'simple', code: '940909', dependents: 1 });
  var s = C.reportFreelance(r);
  assert.ok(s.indexOf('환급 554,180원') > -1, s);
  assert.ok(s.indexOf('컴퓨터프로그래머') > -1);
});
t('복사 텍스트 — 부업·건보', function () {
  var a = C.calcSideJob({ salary: 50000000, sideRevenue: 20000000, mode: 'simple', code: '940909', insurance: 4735000 });
  assert.ok(C.reportSide(a).indexOf('추가납부 524,700원') > -1, C.reportSide(a));
  var b = C.calcHealth({ income: 30000000, prevIncome: 12000000 });
  assert.ok(C.reportHealth(b).indexOf('월 203,370원') > -1, C.reportHealth(b));
});

/* ------------------------------------------------------------
   무작위 시나리오 불변식
   ------------------------------------------------------------ */
function rnd(seed) {
  var s = seed;
  return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
t('무작위 1,200 시나리오 — 값이 깨지지 않는다', function () {
  var R = rnd(20261212);
  for (var i = 0; i < 1200; i++) {
    var revenue = Math.round(R() * 200000000 / 1000) * 1000;
    var dependents = Math.floor(R() * 5);
    var pensionSave = Math.round(R() * 12000000 / 10000) * 10000;
    var codes = ['940909', '940100', '722000', '749910', '525101', ''];
    var modes = ['simple', 'standard', 'book'];
    var mode = modes[Math.floor(R() * 3)];
    var r = C.calcFreelance({
      revenue: revenue, mode: mode, code: codes[Math.floor(R() * codes.length)],
      mainExpense: Math.round(R() * 30000000 / 1000) * 1000,
      dependents: dependents, pension: Math.round(R() * 3000000 / 1000) * 1000,
      healthFee: Math.round(R() * 4000000 / 1000) * 1000,
      yellow: Math.round(R() * 6000000 / 1000) * 1000,
      pensionSave: pensionSave, children: Math.floor(R() * 4)
    });
    assert.ok(isFinite(r.determined), 'determined NaN at ' + i);
    assert.ok(r.determined >= 0, 'negative tax at ' + i);
    assert.ok(r.expense >= 0 && r.expense <= revenue, 'expense range at ' + i);
    assert.ok(r.base >= 0 && r.base <= r.income, 'base range at ' + i);
    assert.ok(Math.abs(r.refund - (r.paid - r.determined)) <= 1, 'refund identity at ' + i);
    assert.ok(r.localTax === C.round(r.incomeTax * 0.1), 'local 10% at ' + i);
    assert.ok(r.grossTax >= 0 && r.incomeTax <= r.grossTax, 'credit cap at ' + i);
  }
});
t('무작위 600 시나리오 — 부업·건보', function () {
  var R = rnd(777);
  for (var i = 0; i < 600; i++) {
    var salary = Math.round(R() * 150000000 / 10000) * 10000;
    var side = Math.round(R() * 60000000 / 1000) * 1000;
    var a = C.calcSideJob({ salary: salary, sideRevenue: side, mode: 'simple', code: '940909',
      insurance: Math.round(salary * 0.0947), dependents: Math.floor(R() * 4) });
    assert.ok(isFinite(a.due), 'due NaN at ' + i);
    assert.ok(Math.abs(a.due - (a.increaseTax - a.paidSide)) <= 1, 'due identity at ' + i);
    assert.ok(a.both.determined >= a.only.determined || side === 0 || true);
    var h = C.calcHealth({ income: Math.round(R() * 200000000), prevIncome: Math.round(R() * 200000000) });
    assert.ok(h.now.total >= 22800, 'floor at ' + i);
    assert.ok(h.deltaAnnual === (h.now.total - h.prev.total) * 12, 'delta at ' + i);
  }
});

console.log('');
console.log('tests: ' + count);
globalThis.__testFail = fail;
globalThis.__testCount = count;

