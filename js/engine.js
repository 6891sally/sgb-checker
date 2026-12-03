// 규칙 실행 엔진: 필드 규칙(check) → 학생 규칙(studentCheck) → 반 규칙(classCheck)
import { RULES, RULE_BY_ID } from './rules/index.js';
import { isReasonPhrase } from './store.js';
import { periodNums } from './settings.js';
import { dateNum } from './util/text.js';
import { isBrandWord } from './rules/expression.js';

export const SEVERITY = {
  error: { label: '기재불가', icon: '🔴', rank: 0 },
  warn: { label: '확인 필요', icon: '⚠', rank: 1 },
  style: { label: '표현·맞춤법', icon: '✎', rank: 2 },
  info: { label: '참고', icon: 'ℹ', rank: 3 },
};
export const SEV_ORDER = ['error', 'warn', 'style', 'info'];

export function buildContext(state, settings, roster) {
  const sem1 = periodNums(settings.sem1);
  const sem2 = periodNums(settings.sem2);
  const yearEnd = (settings.grade == 6 && dateNum(settings.graduation)) || dateNum(settings.yearEnd) || (+settings.year + 1) * 10000 + 228;
  const subjects = [...settings.subjects, ...(settings.schoolTime ? ['학교자율시간'] : [])];
  const students = [...state.students.values()].sort((a, b) => a.no - b.no);
  const rosterAll = new Map(students.map((s) => [s.no, s.name]).filter(([, n]) => n));
  for (const [no, n] of roster) rosterAll.set(no, n);
  return {
    settings, students, roster: rosterAll, loaded: state.loaded, subjects,
    year: +settings.year, grade: +settings.grade, semester: +settings.semester,
    sem1, sem2, yearEnd,
    byteLimit: (f) => {
      const L = settings.byteLimits || {};
      const v = f.area === '창체' ? L[f.sub] : L[f.area];
      return +v > 0 ? +v : 0;
    },
    isBrandWord,
  };
}

const appliesTo = (rule, field) =>
  !rule.areas || rule.areas.includes(field.area) || rule.areas.includes(`${field.area}-${field.sub}`) || (rule.subjects && rule.subjects.includes(field.sub));

function resolve(rule, f, raw, text) {
  const matched = raw.whole ? '' : text.slice(raw.start, raw.end);
  const msg = raw.message ?? (typeof rule.message === 'function' ? rule.message(matched) : rule.message);
  const sug = raw.suggestion ?? (typeof rule.suggestion === 'function' ? rule.suggestion(matched) : rule.suggestion);
  return {
    ruleId: rule.id, ruleName: rule.name, category: rule.category,
    severity: raw.severity ?? rule.severity,
    ref: raw.ruleRef ?? rule.ref ?? '',
    start: raw.start ?? 0, end: raw.end ?? 0, whole: !!raw.whole || raw.start === raw.end,
    matchedText: matched, message: msg, suggestion: sug,
    confirmable: !!rule.confirmable,
    invisibleKind: raw.invisibleKind,
  };
}

/** 한 학생의 필드·학생 규칙 */
export function analyzeStudent(s, ctx) {
  const out = [];
  for (const f of s.fields) {
    f.isReason = isReasonPhrase(f);
    if (!f.text || !f.text.trim() || f.isReason) continue;
    for (const rule of RULES) {
      if (!rule.check || !appliesTo(rule, f)) continue;
      let raws = [];
      try { raws = rule.check(f, ctx, s) || []; } catch (e) { console.error('규칙 오류', rule.id, e); }
      for (const raw of raws) out.push({ ...resolve(rule, f, raw, f.text), studentNo: s.no, fieldKey: f.key, area: f.area, sub: f.sub });
    }
  }
  for (const rule of RULES) {
    if (!rule.studentCheck) continue;
    let raws = [];
    try { raws = rule.studentCheck(s, ctx) || []; } catch (e) { console.error('규칙 오류', rule.id, e); }
    for (const raw of raws) {
      const f = s.field(raw.fieldKey);
      if (f?.isReason) continue;
      out.push({ ...resolve(rule, f, raw, f?.text ?? ''), studentNo: s.no, fieldKey: raw.fieldKey, area: f?.area, sub: f?.sub });
    }
  }
  return out;
}

/** 전체 분석 */
export function analyze(state, settings, roster) {
  const ctx = buildContext(state, settings, roster);
  const findings = [];
  for (const s of ctx.students) findings.push(...analyzeStudent(s, ctx));
  const summary = [];
  for (const rule of RULES) {
    if (!rule.classCheck) continue;
    try {
      const res = rule.classCheck(ctx) || {};
      for (const raw of res.findings || []) {
        const s = state.students.get(raw.studentNo);
        const f = raw.fieldKey ? s?.field(raw.fieldKey) : null;
        findings.push({ ...resolve(rule, f, raw, f?.text ?? ''), studentNo: raw.studentNo, fieldKey: raw.fieldKey, area: f?.area ?? raw.area, sub: f?.sub });
      }
      for (const it of res.summary || []) summary.push({ ruleId: rule.id, ruleName: rule.name, ...it });
    } catch (e) { console.error('반 규칙 오류', rule.id, e); }
  }
  // 같은 위치·같은 규칙의 중복 제거, 안정적인 id 부여
  // id는 위치 대신 '일치 글자 + 몇 번째'로 만들어, 다른 곳을 고쳐도 '무시'가 유지되게 한다
  const seen = new Set();
  const nth = new Map();
  const uniq = [];
  for (const f of findings) {
    const pos = `${f.studentNo}|${f.fieldKey ?? '-'}|${f.ruleId}|${f.start}|${f.end}|${f.message}`;
    if (seen.has(pos)) continue;
    seen.add(pos);
    const base = `${f.studentNo}|${f.fieldKey ?? '-'}|${f.ruleId}|${f.matchedText || f.message}`;
    const k = (nth.get(base) ?? 0) + 1;
    nth.set(base, k);
    f.id = `${base}|${k}`;
    uniq.push(f);
  }
  return { findings: uniq, summary, ctx };
}

export { RULES, RULE_BY_ID };
