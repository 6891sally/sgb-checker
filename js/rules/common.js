// A. 기재요령 공통 규칙 (모든 서술형 영역)
import * as B from '../../data/banned.js';
import { re, findAll, exceptRanges, overlapsAny, listCheck } from './helpers.js';
import { splitSentences, hasMieumFinal, isHangulSyllable, neisBytes } from '../util/text.js';

const ALL = ['창체', '교과', '행발', '출결'];
const NARR = ['창체', '교과', '행발'];

export const commonRules = [
  {
    id: 'ban-lang-test', name: '공인어학시험', category: '기재불가', severity: 'error', areas: ALL,
    ref: '기재요령 p.18',
    check: (f) => {
      const en = findAll(f.text, new RegExp(`\\b(?:${B.LANG_TESTS_EN.join('|')})\\b`, 'gi'));
      const ko = findAll(f.text, re(B.LANG_TESTS_KO));
      return [...en, ...ko].map((h) => ({ start: h.start, end: h.end }));
    },
    message: '공인어학시험·한자 급수 등 인증시험 참여 사실과 성적은 기재할 수 없어요.',
    suggestion: '해당 문장을 삭제하세요.',
  },
  {
    id: 'ban-award', name: '대회·수상', category: '기재불가', severity: 'error', areas: ALL,
    ref: '기재요령 p.18',
    check: listCheck(B.AWARDS, { except: B.AWARDS_EXCEPT }),
    message: '교내·외 대회 참여 사실과 수상 실적은 서술형 항목에 쓸 수 없어요.',
    suggestion: '대회·수상 언급을 빼고, 활동 과정에서 드러난 특성만 서술하세요.',
  },
  {
    id: 'ban-cert', name: '자격·논문·출판·특허', category: '기재불가', severity: 'error', areas: ALL,
    ref: '기재요령 p.18',
    check: listCheck(B.CERTS, { except: B.CERTS_EXCEPT }),
    message: '인증·자격, 논문·학회 발표, 도서 출간, 특허·지식재산권 관련 내용은 기재할 수 없어요.',
    suggestion: '해당 내용을 삭제하세요.',
  },
  {
    id: 'ban-overseas', name: '해외 활동', category: '기재불가', severity: 'warn', areas: ALL,
    ref: '기재요령 p.18',
    check: listCheck(B.OVERSEAS),
    message: '해외 활동 실적(어학연수 등)은 기재할 수 없어요. 학교교육계획에 따른 활동인지 확인하세요.',
    suggestion: '학교 밖·해외 활동이면 삭제하세요.',
  },
  {
    id: 'ban-scholar', name: '장학', category: '기재불가', severity: 'error', areas: ALL,
    ref: '기재요령 p.18',
    check: listCheck(B.SCHOLARSHIP, { except: B.SCHOLARSHIP_EXCEPT }),
    message: '장학생·장학금 관련 내용은 기재할 수 없어요.',
    suggestion: '해당 내용을 삭제하세요.',
  },
  {
    id: 'ban-institution', name: '대학·기관·학원·강사명', category: '기재불가', severity: 'warn', areas: ALL,
    ref: '기재요령 p.18',
    check: listCheck(B.INSTITUTION_PATTERNS, { except: B.INSTITUTION_EXCEPT }),
    message: (t) => `‘${t}’ — 대학명·기관명·상호명·강사명은 쓸 수 없어요 (교육부·교육청과 소속기관은 가능).`,
    suggestion: '기관 이름 없이 활동 내용으로 서술하세요.',
  },
  {
    id: 'ban-parent-status', name: '부모 사회·경제적 지위', category: '기재불가', severity: 'error', areas: ALL,
    ref: '기재요령 p.18 (차)',
    check: (f) => {
      const P = `(?:${B.PARENT_WORDS.join('|')})`, J = `(?:${B.JOB_WORDS.join('|')})`;
      const rx = new RegExp(`${P}[^.\\n]{0,15}?${J}|${J}[^.\\n]{0,15}?${P}`, 'g');
      return findAll(f.text, rx)
        // '부모님과 선생님께' 같은 단순 나열은 제외
        .filter((h) => !/(?:부모님?|보호자)(?:과|와|및|,)\s?선생님/.test(h.text) && !/선생님(?:과|와|및|,)\s?(?:부모님?|보호자)/.test(h.text))
        .map((h) => ({ start: h.start, end: h.end }));
    },
    message: '부모(보호자)의 직업 등 사회·경제적 지위를 짐작할 수 있는 내용은 기재할 수 없어요.',
    suggestion: '부모 관련 내용을 삭제하세요.',
  },
  {
    id: 'english', name: '영문 사용', category: '표기', severity: 'style', areas: ALL,
    ref: '기재요령 p.28',
    check: (f, ctx) => {
      const allow = new Set(B.ENGLISH_ALLOW);
      const langTest = new RegExp(`^(?:${B.LANG_TESTS_EN.join('|')})$`, 'i');
      return findAll(f.text, /[A-Za-z][A-Za-z\-]*/g)
        .filter((h) => !allow.has(h.text) && !langTest.test(h.text) && !ctx.isBrandWord(h.text))
        .map((h) => ({ start: h.start, end: h.end }));
    },
    message: (t) => `영문 ‘${t}’ — 영문은 한글로 바꿔 쓰는 것이 원칙이에요 (CEO, TV, SNS 같은 일반 약어·단위는 가능).`,
    suggestion: '한글 표기로 바꾸세요.',
  },
  {
    id: 'noun-ending', name: '명사형 종결', category: '문장', severity: 'style', areas: NARR,
    ref: '기재요령 p.30',
    check: (f) => {
      const out = [];
      for (const s of splitSentences(f.text)) {
        const t = s.text.replace(/["'”’)\]\s]+$/, '');
        const last = t.at(-1);
        if (last === '.') {
          const prev = t.replace(/\.+$/, '').replace(/["'”’)\]]+$/, '').at(-1);
          if (!hasMieumFinal(prev)) {
            const hint = /[다요]$/.test(t.slice(0, -1)) ? ' (‘~다.’, ‘~요.’는 명사형으로)' : '';
            out.push({ start: s.end - 2 >= s.start ? s.end - 2 : s.start, end: s.end, message: `문장이 명사형(‘~함.’, ‘~음.’, ‘~임.’)으로 끝나지 않아요${hint}.` });
          }
        } else if (last === ',') {
          out.push({ start: s.end - 1, end: s.end, message: '문장이 쉼표로 끝나요.' });
        } else if (isHangulSyllable(last) || /[\d)]/.test(last)) {
          out.push({ start: Math.max(s.start, s.end - 2), end: s.end, message: hasMieumFinal(last) ? '문장 끝에 마침표가 없어요.' : '명사형 종결과 마침표가 없어요.' });
        }
      }
      return out;
    },
    message: '문장을 명사형으로 끝내고 마침표를 찍어 주세요.',
    suggestion: '‘~함.’, ‘~음.’, ‘~임.’ 형태로 끝내세요.',
  },
  {
    id: 'exaggeration', name: '과장 표현', category: '문장', severity: 'warn', areas: NARR,
    ref: '기재요령 p.19 (2-②)',
    check: listCheck(B.EXAGGERATION),
    message: (t) => `‘${t}’ — 과장되거나 근거 없는 평가로 보일 수 있어요.`,
    suggestion: '관찰한 구체적 행동으로 바꾸세요.',
  },
  {
    id: 'bytes', name: '바이트 한도 초과', category: '빈칸·분량', severity: 'error', areas: ALL,
    ref: '나이스 입력 한도',
    check: (f, ctx) => {
      const limit = ctx.byteLimit(f);
      if (!limit) return [];
      const n = neisBytes(f.text);
      return n > limit ? [{ start: 0, end: 0, whole: true, message: `${n}byte로 한도 ${limit}byte를 ${n - limit}byte 넘었어요.` }] : [];
    },
    message: '바이트 한도를 넘었어요.',
    suggestion: '문장을 줄이세요.',
  },
];
