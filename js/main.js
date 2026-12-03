// 화면·상태 관리
import { parseXlsxFile } from './parse-xlsx.js';
import { createState, mergeParsed, mergePasted, applyRoster, CHANG_SUBS } from './store.js';
import { analyze, SEVERITY, SEV_ORDER } from './engine.js';
import { loadSettings, saveSettings, loadRoster, saveRoster, parseRoster } from './settings.js';
import { esc, cleanInvisible } from './util/text.js';
import { refineText } from './refine.js';
import { buildClaudePrompt } from './ask-claude.js';
import { tooltipHTML } from './ui/common.js';
import { renderStudentView, updateFieldCard, studentListElement, studentTopElement } from './ui/student-view.js';
import { renderClassView } from './ui/class-view.js';
import { renderRuleView } from './ui/rule-view.js';
import { renderPrint } from './ui/print.js';
import { openSettingsDialog, openPasteDialog } from './ui/dialogs.js';

const $ = (s) => document.querySelector(s);

export const app = {
  state: createState(),
  settings: loadSettings(),
  rosterText: loadRoster(),
  roster: new Map(),
  result: { findings: [], summary: [], ctx: null },
  ignored: new Set(),   // 세션 동안만
  confirmed: new Set(), // 세션 동안만
  tab: 'student',
  selected: null,
  sort: 'no',
  filters: { sev: new Set(SEV_ORDER), category: '', area: '', showIgnored: false },
  editing: new Set(),
  refining: new Set(), // '다듬은 예시'를 펼친 칸
  classOpts: { barField: '행발', expanded: null },
  ruleOpts: { ruleId: '' },
};
app.roster = parseRoster(app.rosterText);

// ── 필터 ──
app.isIgnored = (f) => app.ignored.has(f.id);
app.isConfirmed = (f) => app.confirmed.has(f.id);
app.passFilter = (f) =>
  app.filters.sev.has(f.severity) &&
  (!app.filters.category || f.category === app.filters.category) &&
  (!app.filters.area || f.area === app.filters.area);
/** 화면에 보일 경고 (무시한 것은 '무시한 경고 보기'일 때만) */
app.shown = (f) => app.passFilter(f) && (app.filters.showIgnored || !app.isIgnored(f));
/** 개수에 셀 경고 */
app.counted = (f) => app.passFilter(f) && !app.isIgnored(f) && !app.isConfirmed(f);

// ── 분석 ──
export function rerun() {
  applyRoster(app.state, app.roster);
  app.result = analyze(app.state, app.settings, app.roster);
  app.byStudent = new Map();
  for (const f of app.result.findings) {
    if (!app.byStudent.has(f.studentNo)) app.byStudent.set(f.studentNo, []);
    app.byStudent.get(f.studentNo).push(f);
  }
}
app.rerun = rerun;
app.findingsOf = (no) => app.byStudent?.get(no) ?? [];

// ── 그리기 ──
export function render() {
  const has = app.state.students.size > 0;
  $('#dashboard').hidden = !has;
  $('#tabs').hidden = !has;
  $('#drop').classList.toggle('compact', has);
  const s = app.settings;
  $('#class-info').textContent = `${app.state.className || `${s.grade}학년`} · ${s.year}학년도 ${s.semester}학기`;
  renderFileList();
  if (!has) return;
  renderDashboard();
  renderFilters();
  document.querySelectorAll('#tabs > button').forEach((b) => b.classList.toggle('active', b.dataset.tab === app.tab));
  const view = $('#view');
  if (app.tab === 'student') renderStudentView(app, view);
  else if (app.tab === 'class') renderClassView(app, view);
  else renderRuleView(app, view);
}
app.render = render;

function renderFileList() {
  $('#file-list').innerHTML = app.state.files
    .map((f) => `<li class="${f.error ? 'err' : ''}"><span class="tag">${esc(f.type)}</span>${esc(f.name)}${f.error ? ` — ${esc(f.error)}` : ` (${f.count}명)`}</li>`)
    .join('');
}

