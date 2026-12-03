// I. 표기 통일, J. 눈에 안 보이는 문자
import { findAll } from './helpers.js';

const ALL = ['창체', '교과', '행발', '출결'];

/** 혼용 검사 그룹: kinds의 key가 표준형이면 standard에 적는다 */
export const MIX_GROUPS = [
  { id: 'middot', name: '가운뎃점', standard: '·', kinds: { '·': 'U+00B7', 'ㆍ': 'U+318D', '･': 'U+FF65', '‧': 'U+2027', '・': 'U+30FB', '•': 'U+2022' } },
  { id: 'tilde', name: '물결표', standard: '~', kinds: { '~': 'U+007E', '∼': 'U+223C', '〜': 'U+301C', '～': 'U+FF5E' } },
  { id: 'quote', name: '따옴표', standard: null, kinds: { "'": '곧은 작은따옴표', '"': '곧은 큰따옴표', '‘': '둥근 작은따옴표', '’': '둥근 작은따옴표', '“': '둥근 큰따옴표', '”': '둥근 큰따옴표' },
    classify: (ch) => (`'"`.includes(ch) ? '곧은 따옴표(\' ")' : '둥근 따옴표(‘ ’ “ ”)') },
  { id: 'title', name: '책 제목 표기', standard: null, kinds: { '『': '『 』', '「': '「 」', '〈': '〈 〉', '《': '《 》', '<': '< >' },
    classify: (ch) => ({ '『': '『 』', '「': '「 」', '〈': '〈 〉', '《': '《 》', '<': '< >' })[ch] },
];

/** 텍스트 안에서 그룹별 종류 위치 찾기 */
export function mixOccurrences(text, group) {
  const out = [];
  const chars = Object.keys(group.kinds);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!chars.includes(ch)) continue;
    const kind = group.classify ? group.classify(ch) : ch;
    if (kind) out.push({ start: i, end: i + 1, kind });
  }
  return out;
}
export const kindLabel = (group, kind) => (group.classify ? kind : `${kind}(${group.kinds[kind]})`);

const PAIRS = [['(', ')'], ['[', ']'], ['『', '』'], ['「', '」'], ['〈', '〉'], ['《', '》'], ['“', '”'], ['‘', '’']];

/** 보이지 않는 문자 분류 */
export function invisibleKind(ch) {
  const c = ch.codePointAt(0);
  if (c === 0xa0) return 'NBSP';
  if (c >= 0x200b && c <= 0x200d) return 'ZWSP';
  if (c === 0x2060) return 'WJ';
  if (c === 0xfeff) return 'BOM';
  if (c === 0x3000) return '전각공백';
  if (c === 0x2028 || c === 0x2029) return '줄구분자';
  if (c === 0x09) return '탭';
  if (c === 0x0d) return 'CR';
  if (c < 0x20 && c !== 0x0a) return '제어문자';
  if (c >= 0x7f && c < 0xa0) return '제어문자';
  if (c >= 0xe000 && c <= 0xf8ff) return '사용자정의문자';
  if (c >= 0x1100 && c <= 0x11ff) return '분리된자모';
  if (/\p{Extended_Pictographic}/u.test(ch) && c > 0xff) return '이모지';
  if (c === 0xfe0f || c === 0xfe0e) return '이모지';
  return null;
}

