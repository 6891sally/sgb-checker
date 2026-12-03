// 텍스트 공통 도구: 공백 정규화, 바이트 계산, 받침 판별, 문장 나누기, 유사도

/** 공백을 모두 지운 문자열 (머리글·제목 비교용) */
export const noSpace = (s) => String(s ?? '').replace(/\s+/g, '');

/** 나이스 방식 바이트 수: 한글 등 비ASCII 3byte, ASCII 1byte, 줄바꿈 2byte */
export function neisBytes(text) {
  let n = 0;
  const s = String(text ?? '').replace(/\r\n/g, '\n');
  for (const ch of s) {
    if (ch === '\n') n += 2;
    else if (ch.codePointAt(0) < 128) n += 1;
    else n += 3;
  }
  return n;
}

/** 글자 수 (줄바꿈 제외) */
export const charCount = (text) => [...String(text ?? '').replace(/\n/g, '')].length;

/** 한글 음절의 종성 번호 (0이면 받침 없음, 한글 음절이 아니면 -1) */
export function jongseong(ch) {
  const code = ch?.codePointAt(0) ?? 0;
  if (code < 0xac00 || code > 0xd7a3) return -1;
  return (code - 0xac00) % 28;
}
export const JONG = { ㄹ: 8, ㄻ: 10, ㅁ: 16 };
export const hasMieumFinal = (ch) => {
  const j = jongseong(ch);
  return j === JONG.ㅁ || j === JONG.ㄻ;
};

export const isHangulSyllable = (ch) => jongseong(ch) >= 0;

/**
 * 문장 나누기. 반환: [{start, end, text}] (end는 마침표 포함 다음 위치)
 * - 날짜(2026.03.01.), 소수(3.5), 괄호 안 마침표에서는 나누지 않는다.
 * - 줄바꿈에서도 나눈다.
 */
export function splitSentences(text) {
  const s = String(text ?? '');
  const out = [];
  let depth = 0;
  let start = 0;
  const push = (end) => {
    // 앞뒤 공백 제외한 범위로 기록
    let a = start, b = end;
    while (a < b && /\s/.test(s[a])) a++;
    while (b > a && /\s/.test(s[b - 1])) b--;
    if (b > a) out.push({ start: a, end: b, text: s.slice(a, b) });
    start = end;
  };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ('([{〈《「『'.includes(ch)) depth++;
    else if (')]}〉》」』'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === '\n') { depth = 0; push(i); continue; }
    if (depth > 0) continue;
    if (ch === '.' || ch === '!' || ch === '?') {
      // 마침표 여러 개(..)는 마지막에서 처리
      if (s[i + 1] === '.' ) continue;
      const prev = s[i - 1] ?? '', next = s[i + 1] ?? '';
      if (ch === '.') {
        if (/\d/.test(prev) && /\d/.test(next)) continue; // 소수
        // 날짜 중간·끝: 2026.03.01. / 2026. 3. 1.
        const before = s.slice(Math.max(0, i - 12), i + 1);
        if (/\d{4}\s?\.(\s?\d{1,2}\s?\.)?$/.test(before) && /^\s?\d/.test(s.slice(i + 1, i + 3))) continue;
        if (next && !/\s/.test(next) && !/["'”’)\]]/.test(next)) continue; // 문장 끝이 아니면 붙은 마침표
      }
      push(i + 1);
    }
  }
  push(s.length);
  return out;
}

/** 공백·문장부호 제거 정규화 (중복 문장 비교용) */
export const normalizeForCompare = (s) =>
  String(s ?? '').normalize('NFC').replace(/[\s.,·ㆍ!?'"“”‘’()\[\]<>《》〈〉「」『』~∼:;\-]/g, '');

/** 문자 3-gram 집합 */
export function trigrams(s) {
  const t = normalizeForCompare(s);
  const set = new Set();
  if (t.length < 3) { if (t) set.add(t); return set; }
  for (let i = 0; i + 3 <= t.length; i++) set.add(t.slice(i, i + 3));
  return set;
}

/** 자카드 유사도 */
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** 정규식 특수문자 이스케이프 */
export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 단어 목록 → 하나의 정규식 (긴 단어 먼저). 단어 안에 정규식이 필요하면 /…/ 형태 문자열 대신 RegExp를 넣는다 */
export function wordsToRegex(words, flags = 'g') {
  const parts = [...words]
    .map((w) => (w instanceof RegExp ? { src: w.source, len: 999 } : { src: escapeRe(w), len: w.length }))
    .sort((a, b) => b.len - a.len)
    .map((p) => p.src);
  return new RegExp(parts.join('|'), flags);
}

/** 어절 단위로 나누기: [{start,end,text}] */
export function eojeols(text) {
  const out = [];
  const re = /[^\s]+/g;
  let m;
  while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  return out;
}

/** HTML 이스케이프 */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** YYYY.MM.DD. 문자열 → 비교용 숫자 (20260301) */
export function dateNum(str) {
  const m = String(str ?? '').match(/(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/);
  if (!m) return null;
  return +m[1] * 10000 + +m[2] * 100 + +m[3];
}
export const fmtDate = (n) =>
  n ? `${Math.floor(n / 10000)}.${String(Math.floor(n / 100) % 100).padStart(2, '0')}.${String(n % 100).padStart(2, '0')}.` : '';

/** 보이지 않는 문자 정리: NBSP·전각공백·탭 → 공백, 폭 없는 문자 제거, NFC 정규화, 앞뒤 공백 제거 */
const CH = (...codes) => String.fromCharCode(...codes);
const RE_SPACE_LIKE = new RegExp(`[${CH(0xa0, 0x3000, 9)}]`, 'g');
const RE_ZERO_WIDTH = new RegExp(`[${CH(0x200b, 0x200c, 0x200d, 0x2060, 0xfeff)}]`, 'g');
const RE_LINE_SEP = new RegExp(`[${CH(0x2028, 0x2029)}]`, 'g');
const RE_CONTROL = new RegExp(`[${CH(0)}-${CH(8)}${CH(11)}${CH(12)}${CH(14)}-${CH(31)}${CH(127)}-${CH(159)}]`, 'g');
export function cleanInvisible(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(RE_SPACE_LIKE, ' ')
    .replace(RE_ZERO_WIDTH, '')
    .replace(/\r\n?/g, '\n')
    .replace(RE_LINE_SEP, '\n')
    .replace(RE_CONTROL, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\s+|\s+$/g, '');
}
