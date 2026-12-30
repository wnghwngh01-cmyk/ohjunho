import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 검색 Stitch screens ("검색 (결과)", "검색 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),app=read('js/app.js'),db=read('js/db.js'),storage=read('js/storage.js'),sw=read('sw.js'),pkg=read('package.json'),generated=read('assets/search-stitch.generated.css');
const start=html.indexOf('<section id="page-search"'),page=html.slice(start,html.indexOf('</section>',start));
assert.ok(start>0);assert.doesNotMatch(page,/page-head|<h1|eyebrow|searchbox/,'no page title or old box');assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP');
assert.match(page,/<input id="globalSearch" type="search"/);for(const id of ['globalSearchClear','globalSearchStatus','globalSearchResults'])assert.equal(page.split(`id="${id}"`).length,2,id);
for(const file of ['assets/search-stitch.css','assets/search-stitch.generated.css','js/search-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/search-ui.js')&&html.indexOf('js/search-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:search-css/);assert.ok(generated.includes('#page-search .rounded-2xl'));

// Search index and matching.
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/search-ui.js'),ctx);const S=ctx.window.HaruSearchUI,today='2026-12-28';
const rec=(id,category,entry_date,o={})=>({id,category,entry_date,created_at:`${entry_date}T01:00:00Z`,title:'',body:'',tags:[],...o});
const items=S.build({
  records:[rec('d1','일상','2025-12-30',{body:'카페 창문에 김이 서려 있었다.'}),rec('d2','일상','2026-12-27',{title:'비 오는 날의 카페',body:'조용했다'}),
    rec('r1','생각','2026-12-21',{body:'주말 정리\n집에 오는 길에 카페를 발견했다.',tags:['산책']}),rec('b1','독서','2026-12-03',{title:'불편한 편의점',body:'카페 구석',tags:['저자:김호연','상태:완독','평점:5']}),rec('b2','독서','2026-12-02',{title:'무제',tags:['저자:미입력']})],
  events:[{id:'e1',name:'민지와 카페',start_date:'2026-12-24',end_date:'2026-12-24'},{id:'e2',name:'부산 여행',start_date:'2026-12-30',end_date:'2027-01-02'}],
  ideas:[{id:'i1',title:'동네 카페 지도',body:'콘센트',created_at:'2026-12-15T03:00:00Z'}],
  finance:[{id:'f1',title:'카페 라떼',category:'식비',tx_type:'expense',amount:5500,tx_date:'2026-12-26'},{id:'f2',title:'시작',category:'시작 잔액',tx_type:'balance',amount:1000,tx_date:'2026-01-01'}]
});
const ids=q=>Array.from(S.find(items,q),x=>x.id);
assert.deepEqual(ids('카페'),['d2','f1','e1','r1','i1','b1','d1'],'every kind, newest first');
assert.deepEqual(ids('  카페  라떼 '),['f1'],'spaces are collapsed');assert.deepEqual(ids('정리 집에'),['r1'],'matches across a line break');assert.deepEqual(ids('카페'.normalize('NFD')).length,7,'decomposed Hangul');
assert.deepEqual(ids('#산책'),['r1']);assert.deepEqual(ids('김호연'),['b1']);
assert.deepEqual(ids('완독').concat(ids('평점'),ids('미입력')),[],'book settings are not searched');assert.deepEqual(ids(''),[]);assert.deepEqual(ids('.*'),[],'the query is text, not a pattern');
assert.equal(S.dateText('2026-12-03',today),'12월 3일');assert.equal(S.dateText('2025-12-30',today),'2025년 12월 30일');

const view=(query,o={})=>S.view({status:'ready',items,query,today,...o});
const all=view('카페');assert.equal(all.kind,'all');assert.equal(all.html.split('data-search-open=').length,8);
assert.deepEqual(Array.from(all.html.matchAll(/data-search-kind="[^>]*>([^<]+)</g),m=>m[1]),['전체 7','일기 2','기록 1','독서록 1','일정 1','아이디어 1','가계부 1']);
assert.match(all.html,/식비 · 지출 5,500원/);assert.match(all.html,/제목 없는 일기/);assert.match(all.html,/>주말 정리<[\s\S]*?집에 오는 길에 <mark[^>]*>카페<\/mark>/,'a record shows its first line as the title');
assert.equal(view('카페',{kind:'diary'}).html.split('data-search-open=').length,3);assert.equal(view('김호연',{kind:'diary'}).kind,'all','a kind without results falls back');
assert.doesNotMatch(view('김호연').html,/data-search-kind/,'one kind needs no buttons');assert.match(view('김호연').html,/저자 <mark/,'an author match is shown');assert.match(view('산책').html,/#<mark/);
assert.match(view('부산').html,/일정 · 12월 30일 ~ 2027년 1월 2일/);assert.match(view('시작').html,/>이전 시작 잔액 1,000원|이전 <mark[^>]*>시작<\/mark> 잔액 1,000원/);
const many=S.build({records:Array.from({length:86},(_,i)=>rec('n'+i,'생각','2026-12-01',{body:'메모'}))});
assert.match(S.view({status:'ready',items:many,query:'메모',today,limit:30}).html,/결과 더 보기 \(30\/86\)/);assert.doesNotMatch(S.view({status:'ready',items:many,query:'메모',today,limit:90}).html,/data-search-more/);
assert.match(view('').html,/에서 찾아 드려요/);assert.match(view('카페',{status:'loading'}).html,/불러오는 중이에요/);assert.match(view('카페',{status:'error'}).html,/data-search-retry/);assert.match(view('<b>').html,/'&lt;b&gt;' 검색 결과가 없어요/);
const far=S.clip('가'.repeat(300)+'카페'+'나'.repeat(300),'카페',14,160);assert.ok(far.startsWith('…')&&far.indexOf('카페')===15&&far.length<=161);
assert.ok(S.clip('오전 내내 방을 치우고 장을 보고 집에 오는 길에 새로 생긴 카페를 발견했다.','카페',14,160).startsWith('…오는 길에 새로 생긴 카페'),'cut at a word');
assert.equal(S.mark('<i>Cafe cafe','cafe').replace(/ class="[^"]*"/g,''),'&lt;i&gt;<mark>Cafe</mark> <mark>cafe</mark>');
assert.doesNotMatch(all.html,/\sstyle="|\son[a-z]+="/);

// Whole lists: page through the server's row cap; stop on a short page; an error is not a short list.
const src=db.slice(db.indexOf('  const PAGE_ROWS='),db.indexOf('  async function listRecords('));
const run=async(total,failAt=-1)=>{const calls=[];const fetchAll=new Function('fail',`${src}return allRows`)((error,label)=>{if(error)throw new Error(label)});
  const rows=await fetchAll(()=>({range:async(a,b)=>{calls.push(a);return a===failAt?{data:null,error:{}}:{data:Array.from({length:Math.max(0,Math.min(total,b+1)-a)},(_,i)=>a+i),error:null}}}),'목록');return{rows,calls}};
assert.equal((await run(0)).calls.length,1);assert.deepEqual((await run(1234)).calls,[0,500,1000]);assert.equal(new Set((await run(1500)).rows).size,1500);await assert.rejects(run(1200,500),/목록/);
for(const name of ['listRecords','listEventsForMonth','listIdeas','listFinance']){const at=db.indexOf(`async function ${name}(`),body=db.slice(at,db.indexOf('\n',at));assert.match(body,/allRows\(\(\)=>client\.from\('[a-z_]+'\)\.select\('[^']+'\)\.eq\('user_id',uid\(\)\)/,name);assert.match(body,/\.order\('id'\)/,`${name} pages in a fixed order`);assert.doesNotMatch(body,/\.limit\(/)}

// Photo links are signed in batches; one failed file does not hide the others.
const many2=storage.slice(storage.indexOf('  async function signedPrivateMany('),storage.indexOf('  async function signedRecordMedia('));const sizes=[];
const sign=new Function('client','cfg',`${many2}return signedPrivateMany`)(()=>({storage:{from:()=>({createSignedUrls:async paths=>{sizes.push(paths.length);return{data:paths.map(path=>path==='p7'?{path,signedUrl:'',error:'x'}:{path,signedUrl:'u:'+path,error:null}),error:null}}})}}),{PRIVATE_BUCKET:'b'});
const urls=await sign(Array.from({length:450},(_,i)=>'p'+i).concat('p1',''));assert.deepEqual(sizes,[200,200,50]);assert.equal(urls.get('p449'),'u:p449');assert.equal(urls.has('p7'),false);
assert.match(app,/function prepareRecordUrls\(records\)\{return signMedia\(state\.recordUrls/);

console.log('search stitch contract: PASS');
