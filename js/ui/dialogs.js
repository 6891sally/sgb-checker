// 설정·명렬표 대화상자, 붙여넣기 대화상자
import { esc } from '../util/text.js';
import { DEFAULT_SETTINGS } from '../settings.js';
import { parsePaste } from '../parse-paste.js';
import { SUBJECTS_ALL } from '../parse-xlsx.js';

const BASE_SUBJECTS = SUBJECTS_ALL.filter((s) => s !== '학교자율시간');

export function openSettingsDialog(app) {
  const dlg = document.getElementById('dlg-settings');
  const s = app.settings;
  const remember = !!s.rememberRoster;
  dlg.innerHTML = `<form method="dialog">
    <h2>설정 · 명렬표</h2>
    <p class="muted" style="margin-top:-6px;font-size:13px">기본값은 예시예요. <b>학교 기준에 맞게 고쳐 쓰세요.</b> 설정은 이 컴퓨터(브라우저)에만 저장돼요. 학생 글은 저장하지 않아요.</p>
    <div class="set-grid">
      <label>학년도</label><input type="number" name="year" value="${esc(s.year)}" min="2020" max="2100">
      <label>학년</label><select name="grade">${[1, 2, 3, 4, 5, 6].map((g) => `<option ${+s.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select>
      <label>현재 기록 학기</label><select name="semester"><option value="1" ${+s.semester === 1 ? 'selected' : ''}>1학기</option><option value="2" ${+s.semester === 2 ? 'selected' : ''}>2학기</option></select>
      <label>1학기 기간</label><input type="text" name="sem1" value="${esc(s.sem1)}" placeholder="2026.03.01.~2026.08.18.">
      <label>2학기 기간</label><input type="text" name="sem2" value="${esc(s.sem2)}">
      <label>학년말</label><input type="text" name="yearEnd" value="${esc(s.yearEnd)}">
      <label>졸업일 (6학년용)</label><input type="text" name="graduation" value="${esc(s.graduation)}" placeholder="비워 두면 학년말 기준">
      <label>교과 목록</label><div class="subj-checks">${BASE_SUBJECTS.map((sj) => `<label><input type="checkbox" name="subj" value="${sj}" ${s.subjects.includes(sj) ? 'checked' : ''}> ${sj}</label>`).join('')}
        <label><input type="checkbox" name="schoolTime" ${s.schoolTime ? 'checked' : ''}> 학교자율시간</label></div>
      <label>바이트 한도</label><div class="limit-grid">${Object.keys(DEFAULT_SETTINGS.byteLimits)
        .map((k) => `<label>${k === '교과' ? '교과(과목별)' : k} <input type="number" name="limit-${k}" value="${esc(s.byteLimits[k])}" min="0" placeholder="없음"></label>`).join('')}</div>
      <span class="note">비워 두면 한도 경고 없이 바이트 수만 보여 줘요. (한글 3byte, 영문·숫자·공백 1byte, 줄바꿈 2byte)</span>
      <label>장기결석 기준일</label><input type="number" name="longAbsenceDays" value="${esc(s.longAbsenceDays)}" min="1">
      <label>학교 규칙</label><label><input type="checkbox" name="noVolunteerNote" ${s.noVolunteerNote ? 'checked' : ''}> 교내 봉사활동 특기사항 미기입 (‘봉사’가 있으면 참고 표시)</label>
      <label>긴 문장 기준</label><input type="number" name="longSentence" value="${esc(s.longSentence)}" min="20">
      <label>짧은 문장 기준</label><input type="number" name="shortSentence" value="${esc(s.shortSentence)}" min="1">
    </div>
    <h2 style="margin-top:16px">명렬표</h2>
    <p class="muted" style="font-size:13px;margin:0 0 6px">한 줄에 <code>번호 이름</code> (예: <code>1 홍길동</code>). 엑셀에서 두 열을 복사해 붙여넣어도 돼요. 비워 두면 엑셀 파일 안의 이름을 써요. 다른 학생 이름 검사에 쓰여요.</p>
    <textarea name="roster" rows="8" placeholder="1 홍길동&#10;2 김철수">${esc(app.rosterText)}</textarea>
    <div style="display:flex;gap:10px;align-items:center;margin-top:4px">
      <label><input type="checkbox" name="rememberRoster" ${remember ? 'checked' : ''}> 이 컴퓨터에 명렬표 기억하기</label>
      <button type="button" class="small" data-fill-roster>엑셀 파일의 이름으로 채우기</button>
    </div>
    </form>
    <div class="dlg-foot"><button type="button" data-reset>기본값으로</button><span style="flex:1"></span><button type="button" data-cancel>취소</button><button type="button" class="primary" data-save>저장</button></div>`;
  const form = dlg.querySelector('form');
  dlg.querySelector('[data-fill-roster]').onclick = () => {
    const lines = [...app.state.students.values()].sort((a, b) => a.no - b.no).map((st) => `${st.no} ${st.nameFromFile || st.name || ''}`.trim());
    form.roster.value = lines.join('\n');
  };
  dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
  dlg.querySelector('[data-reset]').onclick = () => {
    if (!confirm('설정을 기본값으로 되돌릴까요? (명렬표는 그대로예요)')) return;
    dlg.close();
    app.saveSettings({ ...structuredClone(DEFAULT_SETTINGS), rememberRoster: app.settings.rememberRoster });
    openSettingsDialog(app);
  };
  dlg.querySelector('[data-save]').onclick = () => {
    const fd = new FormData(form);
    const num = (k, d) => (fd.get(k) === '' || isNaN(+fd.get(k)) ? d : +fd.get(k));
    const next = {
      ...app.settings,
      year: num('year', 2026), grade: num('grade', 5), semester: num('semester', 2),
      sem1: fd.get('sem1').trim(), sem2: fd.get('sem2').trim(), yearEnd: fd.get('yearEnd').trim(), graduation: fd.get('graduation').trim(),
      subjects: fd.getAll('subj'), schoolTime: fd.has('schoolTime'),
      byteLimits: Object.fromEntries(Object.keys(DEFAULT_SETTINGS.byteLimits).map((k) => [k, fd.get(`limit-${k}`) || ''])),
      longAbsenceDays: num('longAbsenceDays', 10), noVolunteerNote: fd.has('noVolunteerNote'),
      longSentence: num('longSentence', 100), shortSentence: num('shortSentence', 12),
      rememberRoster: fd.has('rememberRoster'),
    };
    app.setRoster(fd.get('roster'), next.rememberRoster);
    dlg.close();
    app.saveSettings(next);
    app.toast('설정을 저장하고 다시 점검했어요.');
  };
  dlg.showModal();
}

export function openPasteDialog(app) {
  const dlg = document.getElementById('dlg-paste');
  const subjects = SUBJECTS_ALL;
  dlg.innerHTML = `<div class="dlg-body">
    <h2>붙여넣기로 넣기</h2>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
      <label>영역 <select name="area">
        <option value="창체|자율">창체 — 자율·자치활동</option><option value="창체|동아리">창체 — 동아리활동</option><option value="창체|진로">창체 — 진로활동</option>
        <option value="교과|">교과 (과목 선택)</option><option value="행발|">행동특성 및 종합의견</option><option value="출결|">출결 특기사항</option></select></label>
      <label data-subj hidden>과목 <select name="subject">${subjects.map((s) => `<option>${s}</option>`).join('')}</select></label>
      <label>문단 형식일 때 시작 번호 <input type="number" name="start" value="1" min="1" style="width:70px"></label>
    </div>
    <p class="muted" style="font-size:13px;margin:0 0 6px">① 엑셀에서 <code>번호 · 이름 · 내용</code> 열을 복사해 붙여넣거나 ② 학생 글을 빈 줄로 구분해 붙여넣으세요(문단 순서대로 번호를 매겨요). 출결 특기사항은 붙여넣기로만 넣을 수 있어요.</p>
    <textarea name="text" rows="14" placeholder="1&#9;홍길동&#9;학급 규칙을 정하는 회의에서…&#10;2&#9;김철수&#9;…"></textarea>
    <div class="paste-preview muted" style="font-size:13px;margin-top:6px"></div>
  </div>
  <div class="dlg-foot"><button type="button" data-cancel>취소</button><button type="button" class="primary" data-ok disabled>넣기</button></div>`;
  const q = (n) => dlg.querySelector(`[name="${n}"]`);
  const preview = () => {
    const [area] = q('area').value.split('|');
    dlg.querySelector('[data-subj]').hidden = area !== '교과';
    const res = parsePaste(q('text').value, +q('start').value || 1);
    dlg.querySelector('.paste-preview').textContent = res.rows.length ? `형식: ${res.format} · ${res.rows.length}명 인식 (번호 ${res.rows.map((r) => r.no).join(', ')})` : '';
    dlg.querySelector('[data-ok]').disabled = !res.rows.length;
    return res;
  };
  dlg.oninput = preview;
  dlg.onchange = preview;
  dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
  dlg.querySelector('[data-ok]').onclick = () => {
    const res = preview();
    let [area, sub] = q('area').value.split('|');
    if (area === '교과') sub = q('subject').value;
    dlg.close();
    app.addPasted(area, sub || null, res.rows);
    app.toast(`${res.rows.length}명의 ${area}${sub ? ' ' + sub : ''} 글을 넣었어요.`);
  };
  dlg.showModal();
}
