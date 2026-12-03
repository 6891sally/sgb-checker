// 반 전체를 보고 판단하는 규칙: 빈칸, 학생 간 중복 문장, 혼용 요약, 행발 학기 표기
import { splitSentences, normalizeForCompare, trigrams, jaccard, noSpace } from '../util/text.js';
import { MIX_GROUPS, mixOccurrences, kindLabel } from './notation.js';

const CHANG_LABEL = { 자율: '자율·자치활동', 동아리: '동아리활동', 진로: '진로활동' };

export const classRules = [
  {
    id: 'blank', name: '빈칸·누락', category: '빈칸·분량', severity: 'warn', ref: '기재요령 p.80, p.102',
    classCheck: (ctx) => {
      const findings = [], summary = [];
      const S = ctx.students;
      // 창체
      if (ctx.loaded.창체) {
        const inFile = S.filter((s) => s.inFile.창체);
        for (const sub of ['자율', '동아리', '진로']) {
          const empty = inFile.filter((s) => !s.field(`창체-${sub}`)?.text.trim());
          if (!empty.length) continue;
          if (empty.length === inFile.length) {
            let msg = `${CHANG_LABEL[sub]}이 모든 학생 공란이에요 — 아직 입력 전이거나 편성하지 않은 영역인지 확인하세요.`;
            if (sub === '진로' && ctx.grade >= 5) msg += ' (5·6학년은 진로희망분야 입력이 원칙 — 별도 란도 확인)';
            summary.push({ severity: 'warn', category: '빈칸·분량', message: msg });
          } else
            for (const s of empty)
              findings.push({ studentNo: s.no, fieldKey: `창체-${sub}`, start: 0, end: 0, whole: true, ruleRef: '기재요령 p.80',
                message: `${CHANG_LABEL[sub]}이 비어 있어요. 활동이 없으면 사유 문구(예: 장기결석으로 활동 내용이 없음.)를 입력하고, 아니면 누락인지 확인하세요.` });
        }
        const missing = S.filter((s) => !s.inFile.창체).map((s) => s.no);
        if (missing.length) summary.push({ severity: 'info', category: '빈칸·분량', message: `창체 파일에 없는 학생: ${missing.join(', ')}번` });
      }
      // 행발
      if (ctx.loaded.행발) {
        for (const s of S) {
          const f = s.field('행발');
          if (s.inFile.행발 && !f?.text.trim())
            findings.push({ studentNo: s.no, fieldKey: '행발', start: 0, end: 0, whole: true, severity: 'error', ruleRef: '기재요령 p.102', message: '행동특성 및 종합의견이 비어 있어요. 모든 학생에게 기재해야 해요.' });
        }
        const missing = S.filter((s) => !s.inFile.행발).map((s) => s.no);
        if (missing.length) summary.push({ severity: 'info', category: '빈칸·분량', message: `행발 파일에 없는 학생 ${missing.length}명: ${missing.join(', ')}번 (아직 입력 전인지 확인)` });
      }
      // 교과
      if (ctx.loaded.교과) {
        const inFile = S.filter((s) => s.inFile.교과);
        const has = (s, subj) => !!s.field(`교과-${subj}`)?.text.trim();
        const allMissing = ctx.subjects.filter((subj) => inFile.every((s) => !has(s, subj)));
        if (allMissing.length) summary.push({ severity: 'warn', category: '빈칸·분량', message: `모든 학생에게 없는 과목: ${allMissing.join(', ')} — 아직 입력 전인지 확인하세요.` });
        for (const s of inFile) {
          const miss = ctx.subjects.filter((subj) => !allMissing.includes(subj) && !has(s, subj));
          if (miss.length) findings.push({ studentNo: s.no, fieldKey: null, area: '교과', start: 0, end: 0, whole: true, message: `${miss.join(', ')} 과목이 없어요.` });
        }
        const missing = S.filter((s) => !s.inFile.교과).map((s) => s.no);
        if (missing.length) summary.push({ severity: 'info', category: '빈칸·분량', message: `교과 파일에 없는 학생: ${missing.join(', ')}번` });
      }
      return { findings, summary };
    },
  },
  {
    id: 'dup-between', name: '학생 간 같은 문장', category: '복붙 실수', severity: 'warn', ref: '반 전체 점검',
    classCheck: (ctx) => {
      const sents = [];
      for (const s of ctx.students)
        for (const f of s.fields)
          if (f.text && !f.isReason)
            for (const x of splitSentences(f.text)) if (x.text.length >= 15) sents.push({ s, f, x, norm: normalizeForCompare(x.text), g: trigrams(x.text) });
      const groups = []; // {kind, items}
      const used = new Set();
      // 1) 정규화 후 완전히 같은 문장
      const byNorm = new Map();
      sents.forEach((it, i) => { if (!byNorm.has(it.norm)) byNorm.set(it.norm, []); byNorm.get(it.norm).push(i); });
      for (const idx of byNorm.values()) {
        const studs = new Set(idx.map((i) => sents[i].s.no));
        if (studs.size >= 2) { groups.push({ kind: 'same', items: idx.map((i) => sents[i]) }); idx.forEach((i) => used.add(i)); }
      }
      // 2) 3-gram 자카드 0.8 이상
      for (let i = 0; i < sents.length; i++) {
        if (used.has(i)) continue;
        const items = [sents[i]];
        for (let j = i + 1; j < sents.length; j++) {
          if (used.has(j) || sents[j].s.no === sents[i].s.no) continue;
          const len = sents[i].g.size, len2 = sents[j].g.size;
          if (Math.min(len, len2) / Math.max(len, len2) < 0.8) continue;
          if (jaccard(sents[i].g, sents[j].g) >= 0.8) { items.push(sents[j]); used.add(j); }
        }
        if (items.length >= 2) { used.add(i); groups.push({ kind: 'similar', items }); }
      }
      const findings = [];
      for (const g of groups)
        for (const it of g.items) {
          const others = [...new Set(g.items.filter((o) => o.s.no !== it.s.no).map((o) => o.s.no))];
          if (!others.length) continue;
          // 교과는 성취기준 문장을 함께 쓰는 경우가 많아 '참고'로 낮춘다
          const gyo = it.f.area === '교과';
          findings.push({ studentNo: it.s.no, fieldKey: it.f.key, start: it.x.start, end: it.x.end, severity: gyo ? 'info' : 'warn',
            message: `${g.kind === 'same' ? '같은 문장' : '거의 같은 문장'}을 ${others.join(', ')}번 학생도 썼어요.${gyo ? ' (교과는 성취기준 문장이면 괜찮을 수 있어요)' : ''}` });
        }
      ctx.dupGroups = groups;
      return { findings, summary: groups.length ? [{ severity: 'warn', category: '복붙 실수', message: `학생 간 같은·비슷한 문장 ${groups.length}묶음 (반 전체 보기에서 확인)` }] : [] };
    },
  },
  {
    id: 'mix-class', name: '반 전체 기호 혼용', category: '표기 통일', severity: 'style', ref: '표기 통일',
    classCheck: (ctx) => {
      const summary = [];
      for (const g of MIX_GROUPS) {
        const counts = {};
        for (const s of ctx.students) for (const f of s.fields) if (f.text) for (const o of mixOccurrences(f.text, g)) counts[o.kind] = (counts[o.kind] ?? 0) + 1;
        const kinds = Object.keys(counts);
        if (kinds.length >= 2)
          summary.push({ severity: 'style', category: '표기 통일', message: `${g.name} ${kinds.length}종류 사용 중: ${kinds.map((k) => `${kindLabel(g, k)} ${counts[k]}회`).join(', ')}` });
      }
      return { findings: [], summary };
    },
  },
  {
    id: 'length-gap', name: '분량 편차', category: '빈칸·분량', severity: 'info', ref: '반 전체 점검 (평균의 60% 미만)',
    classCheck: (ctx) => {
      const findings = [];
      const byKey = new Map();
      for (const s of ctx.students) for (const f of s.fields) if (f.text.trim() && !f.isReason) {
        if (!byKey.has(f.key)) byKey.set(f.key, []);
        byKey.get(f.key).push({ s, f, n: [...f.text.replace(/\s/g, '')].length });
      }
      for (const list of byKey.values()) {
        if (list.length < 4) continue;
        const mean = list.reduce((a, x) => a + x.n, 0) / list.length;
        for (const x of list)
          if (x.n < mean * 0.6)
            findings.push({ studentNo: x.s.no, fieldKey: x.f.key, start: 0, end: 0, whole: true,
              message: `${x.f.label} 분량이 ${x.n}자로 반 평균(${Math.round(mean)}자)의 60%보다 적어요.` });
      }
      return { findings, summary: [] };
    },
  },
  {
    id: 'haeng-semester-label', name: '행발 학기 표기', category: '행발', severity: 'info', ref: '행발 표기 통일',
    classCheck: (ctx) => {
      const withLabel = [], without = [];
      for (const s of ctx.students) {
        const t = s.field('행발')?.text ?? '';
        if (!t.trim()) continue;
        (/\(\s?[12]\s?학기\s?\)/.test(t) ? withLabel : without).push(s.no);
      }
      if (withLabel.length && without.length)
        return { findings: [], summary: [{ severity: 'info', category: '행발', message: `행발에 (1학기)·(2학기) 표기를 쓴 학생(${withLabel.join(', ')}번)과 안 쓴 학생(${without.length}명)이 섞여 있어요.` }] };
      return { findings: [], summary: [] };
    },
  },
];

export { CHANG_LABEL, noSpace };
