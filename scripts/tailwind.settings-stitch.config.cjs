// Tailwind build for the Stitch 설정 screens (2026-12-28).
// Utilities are scoped to the page, the title book and the account deletion window. js/settings-ui.js holds the templates; js/app.js switches a few text colours.
module.exports={
  content:['./index.html','./js/settings-ui.js','./js/app.js'],
  important:':is(#page-settings,#titleBookModal,#deleteModal)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
