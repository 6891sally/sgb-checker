// G. 학부모가 읽을 때 불편할 수 있는 표현, H. 상호명·플랫폼, K. 문장 다듬기
import { findAll, listCheck, re, overlapsAny } from './helpers.js';
import { splitSentences, eojeols, escapeRe, jongseong, JONG } from '../util/text.js';
import * as E from '../../data/expressions.js';
import { BRANDS } from '../../data/brands.js';
import { SPELLING, CHECK_DEPENDENT_NOUN_AFTER_RIEUL } from '../../data/spelling.js';

const ALL = ['창체', '교과', '행발', '출결'];
const NARR = ['창체', '교과', '행발'];

/** 상호명 정규식 목록 [{rx, generic, name}] */
export const BRAND_MATCHERS = BRANDS.flatMap((b) =>
  b.names.map((n) => {
    if (n instanceof RegExp) return { rx: new RegExp(n.source, 'g'), generic: b.generic, replace: b.replace };
    const ascii = /^[\x20-\x7e]+$/.test(n);
    return { rx: ascii ? new RegExp(`\\b${escapeRe(n)}\\b`, 'gi') : new RegExp(escapeRe(n), 'g'), generic: b.generic, replace: b.replace };
  }),
);
const BRAND_EN = new Set(BRANDS.flatMap((b) => b.names.filter((n) => typeof n === 'string' && /^[A-Za-z]+$/.test(n)).map((n) => n.toLowerCase())));
export const isBrandWord = (w) => BRAND_EN.has(String(w).toLowerCase());

