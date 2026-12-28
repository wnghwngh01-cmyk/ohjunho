// Tailwind build for the Stitch 오늘 화면 설정 screens (2026-12-28).
// Utilities are scoped to #page-today-settings. js/today-settings-ui.js holds the templates.
module.exports={
  content:['./index.html','./js/today-settings-ui.js'],
  important:'#page-today-settings',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
