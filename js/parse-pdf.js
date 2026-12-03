// [실험 기능] 나이스 PDF 파서
// pdf.js로 글자 조각을 위치와 함께 뽑고 → y좌표로 줄을 다시 만들고 → 머리글 줄의 x좌표로 열을 나눈 뒤
// 엑셀과 같은 규칙(머리글 반복·꼬리말·페이지 잘림)으로 처리한다. 샘플 PDF 없이 만든 구조라 결과를 꼭 확인할 것.
import { parseNeisGrid } from './parse-xlsx.js';
import { noSpace } from './util/text.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

async function loadPdfjs() {
  const pdfjs = await import(PDFJS);
  // 다른 주소의 워커는 바로 만들 수 없어 blob URL로 감싼다 (파일 내용은 전송되지 않음)
  const src = await (await fetch(WORKER)).text();
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  return pdfjs;
}

/** 한 페이지의 글자 조각 → 줄 [{y, items:[{x, w, str}]}] */
function toLines(items, tol = 2.5) {
  const lines = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let line = lines.find((l) => Math.abs(l.y - y) <= tol);
    if (!line) { line = { y, items: [] }; lines.push(line); }
    line.items.push({ x, w: it.width, str: it.str, h: it.height || 10 });
  }
  lines.sort((a, b) => b.y - a.y); // 위에서 아래로
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines;
}

/** 줄 안에서 가까운 조각끼리 묶어 '칸' 만들기 */
function toCells(line) {
  const cells = [];
  for (const it of line.items) {
    const last = cells.at(-1);
    if (last && it.x - last.end < it.h * 1.2) { last.str += (it.x - last.end > it.h * 0.25 ? ' ' : '') + it.str; last.end = it.x + it.w; }
    else cells.push({ x: it.x, end: it.x + it.w, str: it.str });
  }
  return cells;
}

export async function parsePdfFile(file) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const grid = [];
  let colX = null; // 머리글에서 찾은 열 시작 x좌표
  let pendingHeader = null;
  const mapRow = (cells) => {
    const row = new Array(colX.length).fill(null);
    for (const c of cells) {
      let col = 0;
      for (let i = 0; i < colX.length; i++) if (c.x >= colX[i] - 4) col = i;
      row[col] = row[col] === null ? c.str : row[col] + ' ' + c.str;
    }
    return row;
  };
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let seenHeader = false;
    for (const line of toLines(tc.items)) {
      const cells = toCells(line);
      const texts = cells.map((c) => noSpace(c.str));
      const joined = texts.join('');
      if (texts.includes('번호') && texts.includes('학년')) seenHeader = true;
      // 페이지 위쪽(출력일·제목·학급)은 첫 페이지에서만 제목 판별용으로 쓰고, 꼬리말(쪽수·학교명)은 버린다
      if (!seenHeader) { if (p === 1) grid.push([cells.map((c) => c.str).join(' ')]); continue; }
      if (/^\d+\/\d+$/.test(joined) || /^\d+\/\d+[가-힣]*학교$/.test(joined) || /^[가-힣]+학교$/.test(joined)) continue;
      // 머리글 줄: 번호·성명·학년 → 다음 줄(창체의 영역·특기사항)까지 보고 열을 정한다
      if (texts.includes('번호') && texts.includes('학년')) { pendingHeader = cells; continue; }
      if (pendingHeader) {
        const second = texts.includes('영역') && texts.includes('특기사항');
        const base = second ? pendingHeader.filter((c) => /번호|성명|학년/.test(noSpace(c.str))) : pendingHeader;
        colX = [...base, ...(second ? cells : [])].map((c) => c.x).sort((a, b) => a - b);
        grid.push(mapRow(pendingHeader));
        pendingHeader = null;
        if (second) { grid.push(mapRow(cells)); continue; }
      }
      if (!colX) { grid.push([cells.map((c) => c.str).join(' ')]); continue; } // 제목 등
      grid.push(mapRow(cells)); // 번호 없는 줄은 파서가 이전 학생 글에 이어 붙인다
    }
  }
  const parsed = parseNeisGrid(grid);
  parsed.experimental = true;
  return parsed;
}
