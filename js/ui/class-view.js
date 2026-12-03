// 탭 2. 반 전체 보기
import { esc, splitSentences, eojeols, charCount, noSpace } from '../util/text.js';
import { SEVERITY, SEV_ORDER } from '../engine.js';
import { CLICHES, REPEAT_STOPWORDS } from '../../data/expressions.js';

const clean = (w) => w.replace(/^[("'“‘\[]+|[)"'”’\].,!?·:;]+$/g, '');

/** 2~4어절 표현 빈도 */
export function phraseStats(students) {
  const map = new Map();
  for (const s of students)
    for (const f of s.fields) {
      if (!f.text || f.isReason) continue;
      for (const sent of splitSentences(f.text)) {
        const ws = eojeols(sent.text).map((w) => clean(w.text)).filter(Boolean);
        for (let n = 2; n <= 4; n++)
          for (let i = 0; i + n <= ws.length; i++) {
            const gram = ws.slice(i, i + n);
            if (gram.every((w) => REPEAT_STOPWORDS.includes(w) || w.length < 2)) continue;
            const key = gram.join(' ');
            if (!map.has(key)) map.set(key, { key, n, count: 0, students: new Set() });
            const e = map.get(key);
            e.count++;
            e.students.add(s.no);
          }
      }
    }
  let list = [...map.values()].filter((e) => e.students.size >= 2);
  // 긴 표현에 포함되고 쓰인 학생 수가 같은 짧은 표현은 뺀다
  list.sort((a, b) => b.n - a.n);
  const kept = [];
  for (const e of list) if (!kept.some((k) => k.students.size === e.students.size && k.count === e.count && k.key.includes(e.key))) kept.push(e);
  kept.sort((a, b) => b.students.size - a.students.size || b.count - a.count || b.n - a.n);
  return kept;
}

function clicheStats(students) {
  return CLICHES.map((c) => {
    const target = noSpace(c);
    let count = 0;
    const studs = new Set();
    for (const s of students) for (const f of s.fields) {
      const t = noSpace(f.text);
      let i = t.indexOf(target);
      while (i >= 0) { count++; studs.add(s.no); i = t.indexOf(target, i + 1); }
    }
    return { key: c, count, students: studs, fixed: true };
  });
}

function sentenceStarts(students) {
  const map = new Map();
  for (const s of students)
    for (const f of s.fields) {
      if (!f.text || f.isReason) continue;
      for (const sent of splitSentences(f.text)) {
        const ws = eojeols(sent.text).map((w) => clean(w.text)).filter(Boolean);
        if (ws.length < 3) continue;
        const key = ws.slice(0, 2).join(' ');
        if (!map.has(key)) map.set(key, { key, count: 0, students: new Set() });
        const e = map.get(key); e.count++; e.students.add(s.no);
      }
    }
  return [...map.values()].filter((e) => e.students.size >= 3).sort((a, b) => b.students.size - a.students.size || b.count - a.count).slice(0, 15);
}

const whoLinks = (nos, app) =>
  [...nos].sort((a, b) => a - b).map((no) => `<a href="#" data-act="select" data-no="${no}">${no}${app.state.students.get(no)?.name ? ' ' + esc(app.state.students.get(no).name) : ''}</a>`).join(', ');

export function renderClassView(app, root) {
  const S = [...app.state.students.values()].sort((a, b) => a.no - b.no);
  const exp = app.classOpts.expanded;

  // 1) 상투어 빈도표
  const phrases = phraseStats(S).slice(0, 30);
  const fixed = clicheStats(S);
  const rows = [...fixed, ...phrases.filter((p) => !fixed.some((f) => f.key === p.key))];
  const phraseTable = `<table class="tbl"><tr><th>표현</th><th class="num">횟수</th><th class="num">학생</th></tr>${rows
    .map((r) => {
      const k = 'ph:' + r.key;
      return `<tr class="clickable ${r.fixed ? 'fixed' : ''}" data-act="expand" data-key="${esc(k)}"><td>${esc(r.key)}</td><td class="num">${r.count}</td><td class="num">${r.students.size}명</td></tr>
        ${exp === k ? `<tr><td colspan="3">${r.students.size ? whoLinks(r.students, app) : '<span class="muted">없음</span>'}</td></tr>` : ''}`;
    })
    .join('')}</table>`;

  // 2) 글자 수 막대그래프
  const keys = [];
  for (const s of S) for (const f of s.fields) if (!keys.some((k) => k.key === f.key)) keys.push({ key: f.key, label: f.label });
  const order = (k) => ['창체', '교과', '행발', '출결'].indexOf(k.key.split('-')[0]);
  keys.sort((a, b) => order(a) - order(b));
  const barKey = keys.some((k) => k.key === app.classOpts.barField) ? app.classOpts.barField : keys[0]?.key;
  const lens = S.map((s) => ({ s, n: charCount(s.field(barKey)?.text ?? ''), has: !!s.field(barKey) })).filter((x) => x.has);
  const nonzero = lens.filter((x) => x.n > 0);
  const mean = nonzero.length ? nonzero.reduce((a, x) => a + x.n, 0) / nonzero.length : 0;
  const max = Math.max(1, ...lens.map((x) => x.n));
  const bars = `<label>영역 <select data-act="bar-field">${keys.map((k) => `<option value="${esc(k.key)}" ${k.key === barKey ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></label>
    <div class="mean-line">평균 ${Math.round(mean)}자 (빈칸 제외) · <span style="color:#e9a23b">■</span> 평균의 60% 미만 = 분량 편차 ℹ</div>
    <div class="bars">${lens
      .map((x) => `<div class="bar-row ${x.n === 0 ? 'zero' : x.n < mean * 0.6 ? 'low' : ''}" data-act="select" data-no="${x.s.no}" data-field="${esc(barKey)}">
        <span>${x.s.no}번 ${esc(x.s.name || '')}</span><span class="bar" style="width:${(x.n / max) * 100}%"></span><span>${x.n}자</span></div>`)
      .join('')}</div>`;

  // 3) 학생 간 중복·유사 문장
  const groups = app.result.ctx?.dupGroups ?? [];
  const dups = groups.length
    ? groups
        .map((g) => {
          const nos = new Set(g.items.map((it) => it.s.no));
          const fieldsLabel = [...new Set(g.items.map((it) => it.f.label))].join(', ');
          return `<div class="dup-group"><span class="badge sev-warn">${g.kind === 'same' ? '같음' : '비슷'}</span> ${esc(g.items[0].x.text)}
            <div class="muted" style="font-size:12.5px">${esc(fieldsLabel)} · <span class="who">${whoLinks(nos, app)}</span></div></div>`;
        })
        .join('')
    : '<p class="muted">같거나 거의 같은 문장이 없어요.</p>';

  // 4) 문장 시작 반복
  const starts = sentenceStarts(S);
  const startTable = starts.length
    ? `<table class="tbl"><tr><th>시작 표현</th><th class="num">문장</th><th class="num">학생</th></tr>${starts
        .map((r) => {
          const k = 'st:' + r.key;
          return `<tr class="clickable" data-act="expand" data-key="${esc(k)}"><td>‘${esc(r.key)}…’로 시작</td><td class="num">${r.count}</td><td class="num">${r.students.size}명</td></tr>
            ${exp === k ? `<tr><td colspan="3">${whoLinks(r.students, app)}</td></tr>` : ''}`;
        })
        .join('')}</table>`
    : '<p class="muted">3명 이상이 같은 말로 시작하는 문장이 없어요.</p>';

  // 5) 요약: 공란·표기 혼용·심각도×분류
  const sumList = (cats) => app.result.summary.filter((x) => cats.includes(x.category)).map((x) => `<li>${SEVERITY[x.severity].icon} ${esc(x.message)}</li>`).join('') || '<li class="muted">없음</li>';
  const live = app.result.findings.filter((f) => !app.isIgnored(f) && !app.isConfirmed(f));
  const cats = [...new Set(live.map((f) => f.category))].sort();
  const matrix = `<table class="tbl"><tr><th>분류</th>${SEV_ORDER.map((k) => `<th class="num">${SEVERITY[k].icon} ${SEVERITY[k].label}</th>`).join('')}<th class="num">합계</th></tr>
    ${cats.map((c) => {
      const row = SEV_ORDER.map((k) => live.filter((f) => f.category === c && f.severity === k).length);
      return `<tr class="clickable" data-act="cat" data-cat="${esc(c)}"><td>${esc(c)}</td>${row.map((n) => `<td class="num">${n || ''}</td>`).join('')}<td class="num"><b>${row.reduce((a, b) => a + b, 0)}</b></td></tr>`;
    }).join('')}</table>`;

  root.innerHTML = `<div class="class-grid">
    <section class="panel"><h3>상투어·자주 쓴 표현 (상위 30)</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px">★ 미리 정한 상투어는 항상 표시해요. 줄을 누르면 쓴 학생이 보여요.</p>${phraseTable}</section>
    <section class="panel"><h3>학생별 글자 수</h3>${bars}</section>
    <section class="panel wide"><h3>학생 간 같은·비슷한 문장 (${groups.length}묶음)</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px">공백·문장부호를 빼고 같거나, 글자 3개 묶음 유사도가 0.8 이상인 문장이에요.</p>${dups}</section>
    <section class="panel"><h3>문장 시작 반복</h3>${startTable}</section>
    <section class="panel"><h3>영역별 공란</h3><ul class="summary-list" style="max-height:none">${sumList(['빈칸·분량'])}</ul>
      <h3 style="margin-top:12px">표기 혼용</h3><ul class="summary-list" style="max-height:none">${sumList(['표기 통일', '행발'])}</ul></section>
    <section class="panel wide"><h3>분류별·심각도별 경고 수</h3>${matrix}</section>
  </div>`;
}
