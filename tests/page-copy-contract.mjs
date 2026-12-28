import fs from 'node:fs';

const app=fs.readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

const subtitles=['오늘을 한눈에','생각을 놓치지 않는 곳','날짜로 보는 하루','돈의 흐름 한눈에','떠오른 생각 보관함','기분과 함께 남기는 하루','읽고 남긴 생각','방향을 정하는 곳','내 기록을 한곳에서','놓치지 말아야 할 소식','불편을 알려주세요','하루를 담다 응원하기','함께 나누는 이야기','내 공간 관리'];
for(const copy of subtitles){
  if(!app.includes(copy))throw new Error(`Missing page subtitle: ${copy}`);
}

// 가계부 uses the Stitch screen without a page title/description (user decision 2026-11-20).
if(html.includes('수입과 지출을 기록하고 남은 예산과 월별 흐름을 확인해보세요.'))throw new Error('가계부 must not show the old page description');
// 일기 too (Stitch screen, 2026-11-28).
if(html.includes('오늘의 기분과 이야기를 날짜별로 기록하고 지난 하루를 찾아보세요.'))throw new Error('일기 must not show the old page description');
// 기록 too (Stitch screen, 2026-12-27).
if(html.includes('스쳐 가는 생각과 기억을 형식 없이 편하게 남겨보세요.'))throw new Error('기록 must not show the old page description');
// 광장 too (Stitch screen, 2026-11-21).
if(html.includes('기록과 일기, 독서록, 자유로운 생각을 선택해 다른 사용자와 나눠보세요.'))throw new Error('광장 must not show the old page description');
// 독서록 too (Stitch screen, 2026-12-27).
if(html.includes('읽고 싶은 책부터 완독한 책까지 감상과 함께 차곡차곡 정리해보세요.'))throw new Error('독서록 must not show the old page description');
// 알림함 too (Stitch screen, 2026-12-28).
if(html.includes('다가오는 일정과 할 일, 광장의 새로운 소식을 모아 확인해보세요.'))throw new Error('알림함 must not show the old page description');
// 목표 too (Stitch screen, 2026-12-28).
if(html.includes('오래 바라볼 목표와 이번 달에 실천할 일을 구체적으로 정해보세요.'))throw new Error('목표 must not show the old page description');
// 검색 too (Stitch screen, 2026-12-28).
if(html.includes('일정과 기록, 일기, 독서록, 아이디어를 한 번에 찾아보세요.'))throw new Error('검색 must not show the old page description');
// 오늘 화면 설정 too (Stitch screen, 2026-12-28).
if(html.includes('홈(오늘) 화면에 표시할 블록의 순서와 노출 여부를 자유롭게 설정합니다.'))throw new Error('오늘 화면 설정 must not show the old page description');
// 설정 too (Stitch screen, 2026-12-28).
if(html.includes('프로필과 공개 범위, 데이터와 계정 설정을 내 방식에 맞게 관리해보세요.'))throw new Error('설정 must not show the old page description');
const descriptions=['문득 떠오른 생각을 사진과 함께 저장하고 다시 발전시켜보세요.'];
for(const copy of descriptions){
  if(!html.includes(copy))throw new Error(`Missing page description: ${copy}`);
}
if(app.includes('선택해서 들어가는 커뮤니티')||html.includes('내 하루 공간이 먼저입니다.')||html.includes('class="square-intro"')||html.includes('서로의 하루와 생각을 가볍게 나누는 곳'))throw new Error('Old placeholder page copy is still present');
if(html.includes('일정과 중요한 날, 습관의 흐름을 달력에서 한눈에 살펴보세요.'))throw new Error('Legacy calendar page description should not remain above the Stitch calendar card');

console.log('page-copy-contract: PASS');
