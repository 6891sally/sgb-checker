// B. 복사·붙여넣기 실수
import { findAll } from './helpers.js';
import { splitSentences, trigrams, jaccard, escapeRe } from '../util/text.js';
import { CAREER_WORDS, AUTONOMY_WORDS } from '../../data/expressions.js';

const ALL = ['창체', '교과', '행발', '출결'];

export const copyRules = [
  {
    id: 'other-name', name: '다른 학생 이름', category: '복붙 실수', severity: 'error', areas: ALL,
    ref: '복사·붙여넣기 점검',
    check: (f, ctx, student) => {
      const out = [];
      for (const [no, name] of ctx.roster) {
        if (no === student.no || !name || name.length < 2) continue;
        if (name.length >= 3) {
          for (const h of findAll(f.text, new RegExp(escapeRe(name), 'g')))
            out.push({ start: h.start, end: h.end, message: `다른 학생(${no}번)의 이름 ‘${name}’이 들어 있어요.` });
        }
        const given = name.length >= 3 ? name.slice(1) : name;
        if (given.length === 2 && given !== student.name?.slice(1)) {
          const rx = new RegExp(`(?<![가-힣])${escapeRe(given)}(?:이는|이가|이와|이의|가|는)`, 'g');
          for (const h of findAll(f.text, rx))
            if (!out.some((o) => o.start <= h.start && h.start < o.end))
              out.push({ start: h.start, end: h.end, severity: 'warn', message: `다른 학생(${no}번)의 이름 ‘${given}’처럼 보여요.` });
        }
      }
      return out;
    },
    message: '다른 학생 이름이 있어요.',
    suggestion: '복사해 온 글이라면 이 학생의 내용으로 고치세요.',
  },
  {
    id: 'old-year', name: '다른 학년도', category: '복붙 실수', severity: 'warn', areas: ALL,
    ref: '복사·붙여넣기 점검',
    check: (f, ctx) =>
      findAll(f.text, /(?<!\d)(?:19|20)\d{2}(?!\d)/g)
        .filter((h) => +h.text !== ctx.year && +h.text !== ctx.year + 1)
        .map((h) => ({ start: h.start, end: h.end, message: `‘${h.text}’ — 현재 학년도(${ctx.year})와 다른 연도예요. 작년 글을 복사했는지 확인하세요.` })),
    message: '다른 연도가 있어요.',
    suggestion: '연도를 확인하세요.',
  },
  {
    id: 'other-grade', name: '다른 학년', category: '복붙 실수', severity: 'warn', areas: ALL,
    ref: '복사·붙여넣기 점검',
    check: (f, ctx) =>
      findAll(f.text, /(?<!\d)([1-6])\s?학년(?!도|\s?과정|\s?(?:동생|후배|선배|형|언니|누나|오빠))/g)
        .filter((h) => +h.m[1] !== ctx.grade)
        .map((h) => ({ start: h.start, end: h.end, message: `‘${h.text}’ — 현재 ${ctx.grade}학년 기록이에요. 작년 글을 복사했는지 확인하세요.` })),
    message: '다른 학년 표현이 있어요.',
    suggestion: '학년을 확인하세요.',
  },
  {
    id: 'semester-mismatch', name: '학기 불일치', category: '복붙 실수', severity: 'info', areas: ['교과'],
    ref: '복사·붙여넣기 점검',
    check: (f, ctx) => (ctx.semester === 2 ? findAll(f.text, /1\s?학기/g).map((h) => ({ start: h.start, end: h.end })) : []),
    message: '2학기 기록인데 ‘1학기’가 있어요. 1학기 내용을 그대로 둔 것인지 확인하세요.',
    suggestion: '학년 전체를 아우르는 서술인지 확인하세요.',
  },
  {
    id: 'area-confusion', name: '영역 혼동', category: '창체 형식', severity: 'info', areas: ['창체-자율', '창체-진로'],
    ref: '기재요령 p.76',
    check: (f) => {
      const career = findAll(f.text, new RegExp(CAREER_WORDS.map(escapeRe).join('|'), 'g'));
      const auto = findAll(f.text, new RegExp(AUTONOMY_WORDS.map(escapeRe).join('|'), 'g'));
      if (f.sub === '자율' && career.length >= 2)
        return career.map((h) => ({ start: h.start, end: h.end, message: '자율·자치활동 칸에 진로 관련 낱말이 많아요. 진로활동 칸에 쓸 내용인지 확인하세요.' }));
      if (f.sub === '진로' && auto.length >= 1 && career.length === 0)
        return auto.map((h) => ({ start: h.start, end: h.end, message: '진로활동 칸에 자율·동아리 위주 내용이 있어요. 영역을 확인하세요.' }));
      return [];
    },
    message: '영역을 확인하세요.',
    suggestion: '알맞은 영역으로 옮기세요.',
  },
  {
    id: 'dup-within-student', name: '영역 간 중복 문장', category: '복붙 실수', severity: 'warn',
    ref: '복사·붙여넣기 점검',
    studentCheck: (student) => {
      const sents = [];
      for (const f of student.fields) {
        if (!f.text) continue;
        for (const s of splitSentences(f.text)) if (s.text.length >= 15) sents.push({ f, s, g: trigrams(s.text) });
      }
      const out = [];
      for (let i = 0; i < sents.length; i++)
        for (let j = i + 1; j < sents.length; j++) {
          const a = sents[i], b = sents[j];
          if (a.f.area === b.f.area && a.f.sub === b.f.sub) continue;
          const sim = jaccard(a.g, b.g);
          if (sim >= 0.8) {
            out.push({ fieldKey: a.f.key, start: a.s.start, end: a.s.end, message: `${b.f.label}의 문장과 거의 같아요 (유사도 ${Math.round(sim * 100)}%).` });
            out.push({ fieldKey: b.f.key, start: b.s.start, end: b.s.end, message: `${a.f.label}의 문장과 거의 같아요 (유사도 ${Math.round(sim * 100)}%).` });
          }
        }
      return out;
    },
    message: '다른 영역과 같은 문장이에요.',
    suggestion: '영역에 맞게 다르게 서술하세요.',
  },
];