function renderDashboard() {
  const S = [...app.state.students.values()];
  const n = S.length;
  const L = app.state.loaded;
  const rows = [];
  const filled = (key) => S.filter((s) => s.field(key)?.text.trim()).length;
  if (L.창체) for (const sub of CHANG_SUBS) rows.push([`창체 ${sub === '자율' ? '자율·자치' : sub}`, filled(`창체-${sub}`), S.filter((s) => s.inFile.창체).length]);
  if (L.교과) {
    const subs = app.result.ctx.subjects;
    const full = S.filter((s) => s.inFile.교과 && subs.every((sj) => s.field(`교과-${sj}`)?.text.trim())).length;
    rows.push(['교과 (전 과목 입력)', full, S.filter((s) => s.inFile.교과).length]);
  }
  if (L.행발) rows.push(['행발', filled('행발'), n]);
  if (L.출결) rows.push(['출결 특기사항', filled('출결'), S.filter((s) => s.inFile.출결).length]);

  const all = app.result.findings.filter((f) => !app.isIgnored(f) && !app.isConfirmed(f));
  const sevCount = Object.fromEntries(SEV_ORDER.map((k) => [k, all.filter((f) => f.severity === k).length]));
  const cats = {};
  for (const f of all) if (app.filters.sev.has(f.severity)) cats[f.category] = (cats[f.category] ?? 0) + 1;

  $('#dashboard').innerHTML = `
    <div class="dash-box"><h3>학생</h3><div class="big-num">${n}<small style="font-size:15px">명</small></div></div>
    <div class="dash-box"><h3>영역별 입력 현황</h3>${rows
      .map(([k, a, b]) => `<div class="status-row"><span>${k}</span><span class="${a === b && b ? 'ok' : a ? 'partial' : 'none'}">${a} / ${b}</span></div>`)
      .join('') || '<span class="muted">-</span>'}</div>
    <div class="dash-box"><h3>심각도 (눌러서 거르기)</h3><div class="chips">${SEV_ORDER.map(
      (k) => `<button type="button" class="chip sev-${k} ${app.filters.sev.has(k) ? '' : 'off'}" data-act="sev" data-sev="${k}">${SEVERITY[k].icon} ${SEVERITY[k].label}<b>${sevCount[k]}</b></button>`,
    ).join('')}</div>
      <h3 style="margin-top:8px">분류</h3><div class="chips">${Object.entries(cats)
        .sort((a, b) => b[1] - a[1])
        .map(([c, k]) => `<button type="button" class="chip ${app.filters.category === c ? 'on' : ''}" data-act="cat" data-cat="${esc(c)}">${esc(c)}<b>${k}</b></button>`)
        .join('')}</div></div>
    <div class="dash-box"><h3>반 전체 알림</h3><ul class="summary-list">${app.result.summary
      .map((s) => `<li class="sev-${s.severity}"><span class="badge sev-${s.severity}">${SEVERITY[s.severity].icon}</span> ${esc(s.message)}</li>`)
      .join('') || '<li class="muted">알림이 없어요.</li>'}</ul></div>`;
}

