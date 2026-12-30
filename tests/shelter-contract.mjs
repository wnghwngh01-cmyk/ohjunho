import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),publicHtml=read('public.html'),ui=read('js/shelter-ui.js'),css=read('assets/shelter.css'),shell=read('assets/shelter-stitch.css'),pkg=read('package.json'),db=read('js/db.js'),app=read('js/app.js'),sql26=read('supabase/step26_shelter_1to25.sql'),sql27=read('supabase/step27_shelter_weekly_settlement.sql'),sw=read('sw.js');
const start=html.indexOf('<section id="page-shelter"'),page=html.slice(start,html.indexOf('</section>',start));
for(const id of ['shelterLobby','shelterMine','shelterRanking','shelterTitles','shelterGame','shelterNext','shelterTimer','shelterGrid','shelterCountdown','shelterResult'])assert.equal(page.split(`id="${id}"`).length,2,id);
for(const id of ['settingsCosmetics','titleOptions','cosmeticsSave','sideTitleBadge'])assert.match(html,new RegExp(`id="${id}"`),id);
assert.doesNotMatch(page,/page-head|<h1|\sstyle="|\son[a-z]+="|class="btn/,'no page title, CSP, no old layout');
assert.match(html,/하루 쉼터[\s\S]*?data-go="shelter"[\s\S]*?1 to 25/);
assert.match(css,/\.title-badge/);assert.doesNotMatch(css,/\.shelter-/,'game styles live in shelter-stitch.css');assert.match(shell,/\.shelter-tile\.wrong/);assert.match(shell,/prefers-reduced-motion/);
assert.match(ui,/\['3','2','1','START!'\]/);assert.match(ui,/number!==expected\)\{wrong\(tile\);return\}/);assert.doesNotMatch(ui,/penalty|패널티|elapsed\s*\+=/i);
assert.match(db,/record_shelter_1to25/);assert.match(db,/get_shelter_leaderboard/);assert.match(db,/active_title/);assert.match(app,/Shelter\.open\(state\.profile\)/);
assert.match(app,/shelter:\['1 to 25','하루 쉼터 · 타임어택 미니게임'\]/);assert.doesNotMatch(app,/decorateFeedTitles/);
assert.match(app,/title:Shelter\.titleBadge\(p\.active_title\)/);assert.match(app,/title:Shelter\.titleBadge\(c\.active_title\)/);
assert.match(sql26,/date_trunc\('week', \(p_now at time zone 'Asia\/Seoul'\) - interval '1 day'\)::date/);assert.match(sql26,/best_ms>=3000 and best_ms<=600000/);
assert.match(sql27,/create table if not exists public\.shelter_weekly_settlements/);assert.match(sql27,/settle_shelter_weekly_titles/);assert.match(sql27,/perform public\.settle_shelter_weekly_titles/);
assert.match(sql27,/active_title is null or unlocked_titles \? active_title/);assert.match(sql27,/new_titles','\[\]'::jsonb/);assert.match(sql27,/expected_grade/);
assert.match(sql27,/where p\.id=any\(coalesce\(p_ids,array\[\]::uuid\[\]\)\)/);assert.doesNotMatch(sql27,/p\.public_profile=true or p\.id=auth\.uid/);
assert.match(sql27,/cron\.schedule\('settle-shelter-weekly-titles','0 15 \* \* 1'/);
assert.match(sw,/daily-life-shell-v159/);
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:shelter-css/);
for(const file of ['assets/shelter.css','js/shelter-ui.js','assets/shelter-stitch.css','assets/shelter-stitch.generated.css']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`);if(!file.includes('stitch'))assert.ok(publicHtml.includes(url),`${file} on public.html`)}

const context={window:{}};vm.runInNewContext(ui,context);const shelter=context.window.HaruShelterUI;
assert.equal(shelter.formatMs(8420),'08.42초');assert.equal(shelter.gradeFor(9999),'master');assert.equal(shelter.gradeFor(10000),'diamond');assert.equal(shelter.gradeFor(12999),'diamond');assert.equal(shelter.gradeFor(13000),'gold');assert.equal(shelter.gradeFor(22000),'bronze');
assert.equal(shelter.rankTitleFor(1),'weekly_1st');assert.equal(shelter.rankTitleFor(3),'weekly_3rd');assert.equal(shelter.rankTitleFor(10),'weekly_top10');assert.equal(shelter.rankTitleFor(11),null);
assert.deepEqual([...shelter.shuffle([1,2,3,4],()=>0)],[2,3,4,1]);assert.equal(shelter.titleLabel('weekly_1st'),'번개의 호흡');assert.equal(shelter.safeTitle('<script>'),null);

// Next goal, result wording and the rank list.
const eq=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
eq(shelter.goalFor(null),{text:'한 번 끝까지 하면',code:'bronze'});eq(shelter.goalFor(22000),{text:'22.00초보다 빠르면',code:'silver'});eq(shelter.goalFor(18420),{text:'17.00초보다 빠르면',code:'gold'});eq(shelter.goalFor(17000),{text:'17.00초보다 빠르면',code:'gold'});eq(shelter.goalFor(16999),{text:'13.00초보다 빠르면',code:'diamond'});eq(shelter.goalFor(10000),{text:'10.00초보다 빠르면',code:'master'});eq(shelter.goalFor(9840),{text:'가장 높은 기록 칭호예요',code:'master'});
const saved=(best,week='w1')=>({my_best_ms:best,week_key:week,my_rank:9,total_players:38});
eq(shelter.outcome(16350,{best:18420,week:'w1'},saved(16350)),{badge:'이번 주 최고 기록',text:'2.07초 빨라졌어요.'});
eq(shelter.outcome(19800,{best:16350,week:'w1'},saved(16350)),{text:'이번 주 최고 기록은 16.35초예요.'});
eq(shelter.outcome(18420,{best:null,week:'w1'},saved(18420)),{badge:'이번 주 첫 기록',text:'좋은 출발이에요.'});
eq(shelter.outcome(18420,{best:9000,week:'w0'},saved(18420)),{badge:'이번 주 첫 기록',text:'좋은 출발이에요.'});
eq(shelter.outcome(18420,null,saved(18420)),{badge:'이번 주 최고 기록',text:'기록을 저장했어요.'});eq(shelter.outcome(16350,{best:16350,week:'w1'},saved(16350)),{text:'이번 주 최고 기록과 같아요.'});eq(shelter.outcome(16345,{best:16350,week:'w1'},saved(16345)),{badge:'이번 주 최고 기록',text:'조금 더 빨라졌어요.'});

// Drives the real game with a stub page: a run is lost only when the server refused it.
context.window.HaruAvatarFrame={safeTier:()=>'none',safeColor:()=>'',safeCrownColor:()=>'',art:()=>''};context.window.LabStorage={publicUrl:()=>''};context.window.scrollTo=()=>{};
const nodes={},node=()=>{const set=new Set();return {innerHTML:'',textContent:'',classList:{add:c=>set.add(c),remove:c=>set.delete(c),contains:c=>set.has(c),toggle:(c,on)=>on?set.add(c):set.delete(c)},addEventListener(type,fn){this.click=fn},scrollIntoView(){},focus(){}}};
let clock=0;Object.assign(context,{document:{querySelector:id=>nodes[id]??=node()},setTimeout:fn=>{queueMicrotask(fn)},requestAnimationFrame:()=>0,cancelAnimationFrame(){},performance:{now:()=>clock},console:{error(){}}});
const flush=()=>new Promise(resolve=>setTimeout(resolve,5)),press=data=>nodes['#page-shelter'].click({target:{closest:sel=>sel==='[data-shelter-number]'?(data.tile||null):data.action?{dataset:{shelterAction:data.action}}:null}});
const tile=n=>({dataset:{shelterNumber:String(n)},classList:node().classList,offsetWidth:0});
let failSave=false,failBoard=false,saves=0;const row=(rank,id,name,ms)=>({rank,user_id:id,display_name:name,best_ms:ms});
let answer={week_key:'w1',top10:[row(1,'u1','<b>달빛',9840),row(2,'u2','둘',13050)],total_players:38,my_rank:12,my_best_ms:18420};
context.window.LabDB={shelterLeaderboard:async()=>{if(failBoard)throw new Error('x');return answer},recordShelter:async ms=>{saves++;if(failSave)throw new Error('x');return {week_key:'w1',my_best_ms:Math.min(ms,18420),my_rank:9,total_players:38}}};
const play=async ms=>{press({action:'start'});assert.doesNotMatch(nodes['#shelterGrid'].innerHTML,/\d/,'numbers are hidden during the countdown');await flush();clock=0;assert.equal(nodes['#shelterGrid'].innerHTML.split('data-shelter-number=').length-1,25);const early=tile(2);press({tile:early});assert.ok(!early.classList.contains('cleared'));for(let n=1;n<=25;n++){if(n===25)clock=ms;press({tile:tile(n)})}await flush()};
const me={id:'me',display_name:'하늘'},shown=id=>!nodes[id].classList.contains('hidden');
await shelter.open(me);const list=nodes['#shelterRanking'].innerHTML;
assert.match(nodes['#shelterMine'].innerHTML,/38명 중 12등/);assert.match(list,/&lt;b&gt;달빛/);assert.equal(list.split('data-shelter-me').length-1,1);assert.match(list,/data-shelter-rank="12" data-shelter-me/);
answer={...answer,top10:[...answer.top10,row(3,'me','하늘',14000)],my_rank:3,my_best_ms:14000};await shelter.open(me);assert.equal(nodes['#shelterRanking'].innerHTML.split('data-shelter-me').length-1,1,'my row is not repeated');
answer={...answer,top10:answer.top10.slice(0,2),my_rank:12,my_best_ms:18420};await shelter.open(me);
failSave=true;clock=0;await play(16350);assert.equal(saves,1);assert.match(nodes['#shelterResult'].innerHTML,/저장하지 못했어요/);
await shelter.open(me);assert.ok(shown('#shelterResult')&&!shown('#shelterLobby'),'unsaved run survives leaving the page');press({action:'start'});assert.ok(!shown('#shelterGame'));
failSave=false;failBoard=true;press({action:'save'});await flush();assert.equal(saves,2);
assert.match(nodes['#shelterResult'].innerHTML,/2\.07초 빨라졌어요/);assert.doesNotMatch(nodes['#shelterResult'].innerHTML,/저장하지 못했어요/,'a failed ranking reload is not a failed save');
press({action:'ranking'});assert.ok(shown('#shelterLobby'));assert.match(nodes['#shelterMine'].innerHTML,/16\.35초[\s\S]*38명 중 9등/);assert.match(nodes['#shelterRanking'].innerHTML,/순위를 불러오지 못했어요/);
failBoard=false;failSave=true;await play(20000);await shelter.open({id:'other'});assert.ok(shown('#shelterLobby'),'another account does not get the unsaved run');
console.log('shelter contract: PASS (weekly settlement, Stitch screens, unsaved run, direct title markup)');
