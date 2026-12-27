// Tailwind build for the Stitch 기록 screens ("기록 (목록)", "기록 (쓰기)", "기록 (수정)", "기록 (상태 모음)", 2026-12-27).
// Utilities are scoped to #page-records. js/record-ui.js holds the card, empty-state and photo templates.
module.exports={
  content:['./index.html','./js/record-ui.js'],
  important:'#page-records',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
