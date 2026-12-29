// Tailwind build for the Stitch 검 강화 screens (2026-12-29).
// Utilities are scoped to the page and its sheet. js/forge-ui.js holds the lists and sheets.
module.exports={
  content:['./index.html','./js/forge-ui.js'],
  important:':is(#page-forge,#forgeSheet)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
