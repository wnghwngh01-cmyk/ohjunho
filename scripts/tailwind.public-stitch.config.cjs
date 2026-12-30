// Tailwind build for the two pages opened by link ("공개 프로필", "계정 삭제" and their state sheets, confirmed 2026-12-30).
module.exports={
  content:['./public.html','./delete-account.html','./js/public.js','./js/delete-account.js'],
  important:':is(#publicShell,#deleteShell)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']}
  }}
};
