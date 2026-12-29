// Tailwind build for the Stitch 1 to 25 screens ("1 to 25 (첫 화면)", "(게임)", "(결과)", "(상태 모음)", 2026-12-29).
// Utilities are scoped to #page-shelter. js/shelter-ui.js holds the lobby, ranking and result templates.
module.exports={
  content:['./index.html','./js/shelter-ui.js'],
  important:'#page-shelter',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']}
  }}
};