export const expressionRules = [
  // ── G ──
  { id: 'p-compare', name: '비교 표현', category: '학부모 시선', severity: 'warn', areas: NARR, ref: '학부모 시선 점검',
    check: listCheck(E.COMPARISON), message: (t) => `‘${t}’ — 다른 학생과 비교하는 표현이에요.`, suggestion: '학생 자신의 행동과 변화로 서술하세요.' },
  { id: 'p-demand', name: '요구·지적 말투', category: '학부모 시선', severity: 'warn', areas: NARR, ref: '학부모 시선 점검',
    check: listCheck(E.DEMAND), message: (t) => `‘${t}’ — 요구하거나 지적하는 말투예요.`, suggestion: '‘~하면 더 성장할 것으로 기대됨.’처럼 바꿔 보세요.' },
  { id: 'p-appearance', name: '외모·신체', category: '학부모 시선', severity: 'warn', areas: NARR, ref: '학부모 시선 점검',
    check: listCheck(E.APPEARANCE), message: (t) => `‘${t}’ — 외모·신체 관련 표현이에요.`, suggestion: '행동 특성 중심으로 서술하세요.' },
  { id: 'p-guess', name: '추측 표현', category: '학부모 시선', severity: 'warn', areas: NARR, ref: '학부모 시선 점검',
    check: (f) => [
      ...listCheck(E.GUESS)(f),
      ...listCheck(E.GUESS_WEAK)(f).map((x) => ({ ...x, severity: 'info', message: '‘보임.’ — 관찰한 사실이면 ‘~함.’으로 단정해 써도 좋아요.' })),
    ],
    message: (t) => `‘${t}’ — 추측하는 표현이에요.`, suggestion: '관찰한 사실로 단정해서 쓰세요.' },
  { id: 'p-diagnosis', name: '진단처럼 보이는 표현', category: '기재불가', severity: 'error', areas: ALL, ref: '개인정보·민감정보',
    check: listCheck(E.DIAGNOSIS, { except: E.DIAGNOSIS_EXCEPT }), message: (t) => `‘${t}’ — 진단·치료처럼 보이는 민감 정보예요.`, suggestion: '삭제하거나 관찰한 행동으로만 서술하세요.' },
  { id: 'p-family', name: '가정사·민감 정보', category: '기재불가', severity: 'error', areas: ALL, ref: '개인정보·민감정보',
    check: listCheck(E.FAMILY, { except: E.FAMILY_EXCEPT }), message: (t) => `‘${t}’ — 가정사·민감 정보는 기재하지 않아요.`, suggestion: '해당 내용을 삭제하세요.' },
  { id: 'p-counsel', name: '상담 내용', category: '학부모 시선', severity: 'info', areas: NARR, ref: '학부모 시선 점검',
    check: listCheck(E.COUNSEL), message: '‘상담’ — 진로상담 결과 외 개인 상담 내용인지 확인하세요.', suggestion: '' },
  // ── H ──
  { id: 'brand', name: '상호명·플랫폼', category: '상호명', severity: 'warn', areas: ALL, ref: '기재요령 p.18 (타)',
    check: (f) => {
      const out = [];
      for (const b of BRAND_MATCHERS)
        for (const h of findAll(f.text, b.rx))
          if (!overlapsAny(h, out)) out.push({ start: h.start, end: h.end, suggestion: `‘${b.generic}’(으)로 바꿔 쓰세요.` });
      return out;
    },
    message: (t) => `‘${t}’ — 상호명·플랫폼·캐릭터 이름은 쓰지 않아요.`, suggestion: '일반 명칭으로 바꿔 쓰세요.' },
  // ── K ──
  { id: 'k-repeat', name: '같은 낱말 반복', category: '문장', severity: 'style', areas: NARR, ref: '문장 다듬기',
    // 교과 내용어(분수, 계산…)는 반복이 자연스러우므로 평가어(적극적, 꼼꼼히, 우수…)만 센다
    check: (f) => {
      const groups = new Map();
      for (const w of eojeols(f.text)) {
        const t = w.text.replace(/[^가-힣]/g, '');
        if (E.REPEAT_STOPWORDS.includes(t)) continue;
        let key = E.EVALUATIVE.find((r) => t.startsWith(r.replace(/\s/g, '')));
        if (!key) { const m = t.match(/^([가-힣]{2,}적)(?:으로|인|이고|이며|이다|임|이|으로서)?$/); if (m) key = m[1]; }
        if (!key) { const m = t.match(/^([가-힣]{2,})히$/); if (m) key = m[1]; }
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(w);
      }
      const out = [];
      for (const [key, ws] of groups)
        if (ws.length >= 3) ws.forEach((w) => out.push({ start: w.start, end: w.start + Math.min(key.length, w.text.length), message: `‘${key}’ 계열 표현이 이 칸에서 ${ws.length}번 쓰였어요.` }));
      return out;
    },
    message: '같은 낱말이 반복돼요.', suggestion: '다른 표현으로 바꿔 보세요.' },
  { id: 'k-connective', name: '연결어미 과다', category: '문장', severity: 'style', areas: NARR, ref: '문장 다듬기',
    check: (f) => {
      const out = [];
      for (const s of splitSentences(f.text)) {
        const n = eojeols(s.text).filter((w) => /(?:고|며|여|면서)[,]?$/.test(w.text) && !/^(?:최고|참고|광고|그리고)$/.test(w.text.replace(/,$/, ''))).length;
        if (n >= 4) out.push({ start: s.start, end: s.end, message: `한 문장에 연결어미(~고, ~며, ~여, ~면서)가 ${n}개 있어요.` });
      }
      return out;
    },
    message: '문장이 너무 길게 이어져요.', suggestion: '두세 문장으로 나눠 보세요.' },
  { id: 'k-length', name: '문장 길이', category: '문장', severity: 'style', areas: NARR, ref: '문장 다듬기 (설정)',
    check: (f, ctx) => {
      const out = [];
      for (const s of splitSentences(f.text)) {
        const n = s.text.length;
        if (n >= ctx.settings.longSentence) out.push({ start: s.start, end: s.end, message: `긴 문장이에요 (${n}자).` });
        else if (n < ctx.settings.shortSentence && f.area !== '교과') out.push({ start: s.start, end: s.end, message: `짧은 문장이에요 (${n}자).` });
      }
      return out;
    },
    message: '문장 길이를 확인하세요.', suggestion: '' },
  { id: 'k-student-ref', name: '학생 지칭 표현', category: '문장', severity: 'style', areas: NARR, ref: '문장 다듬기',
    check: (f, ctx, student) => {
      const out = listCheck(E.STUDENT_REF)(f);
      const given = student.name && student.name.length >= 3 ? student.name.slice(1) : null;
      if (given) for (const h of findAll(f.text, new RegExp(`(?<![가-힣])${escapeRe(given)}(?:이는|이가|는|가)`, 'g'))) out.push({ start: h.start, end: h.end });
      return out;
    },
    message: (t) => `‘${t}’ — 생활기록부에는 주어(학생 지칭)를 쓰지 않아요.`, suggestion: '주어 없이 서술하세요.' },
  { id: 'k-colloquial', name: '구어체', category: '문장', severity: 'style', areas: NARR, ref: '문장 다듬기',
    check: listCheck(E.COLLOQUIAL), message: (t) => `‘${t}’ — 구어체·감탄 표현이에요.`, suggestion: '문어체로 바꾸세요.' },
  { id: 'k-spelling', name: '맞춤법·띄어쓰기', category: '맞춤법', severity: 'style', areas: ALL, ref: '자주 틀리는 맞춤법 (data/spelling.js)',
    check: (f) => {
      const out = [];
      for (const sp of SPELLING) {
        const rx = sp.wrong instanceof RegExp ? new RegExp(sp.wrong.source, 'g') : new RegExp(escapeRe(sp.wrong), 'g');
        for (const h of findAll(f.text, rx)) out.push({ start: h.start, end: h.end, message: `‘${h.text}’ → ‘${sp.right}’${sp.note ? ` (${sp.note})` : ''}` });
      }
      if (CHECK_DEPENDENT_NOUN_AFTER_RIEUL) {
        // 받침 ㄹ 다음에 붙여 쓴 의존 명사: 할수, 할때 (할수록·갈수록 제외)
        for (const h of findAll(f.text, /([가-힣])(수|때)(?=[\s있없도가는밖에마.,]|$)/g)) {
          if (jongseong(h.m[1]) !== JONG.ㄹ) continue;
          // '실수', '일수'처럼 원래 한 낱말인 경우를 피하려고 관형형 어미로 자주 쓰는 음절만 본다
          if (!'할될볼갈알쓸줄올을낼설살놀풀펼칠맡'.includes(h.m[1])) continue;
          out.push({ start: h.start, end: h.end, message: `‘${h.text}’ → ‘${h.m[1]} ${h.m[2]}’ (의존 명사는 띄어 씁니다)` });
        }
      }
      return out;
    },
    message: '맞춤법을 확인하세요.', suggestion: '정밀 검사는 나이스 입력칸 우클릭 → 맞춤법검사를 함께 쓰세요.' },
];
