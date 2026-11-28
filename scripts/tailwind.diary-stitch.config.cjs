// Tailwind build for the Stitch 일기 screens ("일기 (목록)", "일기 (쓰기)", "일기 (수정)", "일기 (상태 모음)", 2026-11-28).
// Utilities are scoped to #page-diary. js/diary-ui.js holds the card, empty-state and photo templates.
module.exports={
  content:['./index.html','./js/diary-ui.js'],
  important:'#page-diary',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
