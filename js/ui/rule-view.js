// 탭 3. 규칙별 보기: 같은 종류의 실수를 한꺼번에 고치기
import { esc } from '../util/text.js';
import { SEVERITY } from '../engine.js';
import { contextSnippet, renderChars } from './common.js';

export function renderRuleView(app, root) {
  const shown = app.result.findings.filter((f) => app.shown(f));
  const byRule = new Map();
  for (const f of shown) {
    if (!byRule.has(f.ruleId)) byRule.set(f.ruleId, { id: f.ruleId, name: f.ruleName, category: f.category, list: [] });
    byRule.get(f.ruleId).list.push(f);
  }
  const rules = [...byRule.values()].sort((a, b) => a.category.localeCompare(b.category) || b.list.length - a.list.length);
  if (!rules.length) { root.innerHTML = '<p class="muted">조건에 맞는 경고가 없어요.</p>'; return; }
  const cur = byRule.get(app.ruleOpts.ruleId) ?? rules[0];
  app.ruleOpts.ruleId = cur.id;

  const opts = rules.map((r) => `<option value="${esc(r.id)}" ${r.id === cur.id ? 'selected' : ''}>[${esc(r.category)}] ${esc(r.name)} — ${r.list.length}건 · ${new Set(r.list.map((f) => f.studentNo)).size}명</option>`).join('');
  const rows = cur.list
    .sort((a, b) => a.studentNo - b.studentNo || a.start - b.start)
    .map((f) => {
      const s = app.state.students.get(f.studentNo);
      const field = f.fieldKey ? s.field(f.fieldKey) : null;
      const sn = field ? contextSnippet(field.text, f) : null;
      const ctx = sn ? `${renderChars(sn.pre)}<mark class="hl sev-${f.severity}" data-fids="${esc(f.id)}">${renderChars(sn.hit) || '&nbsp;'}</mark>${renderChars(sn.post)}` : '';
      return `<div class="rule-row sev-${f.severity}${app.isIgnored(f) ? ' ignored' : ''}">
        <span class="who" data-act="select" data-no="${f.studentNo}" ${f.fieldKey ? `data-field="${esc(f.fieldKey)}"` : ''}>${f.studentNo}번 ${esc(s.name || '')}</span>
        <span class="muted">${esc(field?.label ?? f.area ?? '')}</span>
        <span><span class="badge sev-${f.severity}">${SEVERITY[f.severity].icon}</span> ${esc(f.message)}
          ${ctx ? `<div class="ctx">${ctx}</div>` : ''}
          <button type="button" class="small" data-act="ignore" data-fid="${esc(f.id)}">${app.isIgnored(f) ? '되살리기' : '무시'}</button></span>
      </div>`;
    })
    .join('');
  const first = cur.list[0];
  root.innerHTML = `<div class="panel">
    <div class="rule-pick"><label>규칙 <select data-act="rule-pick">${opts}</select></label>
      ${first?.ref ? `<span class="muted">근거: ${esc(first.ref)}</span>` : ''}
      ${first?.suggestion ? `<span style="color:#2f6f3e">→ ${esc(first.suggestion)}</span>` : ''}</div>
    ${rows}</div>`;
}
