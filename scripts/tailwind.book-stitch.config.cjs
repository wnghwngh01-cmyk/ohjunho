// Tailwind build for the Stitch 독서록 screens ("독서록 (목록)", "독서록 (쓰기)", "독서록 (수정)", "독서록 (상태 모음)", 2026-12-27).
// Utilities are scoped to #page-books. js/book-ui.js holds the card, and empty-state templates.
module.exports={
  content:['./index.html','./js/book-ui.js'],
  important:'#page-books',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']},
    colors:{ivory:'#FAF9F6',cardBorder:'#F0EFEA',forest:'#1E3A2F',forestPressed:'#162C23',forestSoft:'#E8F1EC',mintBadge:'#C3ECD6',mintText:'#133E2B',ink:'#1A1C1A',inkSecondary:'#424844',inkMuted:'#8E928F',inputBorder:'#E9E8E5',softBg:'#F4F3F0',coral:'#B45650',coralSoft:'#FDF0EE'},
    boxShadow:{subtle:'0 2px 8px rgba(0, 0, 0, 0.025)'}
  }}
};
