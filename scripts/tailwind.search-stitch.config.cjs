// Tailwind build for the Stitch 검색 screens ("검색 (결과)", "검색 (상태 모음)", 2026-12-28).
// Utilities are scoped to #page-search. js/search-ui.js holds the templates.
module.exports={
  content:['./index.html','./js/search-ui.js'],
  important:'#page-search',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
