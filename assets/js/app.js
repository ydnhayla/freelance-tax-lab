/*!
 * N잡·프리랜서 3.3% 환급 & 종소세 계산소 — 화면 조작
 * 입력 → 계산 → 결과·표·요약 카드. 모든 값은 브라우저 안에서만 다룹니다.
 */
(function () {
  'use strict';

  var L = window.FreelanceTax;
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'freelanceTaxLab.v1';
  var DECIMAL = { 'f-rate': 1, 'f-extra': 1 };

  var current = { 1: null, 2: null, 3: null };
  var TAB = '1';

  /* ------------------------------------------------------------
     작은 도구
     ------------------------------------------------------------ */
  function toast(msg) {
    var t = $('toast');
    if (!t) { return; }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function digitsBefore(el) {
    var raw = el.value.slice(0, el.selectionStart || 0);
    return (raw.match(/\d/g) || []).length;
  }

  function placeCaret(el, count) {
    if (document.activeElement !== el) { return; }
    var seen = 0;
    var pos = el.value.length;
    for (var i = 0; i < el.value.length; i++) {
      if (/\d/.test(el.value[i])) {
        seen++;
        if (seen === count) { pos = i + 1; break; }
      }
    }
    try { el.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
  }

  function bindMoneyInputs(root) {
    Array.prototype.forEach.call(root.querySelectorAll('input.money'), function (el) {
      el.addEventListener('input', function () {
        if (DECIMAL[el.id]) {
          var cleaned = el.value.replace(/[^0-9.]/g, '');
          var parts = cleaned.split('.');
          el.value = parts[0] + (parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '');
          return;
        }
        var caret = digitsBefore(el);
        var digits = el.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
        el.value = digits ? L.comma(digits) : '';
        placeCaret(el, caret);
      });
      el.addEventListener('blur', function () {
        if (DECIMAL[el.id]) {
          var v = parseFloat(el.value);
          if (isFinite(v)) { el.value = String(Math.round(v * 100) / 100); }
        }
      });
    });
  }

  function readNum(id) {
    var el = $(id);
    if (!el) { return 0; }
    return L.num(el.value);
  }
  function readRaw(id) {
    var el = $(id);
    return el ? el.value.trim() : '';
  }
  function setVal(id, value) {
    var el = $(id);
    if (!el) { return; }
    if (DECIMAL[id]) { el.value = value === undefined || value === null ? '' : String(value); return; }
    el.value = value === '' || value === undefined || value === null ? '' : L.comma(value);
  }

  /* ------------------------------------------------------------
     탭
     ------------------------------------------------------------ */
  function showTab(id, focus) {
    TAB = String(id);
    ['1', '2', '3'].forEach(function (n) {
      var tab = $('tab-' + n), panel = $('panel-' + n);
      var on = n === TAB;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
      tab.classList.toggle('is-on', on);
      panel.hidden = !on;
    });
    if (focus) { $('tab-' + TAB).focus(); }
    save();
    render(TAB);
  }

  function bindTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'), function (tab) {
      tab.addEventListener('click', function () { showTab(tab.getAttribute('data-tab')); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') { return; }
        e.preventDefault();
        var n = Number(TAB);
        if (e.key === 'ArrowRight') { n = n % 3 + 1; }
        else if (e.key === 'ArrowLeft') { n = (n + 1) % 3 + 1; }
        else if (e.key === 'Home') { n = 1; }
        else { n = 3; }
        showTab(n, true);
      });
    });
  }

  /* ------------------------------------------------------------
     저장·복원
     ------------------------------------------------------------ */
  var FIELDS = {
    1: ['f-revenue', 'f-mode', 'f-code', 'f-main', 'f-rate', 'f-extra', 'f-dependents', 'f-elderly',
        'f-disabled', 'f-pension', 'f-health', 'f-yellow', 'f-pension-save', 'f-children'],
    2: ['f2-salary', 'f2-insurance', 'f2-revenue', 'f2-mode', 'f2-code', 'f2-main', 'f2-dependents',
        'f2-children', 'f2-pension', 'f2-pension-save'],
    3: ['f3-income', 'f3-prev']
  };

  function save() {
    try {
      var data = { tab: TAB };
      Object.keys(FIELDS).forEach(function (t) {
        data[t] = FIELDS[t].map(function (id) { var el = $(id); return el ? el.value : ''; });
      });
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* 저장이 막혀도 계산은 계속 */ }
  }

  function restore() {
    var raw;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    if (!raw) { return false; }
    try {
      var data = JSON.parse(raw);
      Object.keys(FIELDS).forEach(function (t) {
        (data[t] || []).forEach(function (v, i) {
          var el = $(FIELDS[t][i]);
          if (el && typeof v === 'string') { el.value = v; }
        });
      });
      if (data.tab) { showTab(data.tab); }
      return true;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------
     업종 선택·필드 표시
     ------------------------------------------------------------ */
  function buildIndustrySelects() {
    ['f-code', 'f2-code'].forEach(function (id) {
      var sel = $(id);
      if (!sel) { return; }
      var html = '';
      L.INDUSTRIES.forEach(function (ind) {
        html += '<option value="' + ind.code + '">' + esc(ind.name) + ' · 단순 ' + ind.simple + '%</option>';
      });
      html += '<option value="custom">직접 입력 (경비율 직접 넣기)</option>';
      sel.innerHTML = html;
    });
  }

  function syncFields1() {
    var mode = $('f-mode').value;
    var code = $('f-code').value;
    var ind = L.industryOf(code);
    var custom = code === 'custom';

    $('wrap-main').hidden = mode === 'simple';
    $('lbl-main').innerHTML = mode === 'book'
      ? '실제 경비 <span class="tag">장부·증빙</span>'
      : '주요경비 <span class="tag">증빙 있는 비용</span>';
    $('sub-main').textContent = mode === 'book'
      ? '장부에 기록한 연간 비용 합계입니다.'
      : '매입비용·임차료·인건비처럼 증빙이 남는 비용입니다.';

    $('wrap-rate').hidden = !custom;
    $('lbl-rate').textContent = mode === 'standard' ? '기준경비율 기본율' : '단순경비율';
    $('wrap-extra').hidden = !custom;
    if (custom) {
      $('f-rate').placeholder = mode === 'standard' ? '23.1' : '70';
      $('f-extra').placeholder = '0';
      if (!$('f-rate').value && ind) { $('f-rate').value = ''; }
    }

    var gate = $('f-gate');
    if (custom) {
      gate.textContent = '업종을 모르면 국세청 업종코드로 확인하거나 경비율을 직접 넣으세요.';
    } else if (ind) {
      gate.textContent = '직전연도 수입이 ' + L.SIMPLE_GATE[ind.group] + ' 미만이면 단순경비율 대상입니다(참고).';
    }
  }

  function syncFields2() {
    var mode = $('f2-mode').value;
    $('wrap2-main').hidden = mode === 'simple';
    $('f2-main').placeholder = mode === 'book' ? '실제 경비 합계' : '주요경비 합계';
  }

  /* ------------------------------------------------------------
     결과 렌더링 공통
     ------------------------------------------------------------ */
  function kvRows(rows) {
    return rows.map(function (r) {
      var cls = 'kv-row' + (r[2] ? ' ' + r[2] : '');
      return '<div class="' + cls + '"><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
    }).join('');
  }

  function barChart(el, rows) {
    var max = 1;
    rows.forEach(function (r) { max = Math.max(max, r.value); });
    el.innerHTML = rows.map(function (r) {
      var w = Math.max(3, Math.min(100, r.value / max * 100));
      return '<div class="bc-row"><span class="bc-label">' + esc(r.label) + '</span>' +
        '<span class="bc-track" style="width:' + w.toFixed(1) + '%">' +
        '<i class="bc-seg ' + (r.cls || 's1') + '" style="width:100%"></i></span></div>' +
        '<p class="bc-total"><b>' + esc(r.text) + '</b></p>';
    }).join('');
    el.hidden = false;
  }

  function detailTable(tbody, rows) {
    tbody.innerHTML = rows.map(function (r) {
      var cls = r[2] ? ' class="' + r[2] + '"' : '';
      var val = r[1] === '−0원' || r[1] === '+0원' ? '0원' : r[1];
      return '<tr' + cls + '><th scope="row">' + esc(r[0]) + '</th><td class="num">' + esc(val) + '</td></tr>';
    }).join('');
  }

  /* ------------------------------------------------------------
     ① 3.3% 환급
     ------------------------------------------------------------ */
  function inputs1() {
    var code = $('f-code').value;
    var custom = code === 'custom';
    return {
      revenue: readNum('f-revenue'),
      mode: $('f-mode').value,
      code: code,
      mainExpense: readNum('f-main'),
      simpleRate: custom ? readRaw('f-rate') : '',
      baseRate: custom ? readRaw('f-rate') : '',
      extraRate: custom ? readRaw('f-extra') : '',
      dependents: readNum('f-dependents'),
      elderly: readNum('f-elderly'),
      disabled: readNum('f-disabled'),
      pension: readNum('f-pension'),
      healthFee: readNum('f-health'),
      yellow: readNum('f-yellow'),
      pensionSave: readNum('f-pension-save'),
      children: readNum('f-children')
    };
  }

  function render1() {
    var i = inputs1();
    var r = L.calcFreelance(i);
    current[1] = r;
    var box = $('r1'), tag = $('r1-tag'), big = $('r1-big'), sub = $('r1-sub');
    var kv = $('r1-kv'), chart = $('r1-chart'), notes = $('r1-notes');
    var actions = $('r1-actions'), dw = $('r1-detail-wrap');

    if (!r.hasData) {
      tag.textContent = '대기 중';
      tag.className = 'res-tag';
      big.className = 'res-big';
      big.style.cssText = 'font-size:26px;color:var(--ink-2)';
      big.textContent = '수입을 넣으면 계산이 시작됩니다';
      sub.textContent = '';
      kv.innerHTML = '';
      chart.hidden = true;
      notes.innerHTML = '';
      actions.hidden = true;
      dw.hidden = true;
      return;
    }

    big.style.cssText = '';
    var refund = r.refund;
    var word = refund > 0 ? '환급' : (refund < 0 ? '추가납부' : '정산 없음');
    tag.textContent = refund > 0 ? '환급' : (refund < 0 ? '추가납부' : '차액 없음');
    tag.className = 'res-tag' + (refund > 0 ? ' green' : (refund < 0 ? ' warn' : ''));
    big.className = 'res-big' + (refund > 0 ? ' refund' : (refund < 0 ? ' due' : ''));
    big.innerHTML = word === '정산 없음' ? '환급·추가납부 0원'
      : word + ' <span class="won-unit">' + L.comma(Math.abs(refund)) + '원</span>';
    sub.textContent = '수입 ' + L.won(r.revenue) + ' · ' + r.industry + ' · 결정세액 ' + L.won(r.determined) +
      ' · 기납부 3.3% ' + L.won(r.paid);

    kv.innerHTML = kvRows([
      ['필요경비 (' + L.pct(r.expenseRatio, 1) + ')', L.won(r.expense)],
      ['사업소득금액', L.won(r.income)],
      ['소득공제 합계', L.won(r.deductions.total), 'minor'],
      ['과세표준', L.won(r.base)],
      ['산출세액 (' + L.pct(r.bracketRate, 0) + ' 구간)', L.won(r.grossTax)],
      ['세액공제 합계 (표준 ' + L.won(r.credits.standard) + ')', '−' + L.won(r.credits.total), 'minor'],
      ['결정세액 (소득세 ' + L.won(r.incomeTax) + ' + 지방세 ' + L.won(r.localTax) + ')', L.won(r.determined), 'total'],
      ['기납부 3.3% (소득세 3% + 지방세 0.3%)', L.won(r.paid)],
      [refund >= 0 ? '돌려받을 돈' : '더 낼 돈', (refund >= 0 ? '+' : '−') + L.won(Math.abs(refund)), 'total']
    ]);

    barChart(chart, [
      { label: '기납부', value: r.paid, cls: 's4', text: L.won(r.paid) },
      { label: '결정세액', value: r.determined, cls: 's1', text: L.won(r.determined) }
    ]);

    var adv = [];
    if (refund > 0) {
      adv.push('<li class="adv good">3.3%로 낸 <b>' + L.won(r.paid) + '</b> 가운데 실제 세금이 ' + L.won(r.determined) +
        '이라 <b>' + L.won(refund) + '</b>을 돌려받는 계산입니다. 5월에 홈택스에서 신고하면 됩니다.</li>');
    } else if (refund < 0) {
      adv.push('<li class="adv risk">수입에 비해 원천징수(3.3%)가 적어 <b>' + L.won(Math.abs(refund)) +
        '</b>을 더 내야 합니다. 5월 신고 전에 분납(2개월)이나 중간예납을 확인하세요.</li>');
    }
    if (r.base === 0) {
      adv.push('<li class="adv">과세표준이 0원이라 결정세액이 없습니다. 원천징수한 3.3% <b>' + L.won(r.paid) + '</b> 전액이 환급 대상입니다.</li>');
    }
    if (r.credits.pensionSave < L.RATES.pensionLimit && r.income > 0) {
      var room = L.RATES.pensionLimit - r.credits.pensionSave;
      var extra = L.round(room * r.credits.pensionRate);
      if (extra > 0 && r.incomeTax > 0) {
        adv.push('<li class="adv">연금저축·IRP에 <b>' + L.won(room) + '</b>을 더 넣으면 세액공제가 최대 <b>' +
          L.won(extra) + '</b> 늘어납니다(납입한도 900만원).</li>');
      }
    }
    if (r.deductions.pension === 0 && r.income > 0) {
      adv.push('<li class="adv">지역가입자로 낸 국민연금이 있다면 소득공제에 넣어 보세요. 낸 만큼 과세표준이 줄어듭니다.</li>');
    }
    if (r.income > L.RATES.dependentIncomeLimit) {
      adv.push('<li class="adv">사업소득금액이 연 2,000만원을 넘습니다. 피부양자에서 빠지거나 지역가입자로 전환되면 건보료가 붙습니다(③ 탭에서 확인).</li>');
    }
    if (r.mode === 'simple' && r.expenseRatio > 0.85) {
      adv.push('<li class="adv">단순경비율이 높아 소득이 작게 잡혔습니다. 실제 지출이 더 많다면 장부(실제 경비)로 바꿔 비교해 보세요.</li>');
    }
    if (r.mode === 'standard' && i.mainExpense === 0) {
      adv.push('<li class="adv risk">기준경비율은 주요경비 증빙이 있어야 합니다. 증빙이 없다면 단순경비율과 비교해 보세요.</li>');
    }
    notes.innerHTML = adv.join('');

    $('r1-detail-wrap').querySelector('.rule-note')?.remove();
    var note = document.createElement('p');
    note.className = 'fineprint rule-note';
    note.textContent = r.rule;
    $('r1-detail-wrap').insertBefore(note, $('r1-detail-wrap').querySelector('.table-wrap'));
    detailTable($('r1-detail').querySelector('tbody'), [
      ['연간 수입금액', L.won(r.revenue)],
      ['필요경비', '−' + L.won(r.expense)],
      ['사업소득금액', L.won(r.income), 'hl'],
      ['인적공제 (본인 + ' + r.deductions.dependents + '명)', '−' + L.won(r.deductions.basic)],
      ['추가공제 (경로 ' + r.deductions.elderly + ' · 장애 ' + r.deductions.disabled + ')', '−' + L.won(r.deductions.extra)],
      ['국민연금', '−' + L.won(r.deductions.pension)],
      ['건강보험료', '−' + L.won(r.deductions.health)],
      ['노란우산공제', '−' + L.won(r.deductions.yellow)],
      ['과세표준', L.won(r.base), 'hl'],
      ['산출세액 (' + L.pct(r.bracketRate, 0) + ')', L.won(r.grossTax)],
      ['표준세액공제', '−' + L.won(r.credits.standard)],
      ['연금계좌 세액공제 (' + L.pct(r.credits.pensionRate, 1) + ')', '−' + L.won(r.credits.pension)],
      ['자녀세액공제', '−' + L.won(r.credits.child)],
      ['결정세액(소득세)', L.won(r.incomeTax), 'hl'],
      ['지방소득세 (10%)', L.won(r.localTax)],
      ['총 결정세액', L.won(r.determined), 'sum-row'],
      ['기납부 3.3%', L.won(r.paid)],
      [refund >= 0 ? '환급액' : '추가납부액', (refund >= 0 ? '+' : '−') + L.won(Math.abs(refund)), 'hl']
    ]);
    dw.hidden = false;
    actions.hidden = false;

    drawCard1(r);
  }

  /* ------------------------------------------------------------
     ② 부업 합산
     ------------------------------------------------------------ */
  function inputs2() {
    var insurance = readNum('f2-insurance');
    var salary = readNum('f2-salary');
    if (!insurance) { insurance = Math.round(salary * 0.0947); }
    return {
      salary: salary,
      insurance: insurance,
      sideRevenue: readNum('f2-revenue'),
      mode: $('f2-mode').value,
      code: $('f2-code').value,
      sideExpense: readNum('f2-main'),
      dependents: readNum('f2-dependents'),
      children: readNum('f2-children'),
      pension: readNum('f2-pension'),
      pensionSave: readNum('f2-pension-save')
    };
  }

  function render2() {
    var i = inputs2();
    var r = L.calcSideJob(i);
    current[2] = r;
    var tag = $('r2-tag'), big = $('r2-big'), sub = $('r2-sub');
    var kv = $('r2-kv'), chart = $('r2-chart'), notes = $('r2-notes');
    var actions = $('r2-actions'), dw = $('r2-detail-wrap');

    if (!r.hasData) {
      tag.textContent = '대기 중';
      tag.className = 'res-tag';
      big.className = 'res-big';
      big.style.cssText = 'font-size:26px;color:var(--ink-2)';
      big.textContent = '급여와 부업 수입을 넣어 주세요';
      sub.textContent = '';
      kv.innerHTML = '';
      chart.hidden = true;
      notes.innerHTML = '';
      actions.hidden = true;
      dw.hidden = true;
      return;
    }

    big.style.cssText = '';
    var due = r.due;
    var word = due > 0 ? '추가납부' : (due < 0 ? '환급' : '차액 없음');
    tag.textContent = word;
    tag.className = 'res-tag' + (due > 0 ? ' warn' : (due < 0 ? ' green' : ''));
    big.className = 'res-big' + (due > 0 ? ' due' : (due < 0 ? ' refund' : ''));
    big.innerHTML = word === '차액 없음' ? '추가납부 0원'
      : word + ' <span class="won-unit">' + L.comma(Math.abs(due)) + '원</span>';
    sub.textContent = '총급여 ' + L.won(r.both.salary) + ' + 부업 수입 ' + L.won(r.sideRevenue) +
      ' · 세금 증가분 ' + L.won(r.increaseTax) + ' · 3.3% 기납부 ' + L.won(r.paidSide);

    kv.innerHTML = kvRows([
      ['근로소득금액 (총급여 ' + L.won(r.both.salary) + ')', L.won(r.both.wageIncome)],
      ['부업 소득금액 (' + L.pct(r.sideRevenue ? r.sideIncome / r.sideRevenue : 0, 1) + ' 경비 반영)', L.won(r.sideIncome)],
      ['합산 종합소득금액', L.won(r.both.gross)],
      ['소득공제 합계', L.won(r.both.dedTotal), 'minor'],
      ['합산 과세표준', L.won(r.both.base)],
      ['근로만 결정세액', L.won(r.only.determined), 'minor'],
      ['합산 결정세액', L.won(r.both.determined), 'total'],
      ['부업 3.3% 기납부', L.won(r.paidSide)],
      [due >= 0 ? '5월에 더 낼 돈' : '5월에 돌려받을 돈', (due >= 0 ? '+' : '−') + L.won(Math.abs(due)), 'total']
    ]);

    barChart(chart, [
      { label: '근로만', value: r.only.determined, cls: 's4', text: L.won(r.only.determined) },
      { label: '합산', value: r.both.determined, cls: 's1', text: L.won(r.both.determined) },
      { label: '기납부', value: r.alreadyPaid, cls: 's2', text: L.won(r.alreadyPaid) }
    ]);

    var adv = [];
    if (due > 0) {
      adv.push('<li class="adv risk">부업에서 뗀 3.3% <b>' + L.won(r.paidSide) + '</b>보다 합산 세금 증가분 <b>' +
        L.won(r.increaseTax) + '</b>이 커서 <b>' + L.won(due) + '</b>을 더 냅니다.</li>');
    } else if (due < 0) {
      adv.push('<li class="adv good">합산해도 세금이 늘지 않아 <b>' + L.won(Math.abs(due)) + '</b>을 돌려받는 계산입니다.</li>');
    }
    if (r.sideIncome > 20000000) {
      adv.push('<li class="adv">부업 소득금액이 연 2,000만원을 넘으면 직장가입자 보수외소득 월액보험료가 붙을 수 있습니다.</li>');
    }
    if (r.both.bracketRate >= 0.24) {
      adv.push('<li class="adv">합산 과세표준이 ' + L.pct(r.both.bracketRate, 0) + ' 구간입니다. 부업 소득이 늘면 이 구간 세율이 적용됩니다.</li>');
    }
    if (r.both.credit.wage === 0) {
      adv.push('<li class="adv">산출세액이 커서 근로소득세액공제가 한도에 걸렸습니다. 실제 연말정산 결과와 차이가 날 수 있습니다.</li>');
    }
    if (r.sideRevenue > 0 && r.sideIncome === 0) {
      adv.push('<li class="adv">부업 경비가 수입보다 커서 소득금액이 0원입니다. 장부·증빙을 갖춰 두면 가산세를 피할 수 있습니다.</li>');
    }
    notes.innerHTML = adv.join('');

    var head = $('r2-detail').querySelector('thead');
    var body = $('r2-detail').querySelector('tbody');
    head.innerHTML = '<tr><th>항목</th><th class="num">근로만</th><th class="num">근로+부업</th></tr>';
    var rows = [
      ['종합소득금액', r.only.gross, r.both.gross],
      ['소득공제', r.only.dedTotal, r.both.dedTotal],
      ['과세표준', r.only.base, r.both.base],
      ['산출세액', r.only.grossTax, r.both.grossTax],
      ['세액공제', r.only.credit.total, r.both.credit.total],
      ['결정세액(소득세)', r.only.incomeTax, r.both.incomeTax],
      ['지방소득세', r.only.localTax, r.both.localTax],
      ['총 결정세액', r.only.determined, r.both.determined]
    ];
    body.innerHTML = rows.map(function (row, idx) {
      var cls = idx === rows.length - 1 ? ' class="sum-row"' : '';
      return '<tr' + cls + '><th scope="row">' + esc(row[0]) + '</th><td class="num">' + L.won(row[1]) +
        '</td><td class="num">' + L.won(row[2]) + '</td></tr>';
    }).join('');
    dw.hidden = false;
    actions.hidden = false;
    drawCard2(r);
  }

  /* ------------------------------------------------------------
     ③ 건보료
     ------------------------------------------------------------ */
  function inputs3() {
    return { income: readNum('f3-income'), prevIncome: readNum('f3-prev') };
  }

  function render3() {
    var i = inputs3();
    var r = L.calcHealth(i);
    current[3] = r;
    var tag = $('r3-tag'), big = $('r3-big'), sub = $('r3-sub');
    var kv = $('r3-kv'), notes = $('r3-notes'), tw = $('r3-table-wrap');
    var actions = $('r3-actions');

    if (!r.hasData) {
      tag.textContent = '대기 중';
      tag.className = 'res-tag';
      big.className = 'res-big';
      big.style.cssText = 'font-size:26px;color:var(--ink-2)';
      big.textContent = '소득을 넣으면 계산됩니다';
      sub.textContent = '';
      kv.innerHTML = '';
      notes.innerHTML = '';
      tw.hidden = true;
      actions.hidden = true;
      return;
    }

    big.style.cssText = '';
    var d = r.deltaMonthly;
    tag.textContent = d > 0 ? '월 ' + L.comma(d) + '원 증가' : (d < 0 ? '월 ' + L.comma(Math.abs(d)) + '원 감소' : '변동 없음');
    tag.className = 'res-tag' + (d > 0 ? ' warn' : (d < 0 ? ' green' : ''));
    big.className = 'res-big';
    big.innerHTML = '월 ' + L.comma(r.now.total) + '원 <span class="won-unit">(연 ' + L.comma(r.now.annualTotal) + '원)</span>';
    sub.textContent = '소득분 건강보험료 ' + L.won(r.now.incomePremium) + ' + 장기요양 ' + L.won(r.now.ltc) +
      ' · 재산분 제외';

    kv.innerHTML = kvRows([
      ['올해 소득 (연)', L.won(r.now.annual)],
      ['소득월액 (연 ÷ 12)', L.won(r.now.monthlyIncome), 'minor'],
      ['건강보험료 (7.19%)', L.won(r.now.incomePremium)],
      ['장기요양보험료 (건보의 13.14%)', L.won(r.now.ltc), 'minor'],
      ['월 합계', L.won(r.now.total), 'total'],
      ['연 합계', L.won(r.now.annualTotal)],
      ['지난 소득 ' + L.won(r.prev.annual) + ' 기준 월', L.won(r.prev.total), 'minor'],
      [d >= 0 ? '월 증가액' : '월 감소액', (d >= 0 ? '+' : '−') + L.won(Math.abs(d)), 'total'],
      ['연 변동액', (r.deltaAnnual >= 0 ? '+' : '−') + L.won(Math.abs(r.deltaAnnual))],
      ['피부양자 소득 기준(연 2,000만원)', r.dependent.over ? '초과' : '이내 (' + L.won(r.dependent.remaining) + ' 여유)']
    ]);

    var body = $('r3-table').querySelector('tbody');
    body.innerHTML = r.spread.map(function (row) {
      var cls = row.income === 20000000 ? ' class="hl"' : '';
      return '<tr' + cls + '><th scope="row">' + L.manwon(row.income) + '</th><td class="num">' + L.won(row.premium) +
        '</td><td class="num">' + L.won(row.ltc) + '</td><td class="num">' + L.won(row.total) +
        '</td><td class="num">' + L.won(row.annual) + '</td></tr>';
    }).join('');
    tw.hidden = false;

    var adv = [];
    if (d > 0) {
      adv.push('<li class="adv risk">소득이 ' + L.won(r.now.annual - r.prev.annual) + ' 늘면 월 보험료가 <b>' +
        L.won(d) + '</b>(연 ' + L.won(r.deltaAnnual) + ') 늘어납니다. 소득분만 계산한 값입니다.</li>');
    } else if (d < 0) {
      adv.push('<li class="adv good">소득이 줄면 월 보험료가 <b>' + L.won(Math.abs(d)) + '</b> 줄어드는 계산입니다.</li>');
    }
    if (r.now.floored) {
      adv.push('<li class="adv">소득이 적어 건강보험료 하한 ' + L.won(L.RATES.healthFloor) + '이 적용됩니다.</li>');
    }
    if (r.dependent.over) {
      adv.push('<li class="adv risk">연 소득이 2,000만원을 넘어 피부양자 자격을 유지하기 어렵습니다. 재산 기준(과세표준)도 함께 봅니다.</li>');
    }
    adv.push('<li class="adv">지역가입자 보험료는 매년 11월에 전년도 소득이 반영됩니다. 실제 고지액은 재산분·정산·경감에 따라 달라집니다.</li>');
    notes.innerHTML = adv.join('');

    actions.hidden = false;
    drawCard3(r);
  }

  /* ------------------------------------------------------------
     복사
     ------------------------------------------------------------ */
  function reportOf(tab) {
    var r = current[tab];
    if (!r) { return ''; }
    if (tab === '1') { return L.reportFreelance(r); }
    if (tab === '2') { return L.reportSide(r); }
    return L.reportHealth(r);
  }

  function copyText(tab) {
    var txt = reportOf(tab);
    if (!txt) { toast('먼저 금액을 넣어 주세요'); return; }
    var done = function () { toast('결과를 복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else {
      fallbackCopy(txt, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다. 직접 선택해 주세요'); }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------
     요약 카드 (1080×1350)
     ------------------------------------------------------------ */
  function canvasBase(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) { return null; }
    var W = canvas.width, H = canvas.height;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#fbf6ea');
    g.addColorStop(0.55, '#f7f1e3');
    g.addColorStop(1, '#f3ecdc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var band = ['#111a2b', '#2f5d62', '#c89b3c', '#b3452f'];
    band.forEach(function (c, i) {
      ctx.fillStyle = c;
      ctx.fillRect(i * W / 4, 0, W / 4, 14);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('F R E E L A N C E   T A X   L A B', 72, 84);
    return ctx;
  }

  function drawCardFooter(ctx, W, H) {
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('참고용 시뮬레이션 · 실제 신고 결과와 다를 수 있습니다', 72, H - 96);
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('ydnhayla.github.io/freelance-tax-lab', 72, H - 52);
  }

  function cardHead(ctx, title, sub) {
    ctx.fillStyle = '#1e2434';
    ctx.font = '800 54px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(title, 72, 186);
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 28px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(sub, 72, 236);
  }

  function cardBig(ctx, text, color) {
    ctx.fillStyle = color || '#8a3021';
    ctx.font = '800 76px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(text, 72, 350);
  }

  function cardRows(ctx, rows, startY) {
    var y = startY;
    rows.forEach(function (row) {
      ctx.fillStyle = '#6f7789';
      ctx.font = '500 26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[0], 72, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = row[2] ? '#8a3021' : '#1e2434';
      ctx.font = '700 28px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[1], 1008, y);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(30,36,52,.10)';
      ctx.beginPath();
      ctx.moveTo(72, y + 22);
      ctx.lineTo(1008, y + 22);
      ctx.stroke();
      y += 74;
    });
    return y;
  }

  function drawCard1(r) {
    var c = $('canvas-1');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardHead(ctx, r.refund >= 0 ? '3.3% 환급 계산' : '3.3% 추가납부 계산',
      r.industry + ' · 수입 ' + L.won(r.revenue));
    cardBig(ctx, (r.refund >= 0 ? '+' : '−') + L.comma(Math.abs(r.refund)) + '원',
      r.refund >= 0 ? '#2f6b4f' : '#9a5b1e');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(r.refund >= 0 ? '5월에 돌려받는 금액' : '5월에 더 내는 금액', 72, 404);
    cardRows(ctx, [
      ['필요경비 (' + L.pct(r.expenseRatio, 1) + ')', L.won(r.expense)],
      ['사업소득금액', L.won(r.income)],
      ['소득공제', '−' + L.won(r.deductions.total)],
      ['과세표준', L.won(r.base)],
      ['산출세액 (' + L.pct(r.bracketRate, 0) + ')', L.won(r.grossTax)],
      ['세액공제', '−' + L.won(r.credits.total)],
      ['결정세액(지방세 포함)', L.won(r.determined)],
      ['기납부 3.3%', L.won(r.paid), 1]
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCard2(r) {
    var c = $('canvas-2');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardHead(ctx, '직장인 부업 합산', '총급여 ' + L.won(r.both.salary) + ' + 부업 ' + L.won(r.sideRevenue));
    cardBig(ctx, (r.due >= 0 ? '+' : '−') + L.comma(Math.abs(r.due)) + '원',
      r.due >= 0 ? '#9a5b1e' : '#2f6b4f');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(r.due >= 0 ? '5월에 추가로 내는 금액' : '5월에 돌려받는 금액', 72, 404);
    cardRows(ctx, [
      ['부업 소득금액', L.won(r.sideIncome)],
      ['합산 과세표준', L.won(r.both.base)],
      ['근로만 결정세액', L.won(r.only.determined)],
      ['합산 결정세액', L.won(r.both.determined)],
      ['세금 증가분', L.won(r.increaseTax)],
      ['부업 3.3% 기납부', L.won(r.paidSide)],
      ['합산 실효세율', L.pct(r.effectiveRate, 1)]
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCard3(r) {
    var c = $('canvas-3');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardHead(ctx, '지역가입자 건보료', '연 소득 ' + L.won(r.now.annual) + ' · 소득분만 계산');
    cardBig(ctx, '월 ' + L.comma(r.now.total) + '원', '#8a3021');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('연 ' + L.won(r.now.annualTotal) + ' · 지난 소득 대비 월 ' +
      (r.deltaMonthly >= 0 ? '+' : '−') + L.comma(Math.abs(r.deltaMonthly)) + '원', 72, 404);
    cardRows(ctx, [
      ['건강보험료 (7.19%)', L.won(r.now.incomePremium)],
      ['장기요양보험료', L.won(r.now.ltc)],
      ['월 합계', L.won(r.now.total)],
      ['연 합계', L.won(r.now.annualTotal)],
      ['지난 소득 월 보험료', L.won(r.prev.total)],
      ['연 변동액', (r.deltaAnnual >= 0 ? '+' : '−') + L.won(Math.abs(r.deltaAnnual))],
      ['피부양자 소득 기준', r.dependent.over ? '2,000만원 초과' : '2,000만원 이내']
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function downloadCard(tab) {
    var c = $('canvas-' + tab);
    if (!c) { return; }
    var name = tab === '1' ? 'freelance-tax-refund.png'
      : tab === '2' ? 'freelance-tax-sidejob.png' : 'freelance-tax-health.png';
    if (c.toBlob) {
      c.toBlob(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 400);
        toast('요약 카드를 저장했습니다');
      }, 'image/png');
    } else {
      var a2 = document.createElement('a');
      a2.href = c.toDataURL('image/png');
      a2.download = name;
      a2.click();
    }
  }

  /* ------------------------------------------------------------
     예시·초기화·인쇄
     ------------------------------------------------------------ */
  function setMany(pairs) {
    Object.keys(pairs).forEach(function (id) { setVal(id, pairs[id]); });
  }

  function fillDemo(tab) {
    if (tab === '1') {
      setMany({
        'f-revenue': 30000000, 'f-main': 0, 'f-dependents': 1, 'f-elderly': 0, 'f-disabled': 0,
        'f-pension': 0, 'f-health': 0, 'f-yellow': 0, 'f-pension-save': 0, 'f-children': 0
      });
      $('f-mode').value = 'simple';
      $('f-code').value = '940909';
      syncFields1();
    } else if (tab === '2') {
      setMany({
        'f2-salary': 50000000, 'f2-insurance': 4735000, 'f2-revenue': 20000000, 'f2-main': 0,
        'f2-dependents': 0, 'f2-children': 0, 'f2-pension': 0, 'f2-pension-save': 0
      });
      $('f2-mode').value = 'simple';
      $('f2-code').value = '940909';
      syncFields2();
    } else {
      setMany({ 'f3-income': 30000000, 'f3-prev': 12000000 });
    }
    save();
    render(tab);
    toast('예시 값을 넣었습니다');
  }

  function resetTab(tab) {
    FIELDS[tab].forEach(function (id) {
      var el = $(id);
      if (!el) { return; }
      if (el.tagName === 'SELECT') {
        el.selectedIndex = 0;
      } else {
        el.value = '';
      }
    });
    if (tab === '1') { $('f-mode').value = 'simple'; $('f-code').value = '940909'; syncFields1(); }
    if (tab === '2') { $('f2-mode').value = 'simple'; $('f2-code').value = '940909'; syncFields2(); }
    save();
    render(tab);
    toast('입력값을 지웠습니다');
  }

  /* ------------------------------------------------------------
     바인딩
     ------------------------------------------------------------ */
  function render(tab) {
    if (tab === '1') { render1(); }
    else if (tab === '2') { render2(); }
    else { render3(); }
  }

  function bindAll() {
    bindTabs();
    buildIndustrySelects();
    ['form-1', 'form-2'].forEach(function (id) {
      var f = $(id);
      if (f) { bindMoneyInputs(f); }
    });
    bindMoneyInputs($('form-3'));

    ['f-revenue', 'f-main', 'f-rate', 'f-extra', 'f-dependents', 'f-elderly', 'f-disabled',
     'f-pension', 'f-health', 'f-yellow', 'f-pension-save', 'f-children'].forEach(function (id) {
      $(id).addEventListener('input', function () { render1(); });
    });
    $('f-mode').addEventListener('change', function () { syncFields1(); render1(); });
    $('f-code').addEventListener('change', function () { syncFields1(); render1(); });

    ['f2-salary', 'f2-insurance', 'f2-revenue', 'f2-main', 'f2-dependents', 'f2-children',
     'f2-pension', 'f2-pension-save'].forEach(function (id) {
      $(id).addEventListener('input', function () { render2(); });
    });
    $('f2-mode').addEventListener('change', function () { syncFields2(); render2(); });
    $('f2-code').addEventListener('change', function () { render2(); });

    ['f3-income', 'f3-prev'].forEach(function (id) {
      $(id).addEventListener('input', function () { render3(); });
    });

    ['1', '2', '3'].forEach(function (n) {
      $('demo-' + n).addEventListener('click', function () { fillDemo(n); });
      $('reset-' + n).addEventListener('click', function () { resetTab(n); });
      $('print-' + n).addEventListener('click', function () { window.print(); });
      $('copy-' + n).addEventListener('click', function () { copyText(n); });
      $('card-' + n).addEventListener('click', function () {
        if (!current[n] || !current[n].hasData) { toast('먼저 금액을 넣어 주세요'); return; }
        downloadCard(n);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { /* noop — 달력·모달 없음 */ }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindAll();
    syncFields1();
    syncFields2();
    var restored = restore();
    if (!restored) { showTab('1'); }
    render(TAB);
  });
})();
