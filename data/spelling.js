// 자주 틀리는 맞춤법·띄어쓰기
// wrong: 찾을 표현(문자열 또는 정규식), right: 바른 표현, note: 덧붙일 설명(선택)
// ※ 정밀 맞춤법 검사는 나이스 입력칸 우클릭 → 맞춤법검사 기능을 함께 쓰세요.
export const SPELLING = [
  { wrong: '되요', right: '돼요' },
  { wrong: '됬', right: '됐' },
  { wrong: '몇일', right: '며칠' },
  { wrong: '어떻해', right: '어떡해' },
  { wrong: '웬지', right: '왠지', note: '‘왜인지’의 준말은 왠지' },
  { wrong: '왠만', right: '웬만' },
  { wrong: '금새', right: '금세' },
  { wrong: '오랫만', right: '오랜만' },
  { wrong: '일일히', right: '일일이' },
  { wrong: '깨끗히', right: '깨끗이' },
  { wrong: '틈틈히', right: '틈틈이' },
  { wrong: '희안', right: '희한' },
  { wrong: '설겆이', right: '설거지' },
  { wrong: '역활', right: '역할' },
  { wrong: '뒷처리', right: '뒤처리' },
  { wrong: '않되', right: '안 되' },
  { wrong: '안되', right: '안 되', note: '‘안 되다’는 띄어 씁니다(‘안되다’는 ‘안쓰럽다’ 뜻일 때만)' },
  { wrong: '할려고', right: '하려고' },
  { wrong: '갯수', right: '개수' },
  { wrong: '왠일', right: '웬일' },
  // ── 띄어쓰기 ──
  { wrong: /뿐만아니라/, right: '뿐만 아니라' },
  { wrong: /(?<=[가-힣])수(?:있|없)/, right: '수 있/수 없', note: '의존 명사 ‘수’는 띄어 씁니다', fix: (m) => m.replace(/^수/, '수 ') },
  { wrong: /하는데\s?있어/, right: '하는 데 있어', note: '‘-는 데’(장소·일)는 띄어 씁니다' },
  { wrong: /(?<=[가-힣](?:는|은|을|할|한|된|될|볼|본))것(?=[이은을도과만]|임|\s|[.,]|$)/, right: '~는 것', note: '의존 명사 ‘것’은 띄어 씁니다', fix: () => ' 것' },
];
// fix: '다듬은 예시'에서 바꿔 넣을 값을 만드는 함수 (없으면 right를 그대로 넣음, right에 ‘/’·‘~’가 있으면 자동으로 바꾸지 않음)

/** 받침 ㄹ 다음에 붙여 쓴 의존 명사(할수, 할때) — 함수로 검사합니다. 끄려면 false */
export const CHECK_DEPENDENT_NOUN_AFTER_RIEUL = true;
