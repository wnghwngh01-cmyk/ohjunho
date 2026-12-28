// Tailwind build for the Stitch 문의 · 버그 제보 · 후원 screens (2026-12-28).
// Utilities are scoped to the three pages and the pledge window. js/help-ui.js holds the templates.
module.exports={
  content:['./index.html','./js/help-ui.js'],
  important:':is(#page-contact,#page-bug,#page-support,#pledgeCertificateModal)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
