// 탭 1. 학생별 보기
import { esc, neisBytes, charCount } from '../util/text.js';
import { SEVERITY, SEV_ORDER } from '../engine.js';
import { highlightHTML, findingHTML, sevBadge } from './common.js';
import { negativeHits, GROWTH_RE } from '../rules/haeng.js';
import { findAll, re } from '../rules/helpers.js';
import { POSITIVE } from '../../data/expressions.js';

const POS_RE = re(POSITIVE);
const AREA_TITLE = { 창체: '창의적 체험활동상황', 교과: '교과학습발달상황', 행발: '행동특성 및 종합의견', 출결: '출결상황 특기사항' };

const sortFindings = (a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || a.start - b.start;

function counts(app, no) {
  const c = { error: 0, warn: 0, style: 0, info: 0 };
  for (const f of app.findingsOf(no)) if (app.counted(f)) c[f.severity]++;
  return c;
}

export function studentListElement(app) {
  const S = [...app.state.students.values()];
  const withC = S.map((s) => ({ s, c: counts(app, s.no) }));
  if (app.sort === 'count') withC.sort((a, b) => b.c.error - a.c.error || b.c.warn - a.c.warn || b.c.style - a.c.style || a.s.no - b.s.no);
  else withC.sort((a, b) => a.s.no - b.s.no);
  const el = document.createElement('aside');
  el.className = 'student-list';
  el.innerHTML = `<div class="list-head"><b>학생 ${S.length}명</b><button type="button" class="small" data-act="sort">${app.sort === 'no' ? '번호 순 ▾' : '경고 많은 순 ▾'}</button></div>
    ${withC
      .map(({ s, c }) => `<div class="student-item ${s.no === app.selected ? 'active' : ''}" data-act="select" data-no="${s.no}">
        <span class="no">${s.no}</span><span class="nm">${esc(s.name || '(이름 없음)')}</span>
        <span class="badges">${sevBadge('error', c.error)}${sevBadge('warn', c.warn)}${sevBadge('style', c.style)}</span></div>`)
      .join('')}`;
  return el;
}

/** 학생 머리: 이름, 개수, 부정 표현 게이지, 학생 전체 경고 */
export function studentTopElement(app) {
  const s = app.state.students.get(app.selected);
  const el = document.createElement('div');
  el.dataset.studentTop = '1';
  if (!s) return el;
  const c = counts(app, s.no);
  // 부정 표현 비율 게이지
  let neg = 0, pos = 0;
  for (const f of s.fields) {
    if (!f.text || f.area === '출결') continue;
    neg += negativeHits(f.text).length;
    pos += findAll(f.text, POS_RE).length + findAll(f.text, GROWTH_RE).length;
  }
  const ratio = neg + pos ? neg / (neg + pos) : 0;
  const general = app.findingsOf(s.no).filter((f) => !f.fieldKey && app.shown(f)).sort(sortFindings);
  el.innerHTML = `<div class="student-head">
      <h2>${s.no}번 ${esc(s.name || '')}</h2>
      <span>${SEV_ORDER.map((k) => (c[k] ? `<span class="badge sev-${k}" title="${SEVERITY[k].label}">${SEVERITY[k].icon} ${c[k]}</span>` : '')).join(' ')}</span>
      <span class="gauge" title="부정 표현 ${neg}개 · 긍정·성장 표현 ${pos}개">부정 표현 비율
        <span class="gauge-bar"><span class="neg" style="width:${Math.round(ratio * 100)}%"></span></span> 부정 ${neg} · 긍정·성장 ${pos}</span>
    </div>
    ${general.length ? `<article class="card"><header><span class="label">학생 전체</span></header><div class="body"><ul class="findings" style="border:0;margin:0">${general.map((f) => findingHTML(f, { ignored: app.isIgnored(f), confirmed: app.isConfirmed(f) })).join('')}</ul></div></article>` : ''}`;
  return el;
}

function headerMeta(app, f, s) {
  const bytes = neisBytes(f.text);
  const limit = app.result.ctx.byteLimit(f);
  const edited = f.text !== f.original;
  return `<span class="label">${esc(f.label)}</span>
    <span class="meta ${limit && bytes > limit ? 'over' : ''}">${bytes.toLocaleString()} byte${limit ? ` / ${limit.toLocaleString()}` : ''}</span>
    <span class="meta">${charCount(f.text).toLocaleString()}자</span>
    ${edited ? '<span class="edited-tag">고침</span>' : ''}
    <span class="tools">
      ${app.findingsOf(s.no).some((x) => x.fieldKey === f.key && x.ruleId === 'invisible') ? `<button type="button" class="small" data-act="clean" data-key="${esc(f.key)}" title="NBSP·폭 없는 공백·탭 정리, NFC 정규화, 앞뒤 공백 제거">보이지 않는 문자 정리</button>` : ''}
      ${edited ? `<button type="button" class="small" data-act="revert" data-key="${esc(f.key)}">되돌리기</button>` : ''}
      <button type="button" class="small" data-act="edit" data-key="${esc(f.key)}">${app.editing.has(f.key) ? '편집 끝' : '✏ 편집'}</button>
      <button type="button" class="small" data-act="copy" data-no="${s.no}" data-key="${esc(f.key)}">복사</button>
    </span>`;
}

function bodyParts(app, f, s) {
  const list = app.findingsOf(s.no).filter((x) => x.fieldKey === f.key && app.shown(x)).sort(sortFindings);
  const hl = list.filter((x) => !app.isIgnored(x));
  const preview = f.text.trim()
    ? `<div class="text preview">${highlightHTML(f.text, hl)}</div>`
    : `<div class="text preview empty">${f.isReason ? '' : '(비어 있음)'}</div>`;
  const reason = f.isReason ? '<div class="muted" style="font-size:13px">✓ 표준 사유 문구로 인식했어요.</div>' : '';
  return { preview, reason, findings: list.map((x) => findingHTML(x, { ignored: app.isIgnored(x), confirmed: app.isConfirmed(x) })).join('') };
}

function cardHTML(app, f, s) {
  const p = bodyParts(app, f, s);
  return `<article class="card" data-card="${esc(f.key)}" data-no="${s.no}">
    <header>${headerMeta(app, f, s)}</header>
    <div class="body">
      ${app.editing.has(f.key) ? `<textarea class="editor" data-key="${esc(f.key)}" spellcheck="false">${esc(f.text)}</textarea><div class="muted" style="font-size:12px;margin:-4px 0 4px">고치는 대로 바로 다시 점검해요. 아래는 점검 결과 미리보기예요.</div>` : ''}
      <div class="preview-wrap">${p.preview}${p.reason}</div>
      <ul class="findings">${p.findings}</ul>
    </div></article>`;
}

/** 입력 중에 카드의 강조·경고만 새로 그리기 */
export function updateFieldCard(app, card) {
  const s = app.state.students.get(+card.dataset.no);
  const f = s?.field(card.dataset.card);
  if (!f) return;
  const p = bodyParts(app, f, s);
  card.querySelector('header').innerHTML = headerMeta(app, f, s);
  card.querySelector('.preview-wrap').innerHTML = p.preview + p.reason;
  card.querySelector('.findings').innerHTML = p.findings;
}

export function renderStudentView(app, root) {
  const layout = document.createElement('div');
  layout.className = 'student-layout';
  layout.appendChild(studentListElement(app));
  const detail = document.createElement('section');
  detail.className = 'student-detail';
  const s = app.state.students.get(app.selected);
  if (s) {
    detail.appendChild(studentTopElement(app));
    let html = '';
    for (const area of ['창체', '교과', '행발', '출결']) {
      if (!app.state.loaded[area]) continue;
      const fields = s.fields.filter((f) => f.area === area);
      html += `<h3 class="area-title">${AREA_TITLE[area]}${area === '교과' && fields.length ? ` <button type="button" class="small" data-act="copy" data-no="${s.no}" data-key="__gyo">교과 전체 복사</button>` : ''}</h3>`;
      if (!s.inFile[area] && !fields.length) {
        html += `<article class="card missing"><div class="body">불러온 ${area} 자료에 이 학생이 없어요.</div></article>`;
        continue;
      }
      html += fields.map((f) => cardHTML(app, f, s)).join('');
    }
    detail.insertAdjacentHTML('beforeend', html);
  }
  layout.appendChild(detail);
  root.replaceChildren(layout);
}
