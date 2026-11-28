const CACHE='daily-life-shell-v137';
// Keep this list aligned with index.html cache-busting URLs; fetch handling below remains network-first.
const SHELL=[
  './js/recurring-ui.js?v=20261120-finance-v1','./assets/recurring.css?v=20261120-finance-v1','./js/writing-templates.js?v=20261014-h1','./assets/writing-templates.css?v=20261014-h1',
  './js/budget-ui.js?v=20261120-finance-v1','./assets/budget.css?v=20261120-finance-v1','./assets/shelter.css?v=20261030-shelter-v2','./assets/forge.css?v=20261104-forge-v3','./assets/cosmetics-support.css?v=20261106-customization-v1',
  './assets/more-stitch.generated.css?v=20261120-more-v9','./assets/more-stitch.css?v=20261120-more-v7','./assets/bottom-nav.css?v=20261120-no-header-v1',
  './assets/profile-frames/ribbon-v3.png','./assets/profile-frames/blossom-v5.png','./assets/profile-frames/crown-v3.png','./assets/light-theme.css?v=20261128-diary-v1','./assets/today-stitch.css?v=20261120-stitch-v1','./assets/today-stitch.generated.css?v=20261120-stitch-v3','./assets/calendar-stitch.css?v=20261120-stitch-v1','./assets/calendar-stitch.generated.css?v=20261120-stitch-v3','./assets/finance-stitch.css?v=20261120-finance-v1','./assets/finance-stitch.generated.css?v=20261120-finance-v1','./assets/square-stitch.css?v=20261121-square-v1','./assets/square-stitch.generated.css?v=20261121-square-v1','./assets/workout-stitch.css?v=20261121-workout-v1','./assets/workout-stitch.generated.css?v=20261121-workout-v1','./assets/diary-stitch.css?v=20261128-diary-v1','./assets/diary-stitch.generated.css?v=20261128-diary-v1','./assets/material-symbols-outlined.ttf','./assets/contact.svg?v=20261017-operator-v2','./assets/avatar-frame.css?v=20261024-avatar-frame-v13',
  './','./index.html','./public.html','./privacy.html','./terms.html','./delete-account.html','./reset-password.html','./assets/styles.css?v=20261107-notifications-v1','./assets/favicon.svg',
  './js/config.js?v=20260918-community-inserts-v1','./js/drafts.js?v=20260918-community-inserts-v1','./js/avatar-frame.js?v=20261106-customization-v1','./js/today-layout.js?v=20261106-customization-v1','./js/cosmetics-support-ui.js?v=20261106-customization-v1','./js/db.js?v=20261120-batch6-v1','./js/widget-bridge.js?v=20261030-widgets-v1','./js/notification-ui.js?v=20261119-native-v1','./js/storage.js?v=20261004-profile-photos-v1','./js/telemetry.js?v=20260920-error-logs-v1','./js/calendar-utils.js?v=20261120-stitch-v1','./js/stitch-views.js?v=20261121-square-v2','./js/diary-utils.js?v=20261002-diary-search-v1','./js/finance-utils.js?v=20261017-integration-v1','./js/shelter-ui.js?v=20261104-forge-v2','./js/forge-ui.js?v=20261104-forge-v5','./js/app-version.js?v=20261119-version-v1','./js/more-profile.js?v=20261108-more-v3','./js/app.js?v=20261128-guest-v1','./js/workout-ui.js?v=20261121-workout-v1','./js/diary-ui.js?v=20261128-diary-v1','./js/project-files-ui.js?v=20260918-community-inserts-v1','./js/public.js?v=20261127-profile-pubs-v1','./js/delete-account.js','./js/reset-password.js?v=20260919-password-recovery-v1','./manifest.webmanifest'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.filter(Boolean))).then(()=>self.skipWaiting()).catch(()=>{})));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.endsWith('/admin.html')||url.pathname.endsWith('/js/admin.js')||url.pathname.endsWith('/js/admin-data.js')||url.pathname.endsWith('/assets/admin.css'))return;
  event.respondWith(fetch(req).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{});return res}).catch(()=>caches.match(req).then(r=>r||caches.match('./index.html'))));
});
