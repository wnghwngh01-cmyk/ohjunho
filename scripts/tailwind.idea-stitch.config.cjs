// Tailwind build for the Stitch 아이디어 screens ("아이디어 (목록)", "아이디어 (쓰기)", "아이디어 (수정)", "아이디어 (상태 모음)", 2026-12-29).
// Utilities are scoped to #page-lab. js/idea-ui.js holds the card, empty-state and photo templates.
module.exports={
  content:['./index.html','./js/idea-ui.js'],
  important:'#page-lab',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']}
  }}
};
