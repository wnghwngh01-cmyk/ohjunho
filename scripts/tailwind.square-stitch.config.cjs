// Tailwind build for the Stitch 광장 screens ("광장 (발견)", "광장 (앱 개선)", "광장 - 상태 모음", 2026-11-20).
// Utilities are scoped to #page-square and its three sheets (share, terms, report, 2026-12-30). js/stitch-views.js holds the card, comment and feature templates.
module.exports={
  content:['./index.html','./js/stitch-views.js','./js/square-dialogs-ui.js','./js/sensitive-consent-ui.js','./js/app.js'],
  important:':is(#page-square,#publishModal,#communityTermsModal,#sensitiveModal,#reportModal)',
  corePlugins:{preflight:false},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
