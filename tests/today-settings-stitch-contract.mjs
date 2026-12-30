import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 오늘 화면 설정 Stitch screens ("오늘 화면 설정 (목록)", "오늘 화면 설정 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),generated=read('assets/today-settings-stitch.generated.css');
const start=html.indexOf('<section id="page-today-settings"'),page=html.slice(start,html.indexOf('</section>',start));
assert.ok(start>0);assert.doesNotMatch(page,/page-head|<h1|eyebrow|설정 저장/);assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP');
for(const file of ['assets/today-settings-stitch.css','assets/today-settings-stitch.generated.css','js/today-settings-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/today-settings-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(read('package.json'),/"build:stitch-css": "[^"]*pnpm run build:today-settings-css/);assert.ok(generated.includes('#page-today-settings .rounded-2xl'));

const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/today-layout.js'),ctx);vm.runInContext(read('js/today-settings-ui.js'),ctx);
const L=ctx.window.HaruTodayLayout,UI=ctx.window.HaruTodaySettingsUI,defaults=L.defaults(),view=(layout,o={})=>UI.view({status:'ready',layout,defaults,...o});
const base=view(defaults);
assert.equal(base.split('role="switch"').length,8);assert.equal(base.split('aria-checked="true"').length,6);assert.match(base,/7개 중 5개 표시/);assert.doesNotMatch(base,/todaySettingsReset/,'no reset while nothing differs');assert.equal(base.split('disabled aria-label').length,3,'only the first up and the last down');
assert.match(view(L.move(defaults,2,1),{moved:'todos'}),/todaySettingsReset[\s\S]*data-layout-row="todos" class="[^"]*bg-\[#E8F1EC\]/);
const none=view(defaults.map(x=>({...x,enabled:false})));assert.match(none,/표시하는 항목 없음/);assert.match(none,/오늘 화면에 인사말과 목표만 표시돼요/);
assert.match(view(defaults,{status:'loading'}),/불러오는 중이에요/);assert.match(view(defaults,{status:'error'}),/data-layout-retry/);assert.doesNotMatch(base+none,/\sstyle="|\son[a-z]+="/);
const today=html.slice(html.indexOf('<section id="page-today"'),start);for(const id of ['events','todos','protein','budget','records'])assert.ok(today.includes(`>${UI.label(id)}`),`${id} uses the Today title`);

// Saving: right away, one request at a time, later changes go together, a failure restores the last saved layout.
const src=app.slice(app.indexOf('  function changeTodayLayout('),app.indexOf('  async function handleTodaySettingsClick('));
const make=()=>{const sent=[],toasts=[],state={page:'today-settings',todayLayout:'A',profile:{display_name:'x',today_layout:'A'},todaySettings:{status:'ready',saving:null,next:null,saved:null,timer:0}};
  const change=new Function('state','DB','withError','renderTodaySettings','applyTodayLayout','toast','$',`${src}return changeTodayLayout`)(state,{updateProfile:p=>new Promise((ok,no)=>sent.push({value:p.today_layout,ok,no}))},f=>f(),()=>{},()=>{},m=>toasts.push(m),()=>({}));return{sent,toasts,state,change}},tick=()=>new Promise(r=>setTimeout(r));
{const t=make();t.change('B');assert.equal(t.state.profile.today_layout,'B');t.change('C');t.change('D');assert.deepEqual(t.sent.map(x=>x.value),['B']);t.sent[0].ok();await tick();assert.deepEqual(t.sent.map(x=>x.value),['B','D']);t.sent[1].no(new Error('x'));await tick();assert.equal(t.state.todayLayout,'B','back to the last saved one');assert.equal(t.state.profile.display_name,'x');assert.equal(t.toasts.length,1);assert.equal(t.state.todaySettings.saving,null);t.change('E');assert.equal(t.sent.length,3,'saves again after a failure')}
{const t=make();t.change('B');t.change('C');t.sent[0].no(new Error('x'));await tick();assert.equal(t.state.todayLayout,'A');assert.equal(t.sent.length,1)}
console.log('today settings stitch contract: PASS');
