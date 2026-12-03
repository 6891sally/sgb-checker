// 인쇄용 보기: 학생별 원문(강조 + 번호)과 경고 목록 (A4)
import { esc } from '../util/text.js';
import { SEVERITY } from '../engine.js';
import { highlightHTML } from './common.js';

export function renderPrint(app, root, onlyNos = null) {
  const S = [...app.state.students.values()].filter((s) => !onlyNos || onlyNos.includes(s.no)).sort((a, b) => a.no - b.no);
  const today = new Date().toLocaleDateString('ko-KR');
  root.innerHTML = S.map((s) => {
    const all = app.findingsOf(s.no).filter((f) => app.passFilter(f) && !app.isIgnored(f));
    const general = all.filter((f) => !f.fieldKey);
    let k = 0;
    const fieldsHTML = s.fields
      .map((f) => {
        const list = all.filter((x) => x.fieldKey === f.key).sort((a, b) => a.start - b.start);
        const nums = new Map(list.map((x) => [x.id, ++k]));
        return `<div class="p-field"><h4>${esc(f.label)} <span class="p-note">(${f.text.length}자)</span></h4>
          <div class="text">${f.text.trim() ? highlightHTML(f.text, list, nums) : '<span class="p-note">(비어 있음)</span>'}</div>
          ${list.length ? `<ol class="p-findings">${list.map((x) => `<li value="${nums.get(x.id)}">${SEVERITY[x.severity].icon} [${esc(x.ruleName)}] ${esc(x.message)}${x.suggestion ? ` → ${esc(x.suggestion)}` : ''}${x.ref ? ` <span class="p-note">(${esc(x.ref)})</span>` : ''}${app.isConfirmed(x) ? ' ✓근거 확인' : ''}</li>`).join('')}</ol>` : ''}</div>`;
      })
      .join('');
    return `<section class="p-student"><h2>${s.no}번 ${esc(s.name || '')} <span class="p-note">— ${esc(app.state.className)} 생기부 점검표 (${today})</span></h2>
      ${general.length ? `<ul class="p-findings">${general.map((x) => `<li>${SEVERITY[x.severity].icon} ${esc(x.message)}</li>`).join('')}</ul>` : ''}
      ${fieldsHTML}
      <p class="p-note">점검자 확인: ____________ &nbsp; 🔴 기재불가 · ⚠ 확인 필요 · ✎ 표현·맞춤법 · ℹ 참고</p></section>`;
  }).join('');
}
