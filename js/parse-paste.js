// 붙여넣기 입력 파서
// 형식 1: 엑셀에서 복사한 '번호[탭]이름[탭]내용' (또는 '번호[탭]내용') 줄들
// 형식 2: 빈 줄로 구분된 문단들 (문단 순서대로 시작 번호부터)

/** 엑셀 클립보드(TSV) 읽기: 따옴표로 감싼 여러 줄 셀 지원 */
export function parseTSV(text) {
  const rows = [];
  let row = [], cell = '', i = 0, quoted = false;
  const s = text.replace(/\r\n?/g, '\n');
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; i++; continue; }
    if (ch === '\t') { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += ch; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const isNo = (v) => /^\s*\d{1,3}\s*$/.test(v ?? '');
const looksName = (v) => /^\s*[가-힣]{2,4}\s*$/.test(v ?? '');

/** 반환: { format, rows:[{no, name, text}] } */
export function parsePaste(text, startNo = 1) {
  const src = String(text ?? '');
  if (!src.trim()) return { format: null, rows: [] };
  const tsv = parseTSV(src).filter((r) => r.some((c) => c.trim()));
  const numbered = tsv.filter((r) => r.length >= 2 && isNo(r[0]));
  if (numbered.length && numbered.length >= tsv.length * 0.5) {
    const rows = [];
    for (const r of tsv) {
      if (isNo(r[0]) && r.length >= 2) {
        const no = +r[0].trim();
        let name = '', content;
        if (r.length >= 3 && (looksName(r[1]) || !r[1].trim())) { name = r[1].trim(); content = r.slice(2).join('\t'); }
        else content = r.slice(1).join('\t');
        const prev = rows.find((x) => x.no === no);
        if (prev) prev.text += content; // 같은 번호가 다시 나오면 이어 붙임
        else rows.push({ no, name, text: content });
      } else if (rows.length) rows.at(-1).text += '\n' + r.join('\t');
    }
    return { format: '번호·이름·내용 (탭 구분)', rows };
  }
  const paras = src.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return { format: '빈 줄로 구분된 문단', rows: paras.map((p, i) => ({ no: startNo + i, name: '', text: p })) };
}
