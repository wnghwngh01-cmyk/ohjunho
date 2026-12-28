import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 알림함 Stitch screens ("알림함 (목록)", "알림함 (댓글이 달린 글)", "알림함 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),pkg=read('package.json'),config=read('scripts/tailwind.notification-stitch.config.cjs'),generated=read('assets/notification-stitch.generated.css');
const start=html.indexOf('<section id="page-notifications"'),page=html.slice(start,html.indexOf('</section>',start)),modalAt=html.indexOf('<div id="notificationPublicationModal"'),modal=html.slice(modalAt,html.indexOf('\n',modalAt));
assert.ok(start>0&&modalAt>0);
assert.doesNotMatch(page,/page-head|<h1|eyebrow/,'no page title');assert.doesNotMatch(modal,/SQUARE COMMENT|class="modal /);
assert.doesNotMatch(page+modal,/\sstyle="|\son[a-z]+="/,'CSP: no inline style or handlers');
for(const id of ['notificationSummary','notificationReadAll','notificationList'])assert.equal(page.split(`id="${id}"`).length,2,id);
assert.match(page,/id="notificationReadAll" class="hidden /,'모두 읽음 shows only when something is unread');
for(const file of ['assets/notification-stitch.css','assets/notification-stitch.generated.css','js/notification-list-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/notification-list-ui.js')&&html.indexOf('js/notification-list-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:notification-css/);assert.match(config,/#page-notifications,#notificationPublicationModal/);
assert.ok(generated.includes(':is(#page-notifications,#notificationPublicationModal) .line-clamp-2'),'utilities are scoped');

// Opening the page must not read anything; today's marks are kept per dated key.
assert.ok(app.includes("page==='notifications')await loadNotifications();"));assert.doesNotMatch(app,/markRead:true|notifications-read:\$/);
const load=app.slice(app.indexOf('async function loadNotifications('),app.indexOf('function syncNotificationSummary('));assert.doesNotMatch(load,/readOperatorMessages|readAllActivityNotifications|rememberRead/);
for(const token of ['key:`event:${day}:${event.id}`','key:`todos:${day}`','read:seen.has(item.key)','await DB.readOperatorMessages([item.operatorId])','await DB.markNotification(item.key,false)',"$('#notificationReadAll').classList.toggle('hidden',!unread)"])assert.ok(app.includes(token),token);

// Templates.
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/notification-list-ui.js'),ctx);const N=ctx.window.HaruNotificationListUI;
const now=new Date(2026,11,28,14,0),ago=m=>new Date(now-m*60000).toISOString();
assert.deepEqual([0,10,59,60,300].map(m=>N.timeLabel(ago(m),now)),['방금 전','10분 전','59분 전','1시간 전','5시간 전']);
assert.equal(N.timeLabel(new Date(2026,11,27,9),now),'어제');assert.equal(N.timeLabel(new Date(2026,11,24,23),now),'12월 24일');assert.equal(N.timeLabel(new Date(2025,11,24),now),'2025년 12월 24일');
assert.equal(N.timeLabel(new Date(2026,11,27,23,50),new Date(2026,11,28,0,5)),'15분 전');assert.equal(N.timeLabel(''),'');assert.equal(N.timeLabel('nope'),'');
assert.equal(N.clockLabel(new Date(2026,11,27,21,10)),'12월 27일 21:10');
const items=[{key:'event:2026-12-28:e1',group:'today',icon:'event',title:'오늘 일정',body:'<b>치과</b>',read:false},{key:'operator:o1',icon:'notice',title:'안내',body:'긴 글',createdAt:ago(10),read:true},{key:'comment:c1',icon:'comment',title:'댓글',body:'내용',createdAt:ago(10),read:false}];
const out=N.list(items,now);
assert.ok(out.indexOf('오늘 챙길 일')<out.indexOf('새로운 소식'));assert.match(out,/&lt;b&gt;치과/);assert.equal(out.split('data-notification-dot').length-1,2);assert.equal(out.split('data-notification-delete').length-1,3);
assert.equal(out.split('data-toggle-copy').length-1,1,'only operator notices expand');assert.doesNotMatch(out,/\sstyle="|\son[a-z]+="/);
assert.equal(N.summary(items),'새 알림 2개');assert.equal(N.summary([]),'새 알림 없음');
assert.doesNotMatch(N.list(items.slice(0,1),now),/새로운 소식/);assert.doesNotMatch(N.list(items.slice(1),now),/오늘 챙길 일/);assert.match(N.list([]),/새로운 알림이 없습니다\./);
assert.match(N.comment({display_name:'<i>',parent_display_name:'서준',body:'a\n<b>',created_at:ago(5)},{reply:true},now),/pl-10[\s\S]*&lt;i&gt;[\s\S]*5분 전[\s\S]*@서준[\s\S]*a\n&lt;b&gt;/);
assert.match(N.post({title:'글',body:'본문'},{source:'독서록'}),/댓글이 없습니다\./);assert.match(N.post({title:'글',body:''},{count:3,comments:'X'}),/댓글 3개/);

console.log('notification stitch contract: PASS');
