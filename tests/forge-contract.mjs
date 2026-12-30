import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
const data=fs.readFileSync(new URL('../js/db.js',import.meta.url),'utf8');
const ui=fs.readFileSync(new URL('../js/forge-ui.js',import.meta.url),'utf8');
const shelter=fs.readFileSync(new URL('../js/shelter-ui.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../assets/forge.css',import.meta.url),'utf8');
const sql=fs.readFileSync(new URL('../supabase/migrations/20261104220000_step31_forge_play_feedback.sql',import.meta.url),'utf8');
const balanceSql=fs.readFileSync(new URL('../supabase/migrations/20261104230000_step33_forge_balance_recalibration.sql',import.meta.url),'utf8');
const shopSql=fs.readFileSync(new URL('../supabase/migrations/20261104233000_step34_forge_shop_price_reduction.sql',import.meta.url),'utf8');
const stateFixSql=fs.readFileSync(new URL('../supabase/migrations/20261104234500_step35_forge_empty_anvil_state_fix.sql',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');

const stages=fs.readFileSync(new URL('../js/forge-stages.js',import.meta.url),'utf8'),shell=fs.readFileSync(new URL('../assets/forge-stitch.css',import.meta.url),'utf8'),generated=fs.readFileSync(new URL('../assets/forge-stitch.generated.css',import.meta.url),'utf8');
const pageStart=html.indexOf('<section id="page-forge"'),page=html.slice(pageStart,html.indexOf('</section>',pageStart)),sheet=html.split('\n').find(line=>line.includes('<div id="forgeSheet"'));
for(const id of ['forgeSoundToggle','forgeGuideOpen','forgeDailySupply','forgeStaminaCount','forgeStaminaCopy','forgePoints','forgeStage','forgeSwordImage','forgeRing','forgeLevel','forgeChapter','forgeProgressBar','forgeSwordName','forgeSwordCopy','forgeCallback','forgeResultMessage','forgeSuccessRate','forgeStayRate','forgeDestroyRate','forgeUseShield','forgeUseWhetstone','forgeEnhance','forgeSkipBellows','forgeHallOpen','forgeSell','forgeShowcase','forgeSub','forgeStatus']){assert.equal(html.split(`id="${id}"`).length,2,id);assert.ok(page.includes(`id="${id}"`),id)}
for(const view of ['ranking','shop','graveyard','records','stats'])assert.ok(page.includes(`data-forge-view="${view}"`),view);
for(const part of [page,sheet]){assert.doesNotMatch(part,/page-head|<h1|eyebrow/,'no page header');assert.doesNotMatch(part,/\sstyle="|\son[a-z]+="/,'CSP');assert.doesNotMatch(part,/\p{Extended_Pictographic}/u,'no emoji')}
assert.match(html,/data-go="forge"[\s\S]*?검 강화하기/);assert.match(html,/data-square-category="forge"/);
assert.match(sheet,/class="modal-backdrop"/,'the back button closes the sheet');
assert.doesNotMatch(page+ui,/담금질|목검/);assert.doesNotMatch(ui,/[^.]\bconfirm\(/,'sheets instead of browser dialogs');assert.match(ui,/maxlength="12"/);
assert.match(app,/forge:\['검 강화하기'/);assert.match(app,/page==='forge'\)await Forge\.open\(forgeHost,/);assert.match(app,/page==='forge'\)Forge\.showView\(event\.state\?\.haruForge/);assert.match(app,/state\.squareCategory==='forge'/);assert.match(app,/Forge\.publicationCard/);assert.match(app,/헌화하기/);
for(const rpc of ['get_forge_state','draw_forge_sword','attempt_forge','update_forge_preferences','claim_forge_tutorial','claim_forge_daily_supply','buy_forge_item','sell_forge_sword','register_forge_hall','publish_forge_showcase','publish_forge_obituary'])assert.match(data,new RegExp(`rpc\\('${rpc}'`),rpc);
assert.match(data,/p_bellows_grade/);for(const behavior of ['bellowsGrade','navigator.vibrate','AudioContext'])assert.ok(ui.includes(behavior),behavior);
for(const className of ['forge-certificate','forge-petals','title-forge-mythic'])assert.match(css,new RegExp(`\\.${className}`),className);
for(const title of ['forge_apprentice','forge_bronze','forge_silver','forge_gold','forge_diamond','forge_master','forge_mythic','forge_destroyer'])assert.match(shelter,new RegExp(title),title);
// The final 31 swords: texts are used letter for letter, every picture ships with the app, colours match the handoff.
const handoff=JSON.parse(fs.readFileSync(new URL('../docs/forge/stages.json',import.meta.url),'utf8')),box={};vm.createContext(box);vm.runInContext(stages,box);const S=box.HaruForgeStages;
assert.equal(S.STAGES.length,31);assert.deepEqual([...S.CHAPTERS],handoff.chapters.map(c=>c.name));
for(const {level,name,description,imageAlt,chapter,effect} of handoff.stages){const s=S.at(level);assert.deepEqual([s.name,s.copy,s.alt,s.chapter,!!s.ring,s.callback??null,s.callbackCopy??null],[name,description,imageAlt,chapter,!!effect.shockwave,effect.callbackLevel??null,effect.callbackText??null],String(level));assert.equal(s.glow,effect.glowColor?effect.glowOpacity:0,'glow '+level);assert.equal(s.glow>0,level>=5);const file=S.image(level).slice(2);assert.equal(file,`assets/forge/${String(level).padStart(2,'0')}.webp`);assert.ok(fs.statSync(new URL('../'+file,import.meta.url)).size>5000,file)}
for(const c of handoff.chapters)assert.ok(shell.includes(`[data-forge-chapter="${c.number}"]{--forge-bg:${c.background};--forge-glow:${c.glowColor}}`),c.name);
assert.equal(S.at(-1).name,S.at(0).name);assert.equal(S.at(99).name,S.at(30).name);
assert.match(shell,/prefers-reduced-motion:reduce\)\{#forgeSwordImage\.is-born/);assert.doesNotMatch(shell.match(/@media\(prefers-reduced-motion[^\n]*/)[0],/needle/,'the game needle keeps moving');
for(const file of ['assets/forge.css','assets/forge-stitch.css','assets/forge-stitch.generated.css','js/forge-stages.js','js/forge-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('src="./js/forge-stages.js')<html.indexOf('src="./js/forge-ui.js')&&html.indexOf('src="./js/forge-ui.js')<html.indexOf('src="./js/app.js'),'load order');
assert.match(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'),/"build:stitch-css": "[^"]*pnpm run build:forge-css/);assert.ok(generated.includes(':is(#page-forge,#forgeSheet) .rounded-2xl'));
assert.match(sql,/add column if not exists has_sword boolean not null default true/);assert.match(sql,/successes numeric\[\]:=array\[100,95,90,82/);assert.match(sql,/destroys numeric\[\]:=array\[0,0,0,3/);assert.match(sql,/check\(sword_level between 20 and 30\)/);assert.match(sql,/create or replace function public\.draw_forge_sword/);assert.match(sql,/result_kind:='protected_destroy'/);assert.doesNotMatch(sql,/next_level:=sword\.sword_level-1/);const attemptBody=sql.match(/create or replace function public\.attempt_forge[\s\S]*?create or replace function public\.buy_forge_item/)[0];assert.doesNotMatch(attemptBody,/stamina=stamina-1|sword\.stamina<1/);assert.match(sql,/stamina_updated_at=case when add_stamina>0 and least\(5,stamina\+add_stamina\)=5 then now\(\)else stamina_updated_at end/);assert.match(sql,/earned:=v\.appraisal;/);assert.match(sql,/limit 20/);assert.match(sql,/when'shard_shield'then fragment_cost:=30/);
assert.match(balanceSql,/successes numeric\[\]:=array\[100,95,90,85/);assert.match(balanceSql,/stays numeric\[\]:=array\[0,5,10,14/);assert.match(balanceSql,/destroys numeric\[\]:=array\[0,0,0,1/);assert.match(balanceSql,/when'stamina_1'then cost:=250/);
for(const contract of ["when'stamina_1'then cost:=120","when'whetstone_1'then cost:=100","when'shield_1'then cost:=200","when'shield_5'then cost:=900","when'shield_10'then cost:=1700","when'sword_10'then cost:=300","when'sword_15'then cost:=1000","when'sword_20'then cost:=3000","when'shard_shield'then fragment_cost:=25"])assert.match(shopSql,new RegExp(contract));
assert.match(stateFixSql,/rates_json jsonb:=null/);assert.match(stateFixSql,/'rates',rates_json/);assert.doesNotMatch(stateFixSql,/rates record/);
assert.match(sw,/daily-life-shell-v156/);

console.log('forge contract: PASS (31 swords, empty anvil, draw-only stamina, 20+ graveyard, atomic RPCs)');
