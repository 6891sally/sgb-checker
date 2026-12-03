// 나이스 학교생활기록부 엑셀(인쇄용 보고서 양식) 파서
// - 페이지마다 반복되는 머리글 행에서 열 위치를 찾는다 (열 문자 하드코딩 없음)
// - 페이지 꼬리말(쪽수, 학교명)과 상단 정보는 무시한다
// - 페이지가 바뀌며 잘린 글은 같은 번호(창체는 같은 번호+영역)로 구분자 없이 이어 붙인다
// SheetJS: cdn.sheetjs.com이 막힌 학교망이 있어 jsDelivr(npm 0.18.5)를 쓴다.
// (0.18.5의 알려진 취약점은 악의적으로 조작된 파일을 열 때만 해당 — 본인 나이스 파일만 여는 용도)
import * as XLSX from 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm';
import { noSpace } from './util/text.js';

export const TITLES = {
  학교생활기록부행동특성및종합의견: '행발',
  학교생활기록부교과학습발달상황: '교과',
  학교생활기록부창의적체험활동상황: '창체',
};

export const SUBJECTS_ALL = ['국어', '사회', '도덕', '수학', '과학', '실과', '체육', '음악', '미술', '영어', '학교자율시간'];
const SUBJECT_RE = new RegExp(`(?:^|\\n)[ \\t]*(${SUBJECTS_ALL.join('|')})[ \\t]*:[ \\t]*`, 'g');

/** ArrayBuffer → 2차원 배열(절대 행·열 위치) */
export function workbookToGrid(buf) {
  const wb = XLSX.read(buf, { type: 'array', cellText: false, cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const grid = [];
  for (let r = 0; r <= range.e.r; r++) {
    const row = [];
    for (let c = 0; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      row.push(cell && cell.v !== undefined ? cell.v : null);
    }
    grid.push(row);
  }
  return grid;
}

export const toNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? Math.round(n) : null;
};
// 엑셀 셀 안 줄바꿈(\r\n)은 일반 줄바꿈으로 맞춘다 (따로 떨어진 \r만 점검 대상)
const str = (v) => (v === null || v === undefined ? '' : String(v).replace(/\r\n/g, '\n'));

export function detectType(grid) {
  for (const row of grid.slice(0, 15)) {
    for (const v of row) {
      const t = noSpace(v);
      if (!t) continue;
      for (const [title, type] of Object.entries(TITLES)) if (t.includes(title)) return type;
    }
  }
  return null;
}

/** 창체 영역명 → 자율/동아리/진로 */
export function areaKey(name) {
  const t = noSpace(name);
  if (t.includes('자율') || t.includes('자치')) return '자율';
  if (t.includes('동아리')) return '동아리';
  if (t.includes('진로')) return '진로';
  return null;
}

/** 교과 글을 과목별로 나누기. 반환 {pre, subjects:[{subject, text}]} */
export function splitSubjects(full) {
  const text = String(full ?? '').replace(/\r\n/g, '\n');
  const marks = [];
  let m;
  SUBJECT_RE.lastIndex = 0;
  while ((m = SUBJECT_RE.exec(text))) marks.push({ subject: m[1], at: m.index, bodyStart: m.index + m[0].length });
  const pre = (marks.length ? text.slice(0, marks[0].at) : text).replace(/^\s+|\s+$/g, '');
  const subjects = marks.map((mk, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].at : text.length;
    // 과목 사이 구분용 줄바꿈만 떼어 낸다 (다른 공백은 점검 대상이라 남김)
    return { subject: mk.subject, text: text.slice(mk.bodyStart, end).replace(/\n+$/, '') };
  });
  return { pre, subjects };
}

/** 머리글 행 판별: 번호·성명·학년 칸 위치 */
function findHeader(row) {
  let no = -1, name = -1, grade = -1;
  row.forEach((v, i) => {
    const t = noSpace(v);
    if (t === '번호') no = i;
    else if (t === '성명') name = i;
    else if (t === '학년') grade = i;
  });
  return no >= 0 && grade >= 0 ? { no, name, grade } : null;
}

/** 2차원 배열 → 파싱 결과 */
export function parseNeisGrid(grid) {
  const type = detectType(grid);
  if (!type) throw new Error('나이스 생활기록부 양식의 제목(행발·교과·창체)을 찾지 못했어요.');
  let className = '';
  for (const row of grid.slice(0, 12)) for (const v of row) if (/^\d학년\s*\d+반$/.test(noSpace(v))) className = noSpace(v);

  let cols = null; // 현재 페이지의 열 위치
  const records = new Map(); // 번호 → 기록
  const order = [];
  let lastNo = null;
  let lastArea = null;
  const get = (no) => {
    if (!records.has(no)) { records.set(no, { no, name: '', text: '', areas: {} }); order.push(no); }
    return records.get(no);
  };

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    const header = findHeader(row);
    if (header) {
      cols = { ...header, content: -1, area: -1 };
      // 내용 열: 머리글 행에서 학년 칸 오른쪽의 첫 제목 칸
      for (let c = header.grade + 1; c < row.length; c++) if (noSpace(row[c])) { cols.content = c; break; }
      if (type === '창체') {
        // 2번째 머리글 줄: 영역 / 특기사항
        const next = grid[r + 1] || [];
        next.forEach((v, c) => {
          const t = noSpace(v);
          if (t === '영역') cols.area = c;
          else if (t === '특기사항') cols.content = c;
        });
        r++; // 두 번째 머리글 줄 건너뛰기
      }
      lastArea = null;
      continue;
    }
    if (!cols) continue; // 첫 머리글 전(출력일·제목·학급)

    const no = toNum(row[cols.no]);
    const content = str(row[cols.content]);
    if (type === '창체') {
      const area = cols.area >= 0 ? areaKey(row[cols.area]) : null;
      if (!area && no === null) continue; // 꼬리말 등
      const useNo = no ?? lastNo;
      if (useNo === null) continue;
      const rec = get(useNo);
      if (no !== null) { lastNo = no; if (cols.name >= 0 && noSpace(row[cols.name])) rec.name = noSpace(row[cols.name]); }
      const a = area ?? lastArea; // 영역 칸이 비면 직전 영역의 이어지는 줄
      if (!a) continue;
      lastArea = a;
      rec.areas[a] = (rec.areas[a] ?? '') + content;
    } else {
      if (no === null) {
        // 번호 없이 내용만 있는 줄 → 직전 학생 글의 이어짐 (꼬리말은 내용 열이 비어 있음)
        if (content && lastNo !== null) get(lastNo).text += content;
        continue;
      }
      const rec = get(no);
      lastNo = no;
      if (cols.name >= 0 && noSpace(row[cols.name])) rec.name = noSpace(row[cols.name]);
      rec.text += content; // 같은 번호가 다시 나오면 구분자 없이 이어 붙인다
    }
  }

  const list = order.map((no) => records.get(no)).sort((a, b) => a.no - b.no);
  if (type === '교과') for (const rec of list) Object.assign(rec, splitSubjects(rec.text));
  if (type === '창체') for (const rec of list) for (const k of ['자율', '동아리', '진로']) rec.areas[k] ??= '';
  return { type, className, records: list };
}

export async function parseXlsxFile(file) {
  const buf = await file.arrayBuffer();
  return parseNeisGrid(workbookToGrid(buf));
}
