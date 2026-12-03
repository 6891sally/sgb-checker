// 'Claude에 물어보기용 복사': claude.ai 채팅에 붙여넣을 질문 글 만들기
// - 앱은 아무 데도 보내지 않는다. 클립보드에 복사만 하고, 붙여넣을지는 교사가 정한다.
// - 학생 이름은 ○○로 가린다 (명렬표·엑셀의 이름, 이름 두 글자 + 조사 꼴).
import { escapeRe } from './util/text.js';

const PARTICLES = '(?:이는|이가|이와|이의|이랑|이도|이를|이에게|가|는|와|의|를|에게|랑|도)';

/** 이름 가리기. 반환: { text, masked(가린 개수) } */
export function maskNames(text, names) {
  let out = String(text ?? '');
  let masked = 0;
  const list = [...new Set(names.filter((n) => n && n.length >= 2))].sort((a, b) => b.length - a.length);
  for (const name of list) {
    out = out.replace(new RegExp(escapeRe(name), 'g'), () => { masked++; return '○○'; });
  }
  for (const name of list) {
    const given = name.length >= 3 ? name.slice(1) : null;
    if (!given || given.length < 2) continue;
    out = out.replace(new RegExp(`(?<![가-힣])${escapeRe(given)}(?=${PARTICLES}(?![가-힣]{2}))`, 'g'), () => { masked++; return '○○'; });
  }
  return { text: out, masked };
}

/** 질문 글 만들기 */
export function buildClaudePrompt(app, student, field) {
  const ctx = app.result.ctx;
  const names = [...ctx.roster.values(), ...[...app.state.students.values()].flatMap((s) => [s.name, s.nameFromFile])];
  const findings = app.findingsOf(student.no)
    .filter((f) => f.fieldKey === field.key && !app.isIgnored(f))
    .sort((a, b) => a.start - b.start);
  const icon = { error: '[기재불가]', warn: '[확인 필요]', style: '[표현]', info: '[참고]' };
  // 같은 내용의 경고는 한 줄로 묶고 개수를 붙인다
  const lines = new Map();
  for (const f of findings) {
    const line = `- ${icon[f.severity]} ${f.ruleName}${f.matchedText && f.matchedText.length <= 40 ? ` ‘${f.matchedText}’` : ''}: ${f.message}${f.ref ? ` (근거: ${f.ref})` : ''}`;
    lines.set(line, (lines.get(line) ?? 0) + 1);
  }
  const list = lines.size ? [...lines].map(([l, n]) => (n > 1 ? `${l} ×${n}` : l)).join('\n') : '- (점검 도구가 찾은 문제 없음)';

  const prompt = `초등학교 ${ctx.grade}학년 ${ctx.year}학년도 ${ctx.semester}학기 학교생활기록부의 「${field.label}」 항목이에요.
담임교사가 마감 전에 점검하고 있어요. 아래 글을 학교생활기록부 기재요령에 맞게 다듬을 방향을 알려 주세요.

[지켜 주세요]
- 글에 없는 사실·활동·평가를 새로 지어내지 마세요. 있는 내용만 다듬어 주세요.
- 문장은 명사형(‘~함.’, ‘~음.’, ‘~임.’)으로 끝내 주세요.
- 대회·수상, 공인어학시험, 기관·상호명, 부모 직업, 가정사·진단 같은 기재불가 내용은 고쳐 쓰지 말고 ‘삭제 필요’로 표시해 주세요.
- 학생 이름은 ○○로 가렸어요. 주어(학생 지칭)는 쓰지 말아 주세요.
- 교사가 참고해서 직접 고칠 거예요. 그대로 붙여넣을 완성본보다, 어디를 왜 고치면 좋을지가 더 중요해요.

[점검 도구가 찾은 문제]
${list}

[원문]
${field.text}

[답변 형식]
1. 문제점 요약 (짧게)
2. 다듬은 예시 (참고용)
3. 바꾼 곳과 이유 (목록)`;

  return maskNames(prompt, names);
}
