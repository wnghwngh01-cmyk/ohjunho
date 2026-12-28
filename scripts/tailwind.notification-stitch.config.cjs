// Tailwind build for the Stitch 알림함 screens ("알림함 (목록)", "알림함 (댓글이 달린 글)", "알림함 (상태 모음)", 2026-12-28).
// Utilities are scoped to the page and its post window. js/notification-list-ui.js holds the templates.
module.exports={
  content:['./index.html','./js/notification-list-ui.js'],
  important:':is(#page-notifications,#notificationPublicationModal)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
