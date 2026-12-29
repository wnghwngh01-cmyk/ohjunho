// Tailwind build for the Stitch sign-in screens ("로그인", "회원가입", "공간 만들기", "로그인 (상태 모음)", 2026-12-29).
// Shared by index.html (sign-in, first-run setup) and reset-password.html.
module.exports={
  content:['./index.html','./reset-password.html','./js/auth-ui.js'],
  important:':is(#authShell,#onboardingShell,#resetShell)',
  corePlugins:{preflight:false},
  // Touch screens: a tapped button must not keep its hover colour.
  future:{hoverOnlyWhenSupported:true},
  theme:{extend:{
    fontFamily:{sans:['Pretendard','-apple-system','BlinkMacSystemFont','system-ui','Roboto','Noto Sans KR','sans-serif']}
  }}
};
