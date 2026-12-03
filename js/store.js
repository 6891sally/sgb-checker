// 학생 데이터 (메모리에만 보관 — 새로고침하면 사라짐)
import { SUBJECTS_ALL } from './parse-xlsx.js';
import { REASON_PHRASES } from '../data/banned.js';
import { noSpace } from './util/text.js';

export const CHANG_SUBS = ['자율', '동아리', '진로'];
const CHANG_LABEL = { 자율: '창체 · 자율·자치활동', 동아리: '창체 · 동아리활동', 진로: '창체 · 진로활동' };

const ORDER = (key) => {
  const [area, sub] = key.split('-');
  if (area === '창체') return 100 + CHANG_SUBS.indexOf(sub);
  if (area === '교과') { const i = SUBJECTS_ALL.indexOf(sub); return 200 + (i < 0 ? 50 : i); }
  if (area === '행발') return 300;
  return 400;
};

export function makeField(area, sub, text) {
  const key = sub ? `${area}-${sub}` : area;
  const label = area === '창체' ? CHANG_LABEL[sub] : area === '교과' ? `교과 · ${sub}` : area === '행발' ? '행동특성 및 종합의견' : '출결 특기사항';
  return { key, area, sub: sub ?? null, label, text: text ?? '', original: text ?? '' };
}

export function createState() {
  return { students: new Map(), loaded: { 창체: false, 교과: false, 행발: false, 출결: false }, files: [], className: '' };
}

function getStudent(state, no) {
  if (!state.students.has(no)) {
    const s = { no, name: '', nameFromFile: '', inFile: { 창체: false, 교과: false, 행발: false, 출결: false }, fields: [] };
    s.field = (key) => s.fields.find((f) => f.key === key);
    state.students.set(no, s);
  }
  return state.students.get(no);
}

function setField(s, field) {
  s.fields = s.fields.filter((f) => f.key !== field.key);
  s.fields.push(field);
  s.fields.sort((a, b) => ORDER(a.key) - ORDER(b.key));
}

/** 파서 결과를 합치기 (같은 종류 파일을 다시 넣으면 그 영역만 바꿈) */
export function mergeParsed(state, parsed, fileName) {
  const { type, records } = parsed;
  if (parsed.className) state.className = parsed.className.replace(/(\d학년)(\d)/, '$1 $2');
  state.loaded[type] = true;
  for (const s of state.students.values()) {
    if (!s.inFile[type]) continue;
    s.inFile[type] = false;
    s.fields = s.fields.filter((f) => f.area !== type);
  }
  for (const rec of records) {
    const s = getStudent(state, rec.no);
    s.inFile[type] = true;
    if (rec.name) s.nameFromFile = rec.name;
    if (type === '창체') for (const sub of CHANG_SUBS) setField(s, makeField('창체', sub, rec.areas[sub] ?? ''));
    else if (type === '교과') {
      if (rec.pre) setField(s, makeField('교과', '(과목 미지정)', rec.pre));
      for (const sj of rec.subjects) {
        const prev = s.field(`교과-${sj.subject}`);
        // 같은 과목이 두 번 나오면 이어 붙임
        setField(s, makeField('교과', sj.subject, prev ? `${prev.text}\n${sj.text}` : sj.text));
      }
    } else if (type === '행발') setField(s, makeField('행발', null, rec.text));
    else if (type === '출결') setField(s, makeField('출결', null, rec.text));
  }
  state.files = state.files.filter((f) => f.type !== type || f.type === '붙여넣기');
  state.files.push({ name: fileName, type, count: records.length });
}

/** 붙여넣기 입력: 한 영역의 [{no, name, text}] 넣기 */
export function mergePasted(state, area, sub, rows) {
  state.loaded[area] = true;
  for (const r of rows) {
    const s = getStudent(state, r.no);
    s.inFile[area] = true;
    if (r.name) s.nameFromFile ||= r.name;
    setField(s, makeField(area, sub, r.text));
    if (area === '창체') for (const k of CHANG_SUBS) if (!s.field(`창체-${k}`)) setField(s, makeField('창체', k, ''));
  }
  state.files.push({ name: `붙여넣기: ${area}${sub ? ' ' + sub : ''}`, type: '붙여넣기', count: rows.length });
}

/** 이름 적용: 명렬표 우선, 없으면 파일의 이름 */
export function applyRoster(state, roster) {
  for (const s of state.students.values()) s.name = roster.get(s.no) || s.nameFromFile || '';
}

export const isReasonPhrase = (field) => {
  const list = REASON_PHRASES[field.area] ?? [];
  const t = noSpace(field.text);
  return !!t && list.some((p) => noSpace(p) === t);
};

/** 교과 전체 글 다시 만들기 (복사용) */
export function gyoFullText(s) {
  return s.fields.filter((f) => f.area === '교과' && f.text.trim()).map((f) => `${f.sub}: ${f.text}`).join('\n\n');
}
