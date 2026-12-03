// 규칙 작성용 도우미
import { wordsToRegex } from '../util/text.js';

/** 문자열/정규식 목록을 전역 정규식 하나로 */
export const re = (list, flags = 'g') => wordsToRegex(list, flags);

/** 정규식의 모든 일치 범위 */
export function findAll(text, regex) {
  const out = [];
  const r = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
  let m;
  while ((m = r.exec(text))) {
    if (m[0] === '') { r.lastIndex++; continue; }
    out.push({ start: m.index, end: m.index + m[0].length, text: m[0], m });
  }
  return out;
}

/** 예외 범위 목록 */
export function exceptRanges(text, exceptions) {
  if (!exceptions || !exceptions.length) return [];
  return findAll(text, exceptions instanceof RegExp ? exceptions : re(exceptions));
}
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export const overlapsAny = (a, list) => list.some((b) => overlaps(a, b));

/** 단어 목록 규칙을 간단히 만드는 함수: 일치마다 finding 하나 */
export function listCheck(words, { except = [], message, suggestion } = {}) {
  const rx = re(words);
  const ex = except.length ? re(except) : null;
  return (field) => {
    const exs = ex ? findAll(field.text, ex) : [];
    return findAll(field.text, rx)
      .filter((h) => !overlapsAny(h, exs))
      .map((h) => ({
        start: h.start, end: h.end,
        message: typeof message === 'function' ? message(h.text) : message,
        suggestion: typeof suggestion === 'function' ? suggestion(h.text) : suggestion,
      }));
  };
}

/** 줄 끝 위치 등 계산 없이 field 전체를 가리키는 finding */
export const wholeField = (field, extra = {}) => ({ start: 0, end: 0, whole: true, ...extra });
