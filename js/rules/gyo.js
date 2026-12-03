// D. 교과학습발달상황 규칙
import { findAll, listCheck, re } from './helpers.js';
import { splitSentences } from '../util/text.js';
import { SUBJECT_KEYWORDS } from '../../data/subject-keywords.js';

const GIFTED_RE = /(영재교육원|영재학급|영재학교|발명교육센터|발명교실)/g;
const ORG_SUFFIX = /(?:대학교|대학|교육청|교육지원청|부설|초등학교|중학교|특별자치도|광역시|특별시|시|군)$/;

/** 과목별 고유 핵심어 (여러 과목에 같은 낱말이 있으면 자동으로 뺀다) */
function uniqueKeywords() {
  const count = new Map();
  const key = (w) => (w instanceof RegExp ? w.source : w);
  for (const list of Object.values(SUBJECT_KEYWORDS)) for (const w of list) count.set(key(w), (count.get(key(w)) ?? 0) + 1);
  const out = {};
  for (const [subj, list] of Object.entries(SUBJECT_KEYWORDS)) out[subj] = list.filter((w) => count.get(key(w)) === 1);
  return out;
}
export const UNIQUE_KEYWORDS = uniqueKeywords();

/** 과목 B 핵심어 일치 목록 (서로 다른 낱말 기준) */
export function keywordHits(text, subject) {
  const hits = [];
  for (const w of UNIQUE_KEYWORDS[subject] ?? []) {
    const found = findAll(text, w instanceof RegExp ? new RegExp(w.source, 'g') : re([w]));
    if (found.length) hits.push({ word: found[0].text, ranges: found });
  }
  return hits;
}

export const gyoRules = [
  {
    id: 'gyo-banned', name: '교과 기재불가', category: '기재불가', severity: 'error', areas: ['교과'],
    ref: '기재요령 p.100',
    check: listCheck(['방과후학교', '방과후', /K-?MOOC/i, 'MOOC', 'KOCW']),
    message: (t) => `‘${t}’ — 방과후학교 활동, 대회, K-MOOC 등은 교과 특기사항에 기재할 수 없어요.`,
    suggestion: '해당 내용을 삭제하세요.',
  },
  {
    id: 'gifted', name: '영재·발명교육 기재', category: '교과', severity: 'error', areas: ['교과'],
    ref: '기재요령 p.101',
    check: (f) => {
      const out = [];
      for (const h of findAll(f.text, GIFTED_RE)) {
        // 바로 붙은 앞말 또는 바로 앞 어절
        const head = f.text.slice(0, h.start);
        const attached = head.match(/[가-힣A-Za-z○]+$/);
        const prevWord = head.match(/([가-힣A-Za-z○]+)\s$/);
        const org = attached ? attached[0] : prevWord && ORG_SUFFIX.test(prevWord[1]) ? prevWord[1] : null;
        if (org)
          out.push({ start: h.start - (attached ? org.length : org.length + 1), end: h.end, message: `‘${org}’ — 영재·발명교육 기관 명칭은 쓰지 않아요.` });
        if (/발명/.test(h.text) && !['실과', '과학'].includes(f.sub))
          out.push({ start: h.start, end: h.end, message: '발명교육 이수 내용은 실과·과학에만 기재해요.' });
      }
      return out;
    },
    message: '영재·발명교육 기재 형식을 확인하세요.',
    suggestion: '표준 문형: 영재교육원에서 5학년 과정 ○○ 영역(120시간) ○○시간을 이수함. / 발명교육센터의 ‘발명·특허 기초과정(20시간)’을 수료함.',
  },
  {
    id: 'individualized', name: '개별화교육 표기', category: '교과', severity: 'error', areas: ['교과'],
    ref: '기재요령 (2024학년도부터)',
    check: listCheck(['개별화']),
    message: '‘개별화’ 대신 표준 문구를 써요.',
    suggestion: '‘기타 교육과정 대상자로 평가결과 없음.’으로 쓰세요.',
  },
  {
    id: 'subject-mix', name: '다른 교과 내용 혼입', category: '교과', severity: 'warn', areas: ['교과'],
    ref: '교과별 핵심어 사전 (data/subject-keywords.js)',
    check: (f) => {
      const out = [];
      for (const other of Object.keys(UNIQUE_KEYWORDS)) {
        if (other === f.sub) continue;
        const hits = keywordHits(f.text, other);
        if (hits.length >= 2) {
          const words = hits.map((h) => h.word).join(', ');
          for (const h of hits) for (const r of h.ranges) out.push({ start: r.start, end: r.end, message: `${f.sub} 칸에 ${other} 핵심어(${words})가 있어요. ${other} 내용이 들어간 것 같아요.` });
        }
      }
      return out;
    },
    message: '다른 교과 내용이 들어간 것 같아요.',
    suggestion: '과목 칸을 확인하세요.',
  },
  {
    id: 'vague', name: '구체성 부족', category: '교과', severity: 'warn', areas: ['교과'],
    ref: '기재요령 교과 특기사항',
    check: (f) => {
      const out = [];
      for (const s of splitSentences(f.text)) {
        if (s.text.length < 15) out.push({ start: s.start, end: s.end, message: `문장이 짧아요(${s.text.length}자). 학생의 성취와 특성이 드러나게 구체적으로 쓰세요.` });
        else if (/^(?:[가-힣]{1,8}\s?,\s?)+[가-힣]{1,8}\s?(?:을|를)\s?(?:함|했음|하였음|익힘|배움)\.$/.test(s.text))
          out.push({ start: s.start, end: s.end, message: '활동 이름만 나열한 문장이에요. 무엇을 어떻게 해냈는지 쓰세요.' });
      }
      return out;
    },
    message: '구체성이 부족해요.',
    suggestion: '성취 수준과 학생 고유의 특성을 함께 쓰세요.',
  },
];
