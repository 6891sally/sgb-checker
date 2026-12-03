// 규칙 기반 '다듬은 예시' 만들기 (AI 미사용 · 브라우저 안에서만 동작)
// 사전(data/refine.js, brands.js, spelling.js)에 있는 대로 기계적으로 바꾸고, 바꾼 내역을 함께 돌려준다.
// 대회·수상처럼 지워야 하는 내용이나 문장을 새로 써야 하는 부분은 바꾸지 않는다 → 교사가 직접 고친다.
import * as R from '../data/refine.js';
import { SPELLING, CHECK_DEPENDENT_NOUN_AFTER_RIEUL } from '../data/spelling.js';
import { BRAND_MATCHERS } from './rules/expression.js';
import { MIX_GROUPS } from './rules/notation.js';
import { cleanInvisible, escapeRe, jongseong, JONG, hasMieumFinal } from './util/text.js';

/** 받침에 맞게 조사 고르기: 바꿔 넣은 낱말 뒤의 을/를, 이/가, 은/는, 과/와, 으로/로 */
function fixParticle(word, rest) {
  const last = word.at(-1);
  const j = jongseong(last);
  const has = j > 0; // 한글이 아니면(-1) 받침 없음으로 본다
  // 조사 뒤가 한글이 아닐 때만 조사로 본다 ('패들렛이용'의 '이'를 조사로 오해하지 않게)
  const m = rest.match(/^(을|를|이|가|은|는|과|와|으로|로)(?=[^가-힣]|$)/);
  if (!m) return null;
  const pairs = { 을: ['을', '를'], 를: ['을', '를'], 이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'], 과: ['과', '와'], 와: ['과', '와'], 으로: ['으로', '로'], 로: ['으로', '로'] };
  const [withJ, without] = pairs[m[1]];
  let want = has ? withJ : without;
  if ((m[1] === '으로' || m[1] === '로') && j === JONG.ㄹ) want = '로';
  return want === m[1] ? null : { len: m[1].length, want };
}

export function refineText(input) {
  let out = String(input ?? '');
  const changes = [];
  const note = (label, from, to) => {
    if (from === to) return;
    const c = changes.find((x) => x.label === label && x.from === from && x.to === to);
    if (c) c.count++;
    else changes.push({ label, from, to, count: 1 });
  };
  /** 정규식으로 바꾸고 내역 남기기. rep는 문자열($1 가능) 또는 함수 */
  const sub = (rx, rep, label) => {
    out = out.replace(rx, (...args) => {
      const m = args[0];
      // 문자열이면 $1, $2만 직접 채운다 (앞뒤 조건 (?=…)이 있는 정규식도 맞게 바뀌도록)
      const r = typeof rep === 'function' ? rep(...args) : rep.replace(/\$(\d)/g, (_, k) => (typeof args[k] === 'string' ? args[k] : ''));
      note(label, m, r);
      return r;
    });
  };

  // 1) 보이지 않는 문자
  const cleaned = cleanInvisible(out);
  if (cleaned !== out) note('보이지 않는 문자 정리', '(NBSP·폭 없는 공백·탭·앞뒤 공백 등)', '정리');
  out = cleaned;

  // 2) 기호 통일
  for (const g of MIX_GROUPS.filter((x) => x.standard)) {
    const others = Object.keys(g.kinds).filter((k) => k !== g.standard);
    sub(new RegExp(`[${others.map(escapeRe).join('')}]`, 'g'), g.standard, `${g.name} 통일`);
  }

  // 3) 날짜 형식
  sub(/(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?:\s*\.)?/g, (m, y, mo, d) => `${y}.${mo.padStart(2, '0')}.${d.padStart(2, '0')}.`, '날짜 형식');

  // 4) 맞춤법·띄어쓰기
  for (const sp of SPELLING) {
    const rx = sp.wrong instanceof RegExp ? new RegExp(sp.wrong.source, 'g') : new RegExp(escapeRe(sp.wrong), 'g');
    if (sp.fix) sub(rx, (m) => sp.fix(m), '맞춤법·띄어쓰기');
    else if (!/[/~]/.test(sp.right)) sub(rx, () => sp.right, '맞춤법·띄어쓰기');
  }
  if (CHECK_DEPENDENT_NOUN_AFTER_RIEUL)
    sub(/([가-힣])(수|때)(?=[\s있없도가는밖에마.,]|$)/g, (m, a, b) => (jongseong(a) === JONG.ㄹ && '할될볼갈알쓸줄올을낼설살놀풀펼칠맡'.includes(a) ? `${a} ${b}` : m), '맞춤법·띄어쓰기');
  // 5) 상호명 → 일반 명칭 (뒤 조사도 받침에 맞게)
  for (const b of BRAND_MATCHERS) {
    if (!b.replace) continue;
    let res = '', last = 0, m;
    const rx = new RegExp(b.rx.source, b.rx.flags.includes('g') ? b.rx.flags : b.rx.flags + 'g');
    while ((m = rx.exec(out))) {
      if (!m[0]) { rx.lastIndex++; continue; }
      res += out.slice(last, m.index) + b.replace;
      let end = m.index + m[0].length;
      const p = fixParticle(b.replace, out.slice(end));
      note('상호명 → 일반 명칭', m[0], b.replace);
      if (p) { res += p.want; end += p.len; }
      last = end;
      rx.lastIndex = end;
    }
    out = res + out.slice(last);
  }

  // 6) 구어체·감탄 부호
  for (const [rx, rep] of R.COLLOQUIAL_REPLACE) sub(rx, rep, '구어체 → 문어체');
  sub(/[!?]+(?=\s|$)/g, '.', '느낌표·물음표 → 마침표');

  // 7) 비교 표현
  for (const rx of R.COMPARISON_REMOVE) sub(rx, '', '비교 표현 빼기');
  for (const [rx, rep] of R.COMPARISON_REPLACE) sub(rx, rep, '비교 표현 바꾸기');

  // 8) 과장 표현
  for (const [rx, rep] of R.EXAGGERATION_REPLACE) sub(rx, rep, '과장 표현 줄이기');

  // 9) 요구·지적 말투
  for (const [rx, rep] of R.DEMAND_REPLACE) sub(rx, rep, '지적 말투 → 기대 표현');
  sub(/([가-힣]+)([이가])\s?부족함\./g, (m, w) => `${w}${jongseong(w.at(-1)) > 0 ? '을' : '를'} 기르면 더욱 성장할 것으로 기대됨.`, '지적 말투 → 기대 표현');

  // 10) 학생 지칭(주어)
  sub(R.STUDENT_REF_REMOVE, (m, pre) => pre, '학생 지칭 빼기');

  // 11) 명사형 종결
  const endings = [...R.ENDING_MAP].sort((a, b) => b[0].length - a[0].length);
  const endRx = new RegExp(`(${endings.map(([k]) => escapeRe(k)).join('|')})(?=\\s|["'”’)\\]]|$)`, 'g');
  sub(endRx, (m) => endings.find(([k]) => k === m)[1], '명사형 종결');
  // 줄 끝·글 끝에 마침표 빠진 명사형
  sub(/([가-힣])(?=\s*(?:\n|$))/g, (m, ch) => (hasMieumFinal(ch) ? `${ch}.` : m), '마침표 넣기');

  // 12) 공백·문장부호 마무리
  sub(/\.{2,}/g, '.', '마침표 두 번');
  sub(/[ \t]+(?=[.,])/g, '', '문장부호 앞 공백');
  sub(/,(?=[가-힣A-Za-z])/g, ', ', '쉼표 뒤 띄어쓰기');
  sub(/ {2,}/g, ' ', '두 칸 이상 공백');
  out = out.replace(/^\s+|\s+$/g, '');

  return { text: out, changes };
}

/** 낱말 단위 비교 (LCS) → [{op:'eq'|'del'|'ins', text}] */
export function diffTokens(a, b) {
  const tok = (s) => s.match(/\s+|[가-힣A-Za-z0-9]+|[\s\S]/gu) ?? [];
  const A = tok(a), B = tok(b);
  const n = A.length, m = B.length;
  if (n * m > 4e6) return [{ op: 'del', text: a }, { op: 'ins', text: b }];
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = [];
  const push = (op, text) => { const l = ops.at(-1); if (l && l.op === op) l.text += text; else ops.push({ op, text }); };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { push('eq', A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push('del', A[i++]);
    else push('ins', B[j++]);
  }
  while (i < n) push('del', A[i++]);
  while (j < m) push('ins', B[j++]);
  // 바뀐 곳 사이에 낀 공백만 같은 부분은 바뀐 덩어리에 합치고, 덩어리마다 '지운 글 → 넣은 글' 한 번씩 보이게 정리
  const out = [];
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k];
    const gap = o.op === 'eq' && /^\s+$/.test(o.text) && k > 0 && k < ops.length - 1 && ops[k - 1].op !== 'eq' && ops[k + 1].op !== 'eq';
    if (o.op === 'eq' && !gap) { out.push({ ...o }); continue; }
    let last = out.at(-1);
    if (!last || last.op !== 'chg') out.push((last = { op: 'chg', del: '', ins: '' }));
    if (gap) { last.del += o.text; last.ins += o.text; }
    else last[o.op] += o.text;
  }
  return out.flatMap((o) => (o.op === 'chg' ? [o.del && { op: 'del', text: o.del }, o.ins && { op: 'ins', text: o.ins }].filter(Boolean) : [o]));
}
