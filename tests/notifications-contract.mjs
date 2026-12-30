import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('js/app.js','utf8');
const db=fs.readFileSync('js/db.js','utf8');
const ui=fs.readFileSync('js/notification-ui.js','utf8');
const css=fs.readFileSync('assets/styles.css','utf8');
const manifest=fs.readFileSync('android/app/src/main/AndroidManifest.xml','utf8');
const migration=fs.readFileSync('supabase/migrations/20261107100000_step37_notifications.sql','utf8');
const sw=fs.readFileSync('sw.js','utf8');

assert.match(manifest,/android\.permission\.POST_NOTIFICATIONS/);
assert.match(manifest,/android\.permission\.VIBRATE/);
assert.match(html,/id="topbarNotifications"/);
assert.match(html,/id="notificationBadge"/);
assert.match(html,/id="notificationReminders"/);
for(const id of ['notificationDeviceEnabled','notificationMorningEnabled','notificationMorningTime','notificationEveningEnabled','notificationEveningTime','notificationCommunityEnabled'])assert.match(html,new RegExp(`id="${id}"`));
assert.match(html,/id="notificationPublicationModal"/);
assert.match(html,/notification-ui\.js\?v=20261230-operator-v1/);
assert.match(css,/\.notification-badge\{[^}]*width:7px;[^}]*height:7px;[^}]*#e74c3c/);
assert.match(ui,/@capacitor|LocalNotifications/);
assert.match(ui,/title:'아침 알림'/);
assert.match(ui,/title:'저녁 알림'/);
// Daily reminders are one-shot exact alarms over a rolling window (refreshed on launch/resume), not plugin repeats,
// because the plugin re-arms repeats with a non-wakeup alarm that Doze can delay.
assert.match(ui,/schedule:\{at:slot\.at,allowWhileIdle:true\}/);
assert.doesNotMatch(ui,/repeats:true/);
assert.match(ui,/checkExactNotificationSetting/);
assert.match(ui,/changeExactNotificationSetting/);
assert.match(manifest,/android\.permission\.SCHEDULE_EXACT_ALARM/);
assert.doesNotMatch(manifest,/android\.permission\.USE_EXACT_ALARM/,'USE_EXACT_ALARM is restricted to alarm/calendar apps on Google Play');
assert.match(html,/id="notificationExactRow"/);
assert.match(html,/id="notificationExactRequest"/);
assert.match(app,/appStateChange[\s\S]{0,120}Notify\?\.refresh/);
assert.match(ui,/localNotificationActionPerformed/);
assert.match(app,/DB\.activityNotifications\(\)/);
assert.match(app,/openNotificationPublication/);
assert.match(app,/openDiaryFromNotification/);
assert.match(app,/refreshNotificationBadge/);
assert.match(app,/data-notification-delete/);
assert.match(db,/get_my_activity_notifications/);
assert.match(db,/mark_my_notification/);
assert.match(migration,/c\.created_at >= now\(\) - interval '7 days'/);
assert.match(migration,/c\.user_id <> auth\.uid\(\)/);
assert.match(migration,/admin_private\.case_replies/);
assert.match(migration,/notification_states/);
assert.match(sw,/daily-life-shell-v165/);
assert.match(sw,/notification-ui\.js\?v=20261230-operator-v1/);

// Replies to 버그 제보·제안·신고·보안 제보 exist only as operator messages: skipping them hid the answer from the person who asked.
{const code=(await import('node:fs')).readFileSync('js/app.js','utf8');for(const text of ["communityEnabled&&x.case_kind==='contacts')continue","x.case_kind==='bugs'?'bug':'notifications'","type==='contact'||type==='bug'","hint!=='account_blocked'",'if(!await leaveBlocked(e))failed()'])if(!code.includes(text))throw new Error('missing: '+text);if(code.includes("startsWith('제보 답변"))throw new Error('replies must not be filtered by title')}
console.log('notifications contract PASS');
