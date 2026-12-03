// E. 행동특성 및 종합의견, F. 출결 특기사항
import { findAll, listCheck, re, exceptRanges, overlapsAny } from './helpers.js';
import { splitSentences } from '../util/text.js';
import { ARTS_SUBJECTS, SUBJECT_ADJECTIVES } from '../../data/subject-keywords.js';
import { NEGATIVE, NEGATIVE_EXCEPT, GROWTH, DISEASES } from '../../data/expressions.js';
import { keywordHits, UNIQUE_KEYWORDS } from './gyo.js';

export const NEG_RE = re(NEGATIVE);
export const NEG_EX = re(NEGATIVE_EXCEPT);
export const GROWTH_RE = re(GROWTH);

/** 부정어 위치 (예외 제외) */
export function negativeHits(text) {
  const ex = findAll(text, NEG_EX);
  return findAll(text, NEG_RE).filter((h) => !overlapsAny(h, ex));
}

export const haengRules = [
  {
    id: 'haeng-subject', name: '행발에 교과 내용', category: '행발', severity: 'warn', areas: ['행발'],
    ref: '연수 안내: 예술 외 교과 내용 입력 금지',
    check: (f) => {
      const out = [];
      for (const subj of Object.keys(UNIQUE_KEYWORDS)) {
        const arts = ARTS_SUBJECTS.includes(subj);
        for (const h of keywordHits(f.text, subj))
          for (const r of h.ranges)
            out.push({ start: r.start, end: r.end, severity: arts ? 'info' : 'warn', message: `${subj} 교과 핵심어 ‘${h.word}’ — 행발에는 교과 학습 내용을 쓰지 않아요${arts ? ' (예술·체육은 참고)' : ''}.` });
      }
      for (const r of findAll(f.text, re(SUBJECT_ADJECTIVES)))
        out.push({ start: r.start, end: r.end, severity: 'info', message: `‘${r.text}’ — 교과를 떠올리게 하는 표현이에요. 행동 특성으로 서술했는지 확인하세요.` });
      return out;
    },
    message: '행발에 교과 내용이 있어요.',
    suggestion: '행동 특성·인성 중심으로 서술하세요.',
  },
  {
    id: 'negative', name: '부정적 표현(누가기록)', category: '행발', severity: 'warn', areas: ['행발'],
    ref: '기재요령 p.102',
    confirmable: true,
    check: (f) => negativeHits(f.text).map((h) => ({ start: h.start, end: h.end })),
    message: (t) => `‘${t}’ — 부정적 행동특성은 누가기록 근거가 있어야 해요.`,
    suggestion: '누가기록을 확인한 뒤 ‘근거 확인함’에 체크하세요.',
  },
  {
    id: 'growth', name: '성장 관점 서술', category: '행발', severity: 'warn', areas: ['행발'],
    ref: '기재요령 p.102',
    check: (f) => {
      const ss = splitSentences(f.text);
      const out = [];
      ss.forEach((s, i) => {
        if (!negativeHits(s.text).length) return;
        const near = s.text + (ss[i + 1]?.text ?? '');
        if (!findAll(near, GROWTH_RE).length) out.push({ start: s.start, end: s.end });
      });
      return out;
    },
    message: '부정적 표현 뒤에 변화·성장 서술이 없어요.',
    suggestion: '‘~하려고 노력하며 점차 나아지고 있음.’처럼 변화·성장 서술을 덧붙이면 좋아요.',
  },
  // ── F. 출결 ──
  {
    id: 'att-perfect', name: '개근·정근', category: '출결', severity: 'error', areas: ['출결'],
    ref: '기재요령 p.59',
    check: (f) => {
      const hits = findAll(f.text, /정근|\d\s?년\s?개근|개근/g);
      const out = hits.filter((h) => /정근|년\s?개근/.test(h.text)).map((h) => ({ start: h.start, end: h.end, message: `‘${h.text}’ — 정근·○년 개근은 기재하지 않아요.` }));
      const plain = hits.filter((h) => h.text === '개근');
      if (plain.length >= 2) plain.forEach((h) => out.push({ start: h.start, end: h.end, message: '‘개근’이 2번 이상 있어요.' }));
      return out;
    },
    message: '개근·정근 표기를 확인하세요.',
    suggestion: '해당 학년도 개근만 ‘개근’으로 한 번 쓰세요.',
  },
  {
    id: 'att-disease', name: '질병명', category: '출결', severity: 'warn', areas: ['출결'],
    ref: '기재요령 출결 특기사항',
    check: listCheck(DISEASES),
    message: (t) => `‘${t}’ — 구체적인 질병명은 쓰지 않는 것이 좋아요.`,
    suggestion: '‘병원진료 및 치료(00일)’처럼 쓰세요.',
  },
  {
    id: 'att-field-trip', name: '교외체험학습', category: '출결', severity: 'warn', areas: ['출결'],
    ref: '기재요령 출결',
    check: listCheck([/교외\s?체험\s?학습/]),
    message: '교외체험학습은 출석인정결석이라 특기사항에 쓰지 않아요.',
    suggestion: '해당 내용을 삭제하세요.',
  },
  {
    id: 'att-other-reason', name: '기타결석 사유', category: '출결', severity: 'error', areas: ['출결'],
    ref: '기재요령 출결',
    check: (f) =>
      findAll(f.text, /기타\s?결석/g)
        // 뒤 20자 안에 (일수 말고) 사유로 볼 낱말이 없으면 표시
        .filter((h) => !/[가-힣]{2,}/.test(f.text.slice(h.end, h.end + 20).replace(/\d+\s?일|[은는이가을를]\s/g, '')))
        .map((h) => ({ start: h.start, end: h.end })),
    message: '‘기타결석’은 사유를 함께 써야 해요.',
    suggestion: '예: 기타결석(가정 사정 2일)처럼 사유를 쓰세요.',
  },
];
