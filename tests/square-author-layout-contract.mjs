import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('js/app.js','utf8');
const views=fs.readFileSync('js/stitch-views.js','utf8');
const db=fs.readFileSync('js/db.js','utf8');
const styles=fs.readFileSync('assets/styles.css','utf8');
const light=fs.readFileSync('assets/light-theme.css','utf8');
const sw=fs.readFileSync('sw.js','utf8');
const migration=fs.readFileSync('supabase/step28_profile_name_limits.sql','utf8');
const deployMigration=fs.readFileSync('supabase/migrations/20261030160000_step28_profile_name_limits.sql','utf8');

for(const id of ['authName','onboardingName','settingsName'])assert.match(html,new RegExp(`id="${id}"[^>]*maxlength="8"`));
for(const id of ['onboardingLabName','settingsLabName'])assert.match(html,new RegExp(`id="${id}"[^>]*maxlength="12"`));
assert.match(db,/limitedName\(displayName,8,'이름'\)/);
assert.match(db,/limitedName\(labName,12,'공간 이름'\)/);
assert.match(db,/display_name:name,lab_name:name/);
assert.doesNotMatch(db,/lab_name:`\$\{name\}의 하루`/);
// 광장 Stitch card (2026-11-21): name + title badge on one line, lab name below, time under the 4-line body.
assert.match(views,/leading-tight min-w-0"><a href="\$\{esc\(c\.profileUrl\)\}" class="text-xs font-bold text-\[#1A1C1A\] truncate">\$\{esc\(p\.display_name\)\}<\/a>\$\{c\.title\|\|''\}/);
assert.match(app,/title:Shelter\.titleBadge\(p\.active_title\)/);
assert.match(views,/text-\[10\.5px\] text-\[#8E928F\] mt-0\.5 truncate">\$\{esc\(p\.lab_name\)\}/);
assert.match(views,/data-square-text class="[^"]*line-clamp-4[^"]*">\$\{esc\(p\.body\)\}<\/p><button type="button" data-square-more[\s\S]*?\$\{esc\(c\.time\)\}/);
assert.match(app,/time:fmtTime\(p\.published_at\)/);
assert.doesNotMatch(app,/esc\(p\.lab_name\)[\s\S]{0,160}fmtTime\(p\.published_at\)/);
assert.match(styles,/\.pub-author-name-line \.title-badge\{[^}]*flex:0 0 78px[^}]*width:78px/);
assert.match(styles,/\.pub-author-name-line strong\{[^}]*text-overflow:ellipsis[^}]*white-space:nowrap/);
assert.match(styles,/\.publication-time\{[^}]*display:block/);
assert.match(light,/\.pub-author-name-line strong\{[^}]*-webkit-line-clamp:unset/);
assert.match(migration,/char_length\(new\.display_name\)>8/);
assert.match(migration,/char_length\(new\.lab_name\)>12/);
assert.match(migration,/is distinct from old\.display_name/);
for(const token of ['enforce_profile_name_limits','profiles_name_limits','char_length(new.display_name)>8','char_length(new.lab_name)>12','step28_profile_name_probe'])assert.match(deployMigration,new RegExp(token.replace(/[().]/g,'\\$&')));
assert.match(sw,/daily-life-shell-v146/);
assert.match(sw,/assets\/styles\.css\?v=20261107-notifications-v1/);
assert.match(sw,/assets\/light-theme\.css\?v=20261228-search-v1/);
assert.match(sw,/js\/db\.js\?v=20261228-search-v1/);
assert.match(sw,/js\/app\.js\?v=20261228-today-settings-v1/);

console.log('square author layout contract: PASS');
