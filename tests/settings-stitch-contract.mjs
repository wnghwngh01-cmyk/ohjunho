import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 설정 Stitch screens ("설정 (목록)", "설정 (프로필 수정)", "설정 (꾸미기)", "설정 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),generated=read('assets/settings-stitch.generated.css');
const start=html.indexOf('<section id="page-settings"'),page=html.slice(start,html.indexOf('</main>',start));
const sheet=id=>html.split('\n').find(line=>line.includes(`<div id="${id}"`));
assert.ok(start>0);assert.doesNotMatch(page,/page-head|<h1|eyebrow|settingsMenu/,'no page header and no tabs');
for(const part of [page,sheet('titleBookModal'),sheet('deleteModal')]){assert.doesNotMatch(part,/\sstyle="|\son[a-z]+="/,'CSP');assert.doesNotMatch(part,/\p{Extended_Pictographic}/u,'no emoji')}
for(const id of ['settingsMain','settingsProfile','settingsCosmetics','settingsTimezone','publicProfileToggle','blockedUsers','exportData','restoreDataFile','settingsEmail','logoutBtn','deleteAccountOpen','nativeWidgetSettings'])assert.equal(page.split(`id="${id}"`).length,2,id);
for(const kind of ['protein','budget','events','todo','habits'])assert.ok(page.includes(`data-widget-pin="${kind}"`),kind);
assert.match(page,/href="\.\/privacy\.html"/);assert.doesNotMatch(html,/frameBookModal/);
for(const file of ['assets/settings-stitch.css','assets/settings-stitch.generated.css','js/settings-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/settings-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(read('package.json'),/"build:stitch-css": "[^"]*pnpm run build:settings-css/);assert.ok(generated.includes(':is(#page-settings,#titleBookModal,#deleteModal) .rounded-2xl'));

const ctx={};vm.createContext(ctx);vm.runInContext(read('js/settings-ui.js'),ctx);const UI=ctx.HaruSettingsUI;
// Frames: locked ones are shown with their price and cannot be chosen.
const tiers=['none','simple','spectrum','blossom','crown'],cost={none:0,simple:0,spectrum:1000,blossom:5000,crown:10000},frames=UI.frames({tiers,owned:['none','simple'],tier:'simple',cost,avatar:()=>'<i></i>'});
assert.equal(frames.split('data-frame-choice').length,6);assert.equal(frames.split(' disabled class').length,4);assert.match(frames,/data-frame-choice="simple" aria-pressed="true"/);assert.match(frames,/누적 10,000원/);
const values=['sage','rainbow'];
assert.match(UI.colors({kind:'frame',values,selected:'sage',rainbow:false}),/data-color-choice="rainbow" aria-pressed="false" aria-disabled="true"/);
assert.doesNotMatch(UI.colors({kind:'frame',values,selected:'sage',rainbow:true}),/aria-disabled/);
assert.match(UI.colors({kind:'ornament',values,selected:'',rainbow:true}),/data-ornament-choice="" aria-pressed="true"[^>]*>테두리와 같게/);
assert.match(UI.titles([],null),/받은 칭호가 없어요/);assert.match(UI.titles([{code:'bronze',label:'쉼터 탐험가'}],null),/data-title-choice="" aria-pressed="true"/);
const book=UI.book([{label:'가',condition:'c',owned:false},{label:'나',condition:'c',owned:true}]);assert.ok(book.indexOf('나')<book.indexOf('가'),'earned titles first');
// Blocked users: a failed load is not shown as an empty list, and names are escaped.
assert.match(UI.blocked(null),/data-blocked-retry/);assert.match(UI.blocked([]),/차단한 사용자가 없어요/);assert.match(UI.blocked([{id:'x',display_name:'<b>'}],()=>''),/&lt;b&gt;/);
assert.match(UI.zoneOptions('Asia/Seoul'),/^<option value="Asia\/Seoul" selected>서울/);assert.match(UI.zoneOptions('Asia/Kathmandu'),/^<option value="Asia\/Kathmandu" selected>Asia\/Kathmandu/,'an older typed zone is kept');
for(const zone of [...UI.zoneOptions('Asia/Seoul').matchAll(/value="([^"]+)"/g)])assert.ok(new Intl.DateTimeFormat('en-US',{timeZone:zone[1]}));
for(const ok of ['haru-room','abc','a-1'])assert.ok(UI.slugOk(ok),ok);for(const bad of ['a','ab','한글주소','-ab','a--b','a b c','ABC','a'.repeat(41)])assert.ok(!UI.slugOk(bad),bad);
assert.match(UI.message('error'),/data-settings-retry/);assert.equal(UI.message('ready'),'');

// Leaving a form: unsaved changes are asked about once, and Back lands on the list.
const src=app.slice(app.indexOf('  const settingsDirty='),app.indexOf('  function updateSettingsCounts('));
const make=(answer,dirty)=>{const log=[],state={settings:{view:'profile',before:'a'}},history={state:{haruPage:'settings',haruSettings:'profile'},pushState(s){this.state=s;log.push('push')},replaceState(s){this.state=s;log.push('replace')},back(){this.state={haruPage:'settings'};log.push('back')}};
  const api=new Function('state','history','location','Confirm','LEAVE','settingsDraft','showSettings','SETTINGS_VIEWS',`${src}return{closeSettings,settingsHistory,openSettings}`)(state,history,{href:''},{ask:async()=>{log.push('ask');return answer}},{},()=>dirty&&state.settings.view?'b':'a',name=>{state.settings.view=name;state.settings.before='a'},{'':'m',profile:'p',cosmetics:'c'});return{log,state,history,api}};
{const t=make(true,false);await t.api.closeSettings();assert.deepEqual(t.log,['back']);await t.api.settingsHistory('');assert.equal(t.state.settings.view,'')}
{const t=make(false,true);await t.api.closeSettings();assert.deepEqual(t.log,['ask']);assert.equal(t.state.settings.view,'profile')}
{const t=make(false,true);t.history.state={haruPage:'settings'};await t.api.settingsHistory('');assert.deepEqual(t.log,['push','ask'],'declining Back stays on the form');assert.equal(t.history.state.haruSettings,'profile');assert.equal(t.state.settings.view,'profile')}
{const t=make(true,true);t.history.state={haruPage:'settings'};await t.api.settingsHistory('');assert.deepEqual(t.log,['push','ask','back'],'accepting Back lands on the list');assert.equal(t.history.state.haruSettings,undefined);assert.equal(t.state.settings.view,'')}
{const t=make(true,true);await t.api.closeSettings(true);assert.deepEqual(t.log,['back'],'no question after saving')}
console.log('settings stitch contract: PASS');