function renderFilters() {
  const cats = [...new Set(app.result.findings.map((f) => f.category))].sort();
  const areas = ['창체', '교과', '행발', '출결'].filter((a) => app.state.loaded[a]);
  $('#filters').innerHTML = `
    <label>분류 <select data-act="filter-cat"><option value="">전체</option>${cats.map((c) => `<option ${c === app.filters.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>영역 <select data-act="filter-area"><option value="">전체</option>${areas.map((a) => `<option ${a === app.filters.area ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
    <label><input type="checkbox" data-act="show-ignored" ${app.filters.showIgnored ? 'checked' : ''}> 무시한 경고 보기 (${app.ignored.size})</label>`;
}

// ── 파일 넣기 ──
async function handleFiles(files) {
  for (const file of files) {
    try {
      let parsed;
      if (/\.pdf$/i.test(file.name)) {
        const { parsePdfFile } = await import('./parse-pdf.js');
        parsed = await parsePdfFile(file);
      } else parsed = await parseXlsxFile(file);
      mergeParsed(app.state, parsed, file.name);
    } catch (e) {
      console.error(e);
      app.state.files.push({ name: file.name, type: '오류', error: e.message || String(e) });
    }
  }
  if (app.selected === null && app.state.students.size) app.selected = Math.min(...app.state.students.keys());
  rerun();
  render();
}
app.addPasted = (area, sub, rows) => {
  mergePasted(app.state, area, sub, rows);
  if (app.selected === null && app.state.students.size) app.selected = Math.min(...app.state.students.keys());
  rerun();
  render();
};
app.setRoster = (text, remember) => {
  app.rosterText = text;
  app.roster = parseRoster(text);
  saveRoster(text, remember);
};
app.saveSettings = (s) => { app.settings = s; saveSettings(s); rerun(); render(); };

const drop = $('#drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handleFiles([...e.dataTransfer.files]); });
// 창 아무 곳에 떨어뜨려도 브라우저가 파일을 열지 않게
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); if (!drop.contains(e.target)) handleFiles([...e.dataTransfer.files]); });
$('#file-input').addEventListener('change', (e) => { handleFiles([...e.target.files]); e.target.value = ''; });

$('#btn-settings').addEventListener('click', () => openSettingsDialog(app));
$('#btn-paste').addEventListener('click', () => openPasteDialog(app));
$('#btn-print').addEventListener('click', () => {
  if (!app.state.students.size) return toast('먼저 파일을 넣어 주세요.');
  const only = app.tab === 'student' && app.selected !== null && !confirm('반 전체 학생을 인쇄할까요?\n[취소]를 누르면 지금 보고 있는 학생만 인쇄해요.');
  renderPrint(app, $('#print-root'), only ? [app.selected] : null);
  window.print();
});

// ── 이벤트 위임 ──
let editTimer = null;
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) {
    const mark = e.target.closest('mark.hl');
    if (mark) focusFinding(mark.dataset.fids.split(' ')[0]);
    return;
  }
  const act = t.dataset.act;
  if (t.tagName === 'A') e.preventDefault();
  if (t.matches('input, select')) return; // 체크박스·선택 상자는 change에서 처리
  switch (act) {
    case 'sev': {
      const k = t.dataset.sev;
      if (app.filters.sev.has(k)) app.filters.sev.delete(k); else app.filters.sev.add(k);
      return render();
    }
    case 'cat':
      app.filters.category = app.filters.category === t.dataset.cat ? '' : t.dataset.cat;
      return render();
    case 'select':
      app.selected = +t.dataset.no;
      app.tab = 'student';
      render();
      if (t.dataset.field) setTimeout(() => document.querySelector(`[data-card="${CSS.escape(t.dataset.field)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30);
      else window.scrollTo({ top: 0 });
      return;
    case 'sort':
      app.sort = app.sort === 'no' ? 'count' : 'no';
      return render();
    case 'ignore': {
      const id = t.dataset.fid;
      if (app.ignored.has(id)) app.ignored.delete(id); else app.ignored.add(id);
      return render();
    }
    case 'edit': {
      const key = t.dataset.key;
      if (app.editing.has(key)) app.editing.delete(key); else app.editing.add(key);
      return render();
    }
    case 'refine': {
      const key = t.dataset.key;
      if (app.refining.has(key)) app.refining.delete(key); else app.refining.add(key);
      return render();
    }
    case 'refine-apply': {
      const f = app.state.students.get(app.selected)?.field(t.dataset.key);
      if (!f) return;
      f.text = refineText(f.text).text;
      app.refining.delete(t.dataset.key);
      rerun(); render(); toast('다듬은 예시를 적용했어요. ‘되돌리기’로 원래 글로 돌아갈 수 있어요.');
      return;
    }
    case 'ask-claude': {
      const s = app.state.students.get(+t.dataset.no);
      const f = s?.field(t.dataset.key);
      if (!f) return;
      // 세션에서 처음 한 번만 안내
      if (!app.askNoticeShown) {
        const ok = confirm(
          'Claude에 물어볼 질문 글을 복사해요.\n\n' +
          '· 이 앱은 아무 데도 보내지 않아요. 클립보드에 복사만 해요.\n' +
          '· claude.ai에 붙여넣으면 그 글은 Anthropic 서버로 전송돼요.\n' +
          '· 학생 이름은 ○○로 가리지만, 글 내용은 학생 기록이에요. 학교·교육청의 생성형 AI 지침을 확인하세요.\n' +
          '· AI가 쓴 문장을 나이스에 그대로 넣지 말고 참고만 하세요.\n\n복사할까요?',
        );
        if (!ok) return;
        app.askNoticeShown = true;
      }
      const { text, masked } = buildClaudePrompt(app, s, f);
      const noNames = !app.result.ctx.roster.size;
      navigator.clipboard.writeText(text).then(
        () => toast(noNames ? '복사했어요. 명렬표가 없어 이름을 가리지 못했으니 붙여넣기 전에 확인하세요.' : `복사했어요 (이름 ${masked}곳 ○○ 처리). claude.ai 채팅에 붙여넣으세요.`),
        () => toast('복사하지 못했어요.'),
      );
      return;
    }
    case 'revert': {
      const f = app.state.students.get(app.selected)?.field(t.dataset.key);
      if (f && confirm('처음 불러온 글로 되돌릴까요? 고친 내용은 사라져요.')) { f.text = f.original; rerun(); render(); }
      return;
    }
    case 'clean': {
      const f = app.state.students.get(app.selected)?.field(t.dataset.key);
      if (!f) return;
      f.text = cleanInvisible(f.text);
      rerun(); render(); toast('보이지 않는 문자를 정리했어요.');
      return;
    }
    case 'copy': {
      const s = app.state.students.get(+t.dataset.no);
      const text = t.dataset.key === '__gyo' ? s.fields.filter((f) => f.area === '교과' && f.text.trim()).map((f) => `${f.sub}: ${f.text}`).join('\n\n') : s.field(t.dataset.key)?.text ?? '';
      navigator.clipboard.writeText(text).then(() => toast('복사했어요. 나이스 입력칸에 붙여넣으세요.'), () => toast('복사하지 못했어요. 글을 직접 선택해 복사하세요.'));
      return;
    }
    case 'expand':
      app.classOpts.expanded = app.classOpts.expanded === t.dataset.key ? null : t.dataset.key;
      return render();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  switch (t.dataset.act) {
    case 'confirm':
      if (t.checked) app.confirmed.add(t.dataset.fid); else app.confirmed.delete(t.dataset.fid);
      return render();
    case 'filter-cat': app.filters.category = t.value; return render();
    case 'filter-area': app.filters.area = t.value; return render();
    case 'show-ignored': app.filters.showIgnored = t.checked; return render();
    case 'bar-field': app.classOpts.barField = t.value; return render();
    case 'rule-pick': app.ruleOpts.ruleId = t.value; return render();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.matches('textarea.editor')) return;
  const s = app.state.students.get(app.selected);
  const f = s?.field(t.dataset.key);
  if (!f) return;
  f.text = t.value;
  clearTimeout(editTimer);
  editTimer = setTimeout(() => {
    rerun();
    // 입력 중인 칸은 그대로 두고 강조·경고·목록만 새로 그린다
    for (const card of document.querySelectorAll('[data-card]')) updateFieldCard(app, card);
    renderDashboard();
    document.querySelector('.student-list')?.replaceWith(studentListElement(app));
    const top = document.querySelector('[data-student-top]');
    if (top) top.replaceWith(studentTopElement(app));
  }, 250);
});
document.querySelectorAll('#tabs > button').forEach((b) => b.addEventListener('click', () => { app.tab = b.dataset.tab; render(); }));

// 강조 위치 ↔ 경고 목록 연결
function focusFinding(id) {
  const li = document.querySelector(`li.finding[data-fid="${CSS.escape(id)}"]`);
  if (!li) return;
  li.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  li.classList.add('focus');
  setTimeout(() => li.classList.remove('focus'), 1400);
}
const tip = $('#tooltip');
document.addEventListener('mouseover', (e) => {
  const mark = e.target.closest('mark.hl');
  const li = e.target.closest('li.finding');
  document.querySelectorAll('mark.hl.focus').forEach((m) => m.classList.remove('focus'));
  if (li) document.querySelectorAll('mark.hl').forEach((m) => { if (m.dataset.fids.split(' ').includes(li.dataset.fid)) m.classList.add('focus'); });
  if (!mark) { tip.hidden = true; return; }
  const ids = mark.dataset.fids.split(' ');
  const list = app.result.findings.filter((f) => ids.includes(f.id));
  tip.innerHTML = tooltipHTML(list);
  tip.hidden = false;
  const r = mark.getBoundingClientRect();
  tip.style.left = Math.min(window.innerWidth - 440, Math.max(8, r.left)) + 'px';
  const below = r.bottom + 8;
  tip.style.top = (below + tip.offsetHeight > window.innerHeight ? r.top - tip.offsetHeight - 8 : below) + 'px';
});


let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2200);
}
app.toast = toast;

render();
