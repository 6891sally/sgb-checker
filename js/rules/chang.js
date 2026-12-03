// C. 창의적 체험활동 규칙
import { findAll, listCheck } from './helpers.js';
import { splitSentences, neisBytes, dateNum, fmtDate } from '../util/text.js';

const OFFICER_RE = /부회장|회장|부반장|반장|임원|총무|서기|대표/g;
const DIVISION_RE = /전교|학년|학급|학생자치회|학급자치회|학생회|어린이회/;
const NOT_ROLE_AFTER = /^\s?(?:선거|후보|선출|입후보|공약|투표|소견|선발|회의|연설|들[과의이을]|에게|의\s?(?:의견|지시|안내))/;
const PERIOD_LOOSE = /^\s*\(\s*(\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}\s*\.?)\s*[~∼〜～\-]\s*(\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}\s*\.?)\s*\)/;
const PERIOD_STRICT = /^\(\d{4}\.\d{2}\.\d{2}\.~\d{4}\.\d{2}\.\d{2}\.\)$/;

function checkOfficers(f, ctx) {
  const out = [];
  for (const h of findAll(f.text, OFFICER_RE)) {
    const before = f.text.slice(Math.max(0, h.start - 15), h.start);
    const after = f.text.slice(h.end);
    if (NOT_ROLE_AFTER.test(after)) continue;
    // '대표'는 구분어가 있을 때만 임원으로 본다 (모둠 대표, 대표 발표 등 제외)
    if (h.text === '대표' && !DIVISION_RE.test(before)) continue;
    // 임원 단어 앞뒤가 다른 낱말의 일부면(예: 총무과) 제외
    if (h.text === '임원' && !/^\s?(?:\(|으로|으로서|으로써|을|직)/.test(after)) continue;

    if (h.text === '반장' || h.text === '부반장')
      out.push({ start: h.start, end: h.end, severity: 'info', message: `‘${h.text}’ — ‘학급자치회 회장’처럼 학교에서 정한 정식 명칭인지 확인하세요.` });
    if (!DIVISION_RE.test(before))
      out.push({ start: h.start, end: h.end, severity: 'warn', message: `‘${h.text}’ 앞에 전교·학년·학급 구분이 없어요.`, suggestion: '예: 1학기 학급자치회 회장(2026.03.01.~2026.08.18.)' });

    const pm = after.match(PERIOD_LOOSE);
    if (!pm) {
      out.push({ start: h.start, end: h.end, severity: 'error', message: `‘${h.text}’ 바로 뒤에 재임기간 (YYYY.MM.DD.~YYYY.MM.DD.)이 없어요.`, suggestion: `예: ${h.text}(${fmtDate(ctx.sem1[0])}~${fmtDate(ctx.sem1[1])})` });
      continue;
    }
    const pStart = h.end + pm.index + (pm[0].length - pm[0].trimStart().length);
    const pEnd = h.end + pm[0].length;
    const pText = pm[0].trim();
    const problems = [];
    if (!PERIOD_STRICT.test(pText.replace(/\s+/g, '')) || /\s/.test(pText)) problems.push('형식이 (YYYY.MM.DD.~YYYY.MM.DD.)와 달라요 — 날짜 끝 마침표·두 자리 월일·물결표(~)·공백을 확인하세요');
    const a = dateNum(pm[1]), b = dateNum(pm[2]);
    if (a && b && a >= b) problems.push('시작일이 종료일보다 늦거나 같아요');
    const yStart = ctx.year * 10000 + 301, yEnd = ctx.yearEnd;
    if (a && (a < yStart || a > yEnd)) problems.push(`시작일이 ${ctx.year}학년도 밖이에요`);
    if (b && (b < yStart || b > yEnd)) problems.push(`종료일이 ${ctx.year}학년도 밖이에요`);
    const sem = before.match(/([12])\s?학기/);
    if (a && b && !problems.length) {
      if (sem) {
        const [s0, s1] = sem[1] === '1' ? ctx.sem1 : ctx.sem2;
        if (a !== s0 || b !== s1) problems.push(`${sem[1]}학기 기간(${fmtDate(s0)}~${fmtDate(s1)})과 달라요`);
      } else {
        const fullYear = a === yStart && b === yEnd;
        const isSem = (a === ctx.sem1[0] && b === ctx.sem1[1]) || (a === ctx.sem2[0] && b === ctx.sem2[1]);
        if (isSem) problems.push('학기 단위 기간인데 앞에 ‘1학기’·‘2학기’가 없어요');
        else if (!fullYear) problems.push(`학년 단위라면 ${fmtDate(yStart)}~${fmtDate(yEnd)}이어야 해요 (학기·학년 단위가 아니면 실제 재임기간인지 확인)`);
      }
    }
    if (problems.length)
      out.push({ start: pStart, end: pEnd, severity: problems.some((p) => p.includes('형식') || p.includes('늦거나') || p.includes('밖')) ? 'error' : 'warn', message: `재임기간: ${problems.join(' / ')}.` });
  }
  return out;
}

export const changRules = [
  {
    id: 'officer', name: '임원 기재 형식', category: '창체 형식', severity: 'error', areas: ['창체'],
    ref: '기재요령 p.80~81',
    check: checkOfficers,
    message: '임원 기재 형식을 확인하세요.',
    suggestion: '1학기 학급자치회 회장(2026.03.01.~2026.08.18.)처럼 쓰세요.',
  },
  {
    id: 'club-format', name: '동아리 표기 형식', category: '창체 형식', severity: 'warn', areas: ['창체'],
    ref: '기재요령 p.77, 82',
    check: (f) => {
      const out = [];
      const self = findAll(f.text, /\(\s*([^()]*?)\s*:\s*자율\s?동아리\s*\)\s*([^.\n(]*\.?)/g);
      self.forEach((h, i) => {
        const name = h.m[1].trim(), intro = h.m[2].trim();
        if (i >= 1) out.push({ start: h.start, end: h.end, severity: 'error', message: '자율동아리는 한 학생당 1개만 기재할 수 있어요.' });
        if (intro.replace(/\.$/, '').length > 30) out.push({ start: h.start, end: h.end, message: `자율동아리 소개가 ${intro.replace(/\.$/, '').length}자예요 (30자 이내).` });
        const bytes = neisBytes(name + intro);
        if (bytes > 65) out.push({ start: h.start, end: h.end, message: `자율동아리 부서명+설명이 ${bytes}byte예요 (65byte 이내).` });
      });
      // 형식 없이 '자율동아리'만 쓴 경우
      for (const h of findAll(f.text, /자율\s?동아리/g))
        if (!self.some((s) => s.start <= h.start && h.start < s.end))
          out.push({ start: h.start, end: h.end, message: '자율동아리는 ‘(동아리명:자율동아리) 소개’ 형식으로 써요.' });
      for (const [rx, label] of [
        [/\(\s*[^()]*?\s*:\s*학교교육계획에\s?따른\s?청소년단체\s*\)/g, '청소년단체'],
        [/\(\s*[^()]*?\s*:\s*방과후학교\s?스포츠클럽\s*\)/g, '방과후학교 스포츠클럽'],
      ])
        for (const h of findAll(f.text, rx)) {
          const rest = f.text.slice(h.end).split(/[.\n]/)[0];
          if (/[가-힣A-Za-z]/.test(rest)) out.push({ start: h.start, end: h.end + rest.length, message: `${label}는 단체(클럽)명만 기재하고 다른 서술을 붙이지 않아요.` });
        }
      for (const h of findAll(f.text, /스카우트|아람단|누리단|청소년연맹|해양소년단|RCY|우주소년단/g))
        if (!/학교교육계획에\s?따른/.test(f.text)) out.push({ start: h.start, end: h.end, message: '학교 밖 청소년단체 활동은 기재할 수 없어요. 학교교육계획에 따른 단체인지 확인하세요.' });
      return out;
    },
    message: '동아리 표기 형식을 확인하세요.',
    suggestion: '(동아리명:자율동아리) 30자 이내 소개',
  },
  {
    id: 'out-of-scope', name: '기재 범위 밖 활동', category: '창체 형식', severity: 'warn', areas: ['창체'],
    ref: '기재요령 p.79',
    check: listCheck(['국외', '캠프', /(?<![가-힣])대학(?!교|생)/, /(?<![가-힣])학원(?!폭력)/, '사설', /외부\s?기관/]),
    message: (t) => `‘${t}’ — 학교교육계획에 따른 활동만 기재할 수 있어요. 학교 밖 활동인지 확인하세요.`,
    suggestion: '학교 밖 활동이면 삭제하세요.',
  },
  {
    id: 'volunteer', name: '봉사 특기사항', category: '창체 형식', severity: 'info', areas: ['창체'],
    ref: '학교 규칙 (설정)',
    check: (f, ctx) => (ctx.settings.noVolunteerNote ? findAll(f.text, /봉사/g).map((h) => ({ start: h.start, end: h.end })) : []),
    message: '봉사활동 특기사항은 기재하지 않아요. 자율·자치활동 내용으로 쓴 것인지 확인하세요.',
    suggestion: '',
  },
  {
    id: 'listing', name: '나열식 서술', category: '창체 형식', severity: 'warn', areas: ['창체'],
    ref: '기재요령 p.76, 80',
    check: (f) => {
      const ss = splitSentences(f.text);
      const out = [];
      const scan = (test, msg) => {
        let run = [];
        const flush = () => { if (run.length >= 3) out.push({ start: run[0].start, end: run.at(-1).end, message: msg(run.length) }); run = []; };
        for (const s of ss) { if (test(s)) run.push(s); else flush(); }
        flush();
      };
      scan((s) => s.text.length < 20, (n) => `20자 미만의 짧은 문장이 ${n}개 이어져요. 활동 나열보다 개별 특성을 보강하세요.`);
      scan((s) => /참여함\.$/.test(s.text), (n) => `‘~에 참여함.’ 문장이 ${n}개 이어져요. 참여 사실 나열보다 개별 특성을 보강하세요.`);
      return out;
    },
    message: '활동을 나열한 것처럼 보여요.',
    suggestion: '활동에서 드러난 학생의 역할·변화·특성을 쓰세요.',
  },
];
