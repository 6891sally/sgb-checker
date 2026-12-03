// 화면 공통: 강조 표시, 경고 항목, 보이지 않는 문자 표식
import { esc } from '../util/text.js';
import { SEVERITY } from '../engine.js';
import { invisibleKind } from '../rules/notation.js';

const INVIS_MARK = {
  NBSP: '⍽', ZWSP: '[ZWSP]', WJ: '[WJ]', BOM: '[BOM]', 전각공백: '[전각]', 줄구분자: '[LS]', 탭: '[TAB]', CR: '[CR]',
  제어문자: '[제어]', 사용자정의문자: '[PUA]', 분리된자모: '', 이모지: '',
};

/** 글자 하나하나 이스케이프하면서 보이지 않는 문자는 표식으로 */
export function renderChars(str) {
  let out = '';
  for (const ch of str) {
    const k = invisibleKind(ch);
    if (k && INVIS_MARK[k]) out += `<span class="invis" title="${k}">${INVIS_MARK[k]}</span>`;
    else if (k === '분리된자모' || k === '이모지') out += `<span class="invis" title="${k}">${esc(ch)}</span>`;
    else out += esc(ch);
  }
  return out;
}

/**
 * 글에 경고 위치를 강조한 HTML
 * @param numbers Map(finding.id → 번호) 인쇄용 위첨자
 */
export function highlightHTML(text, findings, numbers = null) {
  const pos = findings.filter((f) => !f.whole && f.end > f.start);
  if (!text) return '';
  const cuts = new Set([0, text.length]);
  for (const f of pos) { cuts.add(Math.max(0, f.start)); cuts.add(Math.min(text.length, f.end)); }
  const pts = [...cuts].sort((a, b) => a - b);
  let html = '';
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const seg = text.slice(a, b);
    const cover = pos.filter((f) => f.start <= a && f.end >= b);
    if (!cover.length) { html += renderChars(seg); continue; }
    const top = cover.reduce((x, y) => (SEVERITY[y.severity].rank < SEVERITY[x.severity].rank ? y : x));
    const ids = cover.map((f) => f.id).join(' ');
    let sup = '';
    if (numbers) {
      const startsHere = cover.filter((f) => f.start === a).map((f) => numbers.get(f.id)).filter(Boolean);
      if (startsHere.length) sup = `<sup>${startsHere.join(',')}</sup>`;
    }
    html += `<mark class="hl sev-${top.severity}" data-fids="${esc(ids)}">${sup}${renderChars(seg)}</mark>`;
  }
  return html;
}

export const sevBadge = (sev, n) => (n ? `<span class="badge sev-${sev}" title="${SEVERITY[sev].label}">${n}</span>` : '');

/** 경고 한 줄 */
export function findingHTML(f, { ignored = false, confirmed = false, showButtons = true } = {}) {
  const S = SEVERITY[f.severity];
  const q = f.matchedText && f.matchedText.length <= 40 && !f.invisibleKind ? `<q>${esc(f.matchedText)}</q> ` : '';
  const btns = showButtons
    ? `<span class="fbtns">${f.confirmable ? `<label title="누가기록 근거를 확인했으면 체크"><input type="checkbox" data-act="confirm" data-fid="${esc(f.id)}" ${confirmed ? 'checked' : ''}> 근거 확인함</label>` : ''}
       <button type="button" class="small" data-act="ignore" data-fid="${esc(f.id)}">${ignored ? '되살리기' : '무시'}</button></span>`
    : '';
  return `<li class="finding sev-${f.severity}${ignored ? ' ignored' : ''}${confirmed ? ' confirmed' : ''}" data-fid="${esc(f.id)}">
    <span class="ico" title="${S.label}">${S.icon}</span>
    <span><span class="rname">${esc(f.ruleName)}</span>${q}${esc(f.message)}
      ${f.suggestion ? `<div class="sug">→ ${esc(f.suggestion)}</div>` : ''}
      ${f.ref ? `<span class="ref">근거: ${esc(f.ref)}</span>` : ''}</span>
    ${btns}</li>`;
}

/** 툴팁 내용 */
export function tooltipHTML(list) {
  return list
    .map((f) => `<div class="t-item"><b>${SEVERITY[f.severity].icon} ${esc(f.ruleName)}</b> — ${esc(f.message)}
      ${f.suggestion ? `<div class="t-sug">→ ${esc(f.suggestion)}</div>` : ''}${f.ref ? `<div class="t-ref">근거: ${esc(f.ref)}</div>` : ''}</div>`)
    .join('');
}

/** 문장 하나(경고 위치를 포함한 문맥) 잘라 오기 */
export function contextSnippet(text, f, pad = 40) {
  if (f.whole) return { pre: '', hit: '', post: text.slice(0, pad * 2) + (text.length > pad * 2 ? '…' : '') };
  const a = Math.max(0, f.start - pad), b = Math.min(text.length, f.end + pad);
  return { pre: (a > 0 ? '…' : '') + text.slice(a, f.start), hit: text.slice(f.start, f.end), post: text.slice(f.end, b) + (b < text.length ? '…' : '') };
}