export const notationRules = [
  {
    id: 'mix-in-student', name: '기호 혼용', category: '표기 통일', severity: 'style',
    ref: '표기 통일',
    studentCheck: (student) => {
      const out = [];
      for (const g of MIX_GROUPS) {
        const occ = [];
        for (const f of student.fields) if (f.text) for (const o of mixOccurrences(f.text, g)) occ.push({ ...o, f });
        const counts = {};
        for (const o of occ) counts[o.kind] = (counts[o.kind] ?? 0) + 1;
        const kinds = Object.keys(counts);
        if (kinds.length < 2) continue;
        // 표준형이 있으면 표준형이 아닌 것을, 없으면 적게 쓴 쪽을 표시
        const keep = g.standard && counts[g.standard] ? g.standard : kinds.sort((a, b) => counts[b] - counts[a])[0];
        const used = kinds.map((k) => kindLabel(g, k)).join(', ');
        for (const o of occ)
          if (o.kind !== keep)
            out.push({ fieldKey: o.f.key, start: o.start, end: o.end,
              message: `${g.name}를 여러 종류 섞어 썼어요 (${used}).`,
              suggestion: g.standard ? `${g.standard}(${g.kinds[g.standard]})로 통일하세요.` : `${kindLabel(g, keep)}로 통일하세요.` });
      }
      return out;
    },
    message: '기호를 섞어 썼어요.',
    suggestion: '한 가지로 통일하세요.',
  },
  {
    id: 'date-format', name: '날짜 형식', category: '표기 통일', severity: 'style', areas: ALL,
    ref: '기재요령 날짜 표기 (YYYY.MM.DD.)',
    check: (f) => {
      const out = [];
      for (const h of findAll(f.text, /\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}\s*\.?/g)) {
        const t = h.text;
        if (/^\d{4}\.\d{2}\.\d{2}\.$/.test(t)) continue;
        let why = '';
        if (/[-/]/.test(t)) why = '‘-’·‘/’ 대신 마침표를 쓰세요';
        else if (/\s/.test(t)) why = '날짜 안에 띄어쓰기가 있어요';
        else if (!t.endsWith('.')) why = '날짜 끝 마침표가 빠졌어요';
        else why = '월·일은 두 자리(08)로 쓰세요';
        out.push({ start: h.start, end: h.end, message: `‘${t.trim()}’ — ${why}.` });
      }
      return out;
    },
    message: '날짜 형식을 확인하세요.',
    suggestion: '2026.08.19. 형식으로 쓰세요.',
  },
  {
    id: 'pair-mismatch', name: '괄호·따옴표 짝', category: '표기 통일', severity: 'style', areas: ALL,
    ref: '표기 점검',
    check: (f) => {
      const out = [];
      for (const [o, c] of PAIRS) {
        const stack = [];
        for (let i = 0; i < f.text.length; i++) {
          if (f.text[i] === o) stack.push(i);
          else if (f.text[i] === c) { if (stack.length) stack.pop(); else out.push({ start: i, end: i + 1, message: `여는 ‘${o}’ 없이 닫는 ‘${c}’가 있어요.` }); }
        }
        for (const i of stack) out.push({ start: i, end: i + 1, message: `‘${o}’의 짝 ‘${c}’가 없어요.` });
      }
      const dq = findAll(f.text, /"/g);
      if (dq.length % 2) out.push({ start: dq.at(-1).start, end: dq.at(-1).end, message: '큰따옴표(")의 짝이 맞지 않아요.' });
      return out;
    },
    message: '괄호·따옴표의 짝이 맞지 않아요.',
    suggestion: '짝을 맞추세요.',
  },
  {
    id: 'punct-space', name: '문장부호·띄어쓰기', category: '표기 통일', severity: 'style', areas: ALL,
    ref: '표기 점검',
    check: (f) => {
      const out = [];
      for (const h of findAll(f.text, /\.{2,}/g)) out.push({ start: h.start, end: h.end, message: '마침표가 두 번 이상 찍혔어요.', suggestion: '마침표를 하나만 쓰세요.' });
      for (const h of findAll(f.text, new RegExp(`[ ${String.fromCharCode(9, 0xa0)}]+(?=[.,])`, "g"))) out.push({ start: h.start, end: h.end + 1, message: '마침표·쉼표 앞에 공백이 있어요.', suggestion: '공백을 지우세요.' });
      for (const h of findAll(f.text, /,(?=[가-힣A-Za-z])/g)) out.push({ start: h.start, end: h.end + 1, message: '쉼표 뒤에 띄어쓰기가 없어요.', suggestion: '쉼표 뒤를 한 칸 띄우세요.' });
      for (const h of findAll(f.text, / {2,}/g)) out.push({ start: h.start, end: h.end, message: `공백이 ${h.text.length}칸 연속이에요.`, suggestion: '한 칸만 띄우세요.' });
      return out;
    },
    message: '문장부호·공백을 확인하세요.',
    suggestion: '',
  },
  {
    id: 'invisible', name: '보이지 않는 문자', category: '특수문자', severity: 'error', areas: ALL,
    ref: '나이스 입력 오류·출력 깨짐 원인',
    check: (f) => {
      const out = [];
      const s = f.text;
      let i = 0;
      while (i < s.length) {
        const ch = String.fromCodePoint(s.codePointAt(i));
        const kind = invisibleKind(ch);
        if (!kind) { i += ch.length; continue; }
        let j = i + ch.length;
        while (j < s.length) {
          const c2 = String.fromCodePoint(s.codePointAt(j));
          if (invisibleKind(c2) !== kind) break;
          j += c2.length;
        }
        const msg = {
          NBSP: '줄바꿈 없는 공백(NBSP)이 있어요. 일반 공백으로 바꾸세요.',
          ZWSP: '폭 없는 공백(ZWSP)이 있어요. 지우세요.',
          WJ: '보이지 않는 연결 문자가 있어요. 지우세요.',
          BOM: '보이지 않는 BOM 문자가 있어요. 지우세요.',
          전각공백: '전각 공백(U+3000)이 있어요. 일반 공백으로 바꾸세요.',
          줄구분자: '특수 줄 구분 문자가 있어요. 일반 줄바꿈으로 바꾸세요.',
          탭: '탭 문자가 있어요. 공백으로 바꾸세요.',
          CR: '줄바꿈 문자(CR)가 섞여 있어요.',
          제어문자: '제어 문자가 있어요. 지우세요.',
          사용자정의문자: '사용자 정의 영역 문자(한글 프로그램 특수기호 등)가 있어요. 나이스에서 깨질 수 있어요.',
          분리된자모: '한글 자모가 분리되어 있어요(맥에서 복사할 때 생김). NFC로 정규화하세요.',
          이모지: '이모지가 있어요. 나이스에 입력할 수 없어요.',
        }[kind];
        out.push({ start: i, end: j, message: msg, invisibleKind: kind });
        i = j;
      }
      if (/^\s+/.test(s) && s.trim()) out.push({ start: 0, end: s.match(/^\s+/)[0].length, severity: 'warn', message: '글 앞에 공백·줄바꿈이 있어요.' });
      const tail = s.match(/\s+$/);
      if (tail && s.trim()) out.push({ start: s.length - tail[0].length, end: s.length, severity: 'warn', message: '글 끝에 공백·줄바꿈이 있어요.' });
      for (const h of findAll(s, /\n{3,}/g)) out.push({ start: h.start, end: h.end, severity: 'warn', message: '줄바꿈이 3번 이상 이어져요.' });
      return out;
    },
    message: '보이지 않는 문자가 있어요.',
    suggestion: '‘보이지 않는 문자 정리’ 후 다시 확인하세요.',
  },
];
