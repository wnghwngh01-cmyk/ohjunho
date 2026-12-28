// Tailwind build for the Stitch 목표 screens ("목표 (보기)", "목표 (수정)", "목표 (상태 모음)", 2026-12-28).
// Utilities are scoped to #page-goals. js/goal-ui.js holds the card templates.
module.exports={
  content:['./index.html','./js/goal-ui.js'],
  important:'#page-goals',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
