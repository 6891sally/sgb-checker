// 상호명·플랫폼·캐릭터 이름 → 일반 명칭 제안 (기재요령 p.18 타)
// names: 찾을 이름들 (영문은 대소문자 구분 없음), generic: 경고에 보여 줄 일반 명칭
// replace: '다듬은 예시'에서 실제로 바꿔 넣을 낱말 (없으면 자동으로 바꾸지 않음)
// 한 글자 이름(줌, 젭)처럼 다른 낱말에 섞이기 쉬운 것은 정규식으로 앞뒤를 제한했습니다.
export const BRANDS = [
  { names: ['패들렛', 'Padlet'], generic: '온라인 협업 게시판', replace: '온라인 협업 게시판' },
  { names: ['캔바', 'Canva', '미리캔버스'], generic: '디자인 도구', replace: '디자인 도구' },
  { names: ['띵커벨', '클래스카드', '퀴즈앤', '카훗', 'Kahoot', 'Quizizz', '퀴지즈'], generic: '퀴즈 도구', replace: '퀴즈 도구' },
  { names: ['구글 클래스룸', '구글클래스룸', 'Google Classroom', '클래스팅', '하이클래스', '하이러닝', '아이스크림'], generic: '학급 관리 플랫폼(또는 교육 플랫폼)', replace: '학급 관리 플랫폼' },
  { names: [/(?<![가-힣])줌(?=으로|을|에서|에|\s|[,.]|$)/, 'Zoom', '구글 미트', '구글미트'], generic: '화상 수업 도구', replace: '화상 수업 도구' },
  { names: ['유튜브', 'YouTube', 'Youtube'], generic: '동영상 자료', replace: '동영상 자료' },
  { names: ['카카오톡', '카톡'], generic: '메신저', replace: '메신저' },
  { names: ['마인크래프트', '로블록스', /(?<![가-힣])젭(?=[을에으\s,.(]|$)/, 'ZEP', '게더타운', '제페토'], generic: '메타버스·게임 기반 활동', replace: '메타버스 플랫폼' },
  { names: ['엔트리', '스크래치', 'Scratch'], generic: '블록 코딩 도구', replace: '블록 코딩 도구' },
  { names: ['챗GPT', '챗지피티', 'ChatGPT', '뤼튼', '클로드', 'Claude', '제미나이', 'Gemini', '코파일럿', 'Copilot'], generic: '생성형 AI 도구', replace: '생성형 인공지능 도구' },
  { names: ['북크리에이터', 'Book Creator'], generic: '전자책 만들기 도구', replace: '전자책 만들기 도구' },
  { names: ['투닝'], generic: '웹툰 만들기 도구', replace: '웹툰 만들기 도구' },
  { names: ['오토드로우', '퀵드로우', '아트봉봉'], generic: 'AI 그림 도구', replace: '그림 그리기 도구' },
  { names: ['멘티미터', 'Mentimeter', '슬라이도', 'Slido'], generic: '실시간 의견 수렴 도구', replace: '실시간 의견 수렴 도구' },
  { names: ['노션', 'Notion'], generic: '온라인 기록 도구', replace: '온라인 기록 도구' },
  { names: ['네이버', '구글', 'Google'], generic: '검색 엔진(또는 온라인 서비스)', replace: '검색 엔진' },
  { names: ['포켓몬', '레고', 'LEGO', '디즈니', '산리오', '마블', '카카오프렌즈', '뽀로로'], generic: '캐릭터·브랜드 이름 없이 활동 내용으로' },
];
