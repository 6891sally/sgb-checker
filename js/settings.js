// 설정 (학생 정보가 아닌 값만 localStorage에 저장)
import { dateNum } from './util/text.js';

const KEY = 'sgb-checker:settings:v1';
const ROSTER_KEY = 'sgb-checker:roster:v1';

export const DEFAULT_SETTINGS = {
  year: 2026,
  grade: 5,
  semester: 2,
  sem1: '2026.03.01.~2026.08.18.',
  sem2: '2026.08.19.~2027.02.28.',
  yearEnd: '2027.02.28.',
  graduation: '',
  subjects: ['국어', '사회', '도덕', '수학', '과학', '실과', '체육', '음악', '미술', '영어'],
  schoolTime: false, // 학교자율시간
  byteLimits: { 자율: '', 동아리: '', 진로: '', 교과: '', 행발: '', 출결: '' },
  longAbsenceDays: 10,
  noVolunteerNote: true,
  longSentence: 100,
  shortSentence: 12,
  rememberRoster: false,
};

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...structuredClone(DEFAULT_SETTINGS), ...raw, byteLimits: { ...DEFAULT_SETTINGS.byteLimits, ...(raw.byteLimits || {}) } };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}
export function saveSettings(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** 명렬표: 체크박스를 켰을 때만 저장 */
export function loadRoster() {
  try { return localStorage.getItem(ROSTER_KEY) || ''; } catch { return ''; }
}
export function saveRoster(text, remember) {
  if (remember) localStorage.setItem(ROSTER_KEY, text);
  else localStorage.removeItem(ROSTER_KEY);
}

/** '번호 이름' 줄들 → Map */
export function parseRoster(text) {
  const m = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const r = line.trim().match(/^(\d+)\s*[.\t,:)]?\s*([가-힣A-Za-z]{2,10})/);
    if (r) m.set(+r[1], r[2]);
  }
  return m;
}

/** 기간 문자열 → [시작, 끝] 숫자 */
export function periodNums(str) {
  const parts = String(str || '').split(/[~∼〜～]/);
  return [dateNum(parts[0]), dateNum(parts[1])];
}
