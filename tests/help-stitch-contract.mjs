import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 문의 · 버그 제보 · 후원 Stitch screens ("도움 (문의)", "도움 (버그 제보)", "후원", "도움·후원 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),app=read('js/app.js'),db=read('js/db.js'),sw=read('sw.js'),generated=read('assets/help-stitch.generated.css');
const page=name=>{const start=html.indexOf(`<section id="page-${name}"`);assert.ok(start>0,name);return html.slice(start,html.indexOf('\n      </section>',start))};
const contact=page('contact'),bug=page('bug'),support=page('support'),pledge=html.split('\n').find(line=>line.includes('<div id="pledgeCertificateModal"'));
for(const part of [contact,bug,support,pledge]){assert.doesNotMatch(part,/page-head|<h1|eyebrow/,'no page header');assert.doesNotMatch(part,/\sstyle="|\son[a-z]+="/,'CSP');assert.doesNotMatch(part,/\p{Extended_Pictographic}/u,'no emoji')}
for(const [part,kind] of [[contact,'contact'],[bug,'bug']]){
  for(const id of ['Form','Title','TitleError','Body','BodyError','Count','Submit','Sent','List'])assert.equal(html.split(`id="${kind}${id}"`).length,2,kind+id);
  assert.match(part,/maxlength="120"/);assert.match(part,/maxlength="3000"/);assert.match(part,/data-help-guest class="hidden/);assert.match(part,/비밀번호/);
}
assert.match(contact,/나와 운영자만 볼 수 있어요/);assert.match(bug,/보안 문제도 여기로 알려 주세요/);
for(const name of ['오늘','캘린더','일기','가계부','운동','기록','독서록','아이디어','목표','하루 쉼터','대장간','광장','설정','기타'])assert.ok(bug.includes(`<option>${name}</option>`),name);
// Payment is not connected: nothing on the page can start one.
assert.match(support,/<button type="button" disabled[^>]*>결제 준비 중</);assert.doesNotMatch(support,/data-support-amount/);
for(const file of ['assets/help-stitch.css','assets/help-stitch.generated.css','js/help-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/help-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(read('package.json'),/"build:stitch-css": "[^"]*pnpm run build:help-css/);assert.ok(generated.includes(':is(#page-contact,#page-bug,#page-support,#pledgeCertificateModal) .rounded-2xl'));
assert.match(db,/myTickets\(kind,offset=0\)[^\n]*\.eq\('user_id',uid\(\)\)\.eq\('category',kind\)/,'only own messages of one kind');

const ctx={};vm.createContext(ctx);vm.runInContext(read('js/help-ui.js'),ctx);const UI=ctx.HaruHelpUI;
const now=new Date(2026,11,28);assert.equal(UI.day(new Date(2026,11,3),now),'12월 3일');assert.equal(UI.day(new Date(2025,0,9),now),'2025년 1월 9일');assert.equal(UI.day('x',now),'');
const row={id:'a',title:'<b>제목',body:'<i>내용',screen:'일기',created_at:'2026-12-20T03:00:00Z'},base={kind:'contact',status:'ready',rows:[row],more:false,open:'',replies:{}};
const closed=UI.list(base);assert.match(closed,/aria-expanded="false"/);assert.match(closed,/&lt;b&gt;제목/);assert.doesNotMatch(closed,/내용|더 보기|일기 · /);
assert.match(UI.list({...base,kind:'bug',more:true}),/일기 · [\s\S]*data-ticket-more/);
const open=replies=>UI.list({...base,open:'a',replies:{a:replies}});
assert.match(open(undefined),/&lt;i&gt;내용[\s\S]*답변을 불러오는 중이에요/);assert.match(open({status:'error'}),/data-reply-retry/);assert.match(open({status:'ready',rows:[],more:false}),/아직 답변이 없어요/);
assert.match(open({status:'ready',rows:[{body:'<u>답',created_at:row.created_at}],more:true}),/운영자 답변[\s\S]*&lt;u&gt;답[\s\S]*data-reply-more/);
// A failed load is never shown as an empty list.
assert.match(UI.list({...base,rows:[]}),/아직 보낸 문의가 없어요/);assert.match(UI.list({...base,kind:'bug',status:'error',rows:[]}),/보낸 제보를 불러오지 못했어요[\s\S]*data-ticket-reload/);assert.match(UI.list({...base,status:'loading',rows:[]}),/불러오는 중이에요/);
assert.match(UI.total('ready',1000),/1,000원/);assert.match(UI.total('error',0),/data-support-retry/);assert.doesNotMatch(UI.total('error',0)+UI.total('loading',0),/0원/);
assert.deepEqual([...UI.REWARDS].map(x=>x.amount),[1000,5000,10000,30000]);
const rewards=(amount,certificate=null,status='ready')=>UI.rewards({status,amount,certificate,avatar:tier=>`<i data-tier="${tier}"></i>`}),count=(text,part)=>text.split(part).length-1;
assert.equal(count(rewards(0),'아직 못 받음'),4);assert.equal(count(rewards(5000),'</svg>받음'),2);assert.match(rewards(30000,{certificate_no:1}),/data-pledge-open/);assert.doesNotMatch(rewards(30000),/data-pledge-open/);
assert.equal(count(rewards(0,null,'error'),'아직 못 받음'),0,'unknown amount shows no lock');

// A reply notification opens its own message even on a later page, and a failed later page keeps the rows already shown.
const src=app.slice(app.indexOf('  function renderHelp('),app.indexOf('  function handleHelpClick('));
const make=(pages,{guest=false,failAt=-1}={})=>{const calls=[],node={classList:{toggle(){}},set innerHTML(v){this.html=v},scrollIntoView(){calls.push('scroll')}},state={page:'contact',help:{contact:{},bug:{}}};
  const DB={myTickets:async(kind,offset)=>{calls.push(kind+offset);if(offset===failAt)throw new Error('x');return pages.slice(offset,offset+21)},mySupportReplies:async id=>{calls.push('reply:'+id);return[]}};
  const api=new Function('state','DB','$','HelpUI','isGuest','console','toast','setBusy','withError',`${src}return{loadHelp,moreTickets}`)(state,DB,()=>node,{list:v=>JSON.stringify(v)},()=>guest,{error(){}},()=>{},()=>{},fn=>fn());return{calls,state,api}};
const many=Array.from({length:45},(_,i)=>({id:'t'+i}));
{const t=make(many);await t.api.loadHelp('contact');assert.equal(t.state.help.contact.rows.length,20);assert.ok(t.state.help.contact.more);await t.api.moreTickets('contact');await t.api.moreTickets('contact');assert.equal(t.state.help.contact.rows.length,45);assert.ok(!t.state.help.contact.more)}
{const t=make(many);t.state.help.contact.want='t25';await t.api.loadHelp('contact');assert.equal(t.state.help.contact.open,'t25');assert.ok(t.calls.includes('reply:t25')&&t.calls.includes('scroll'))}
{const t=make(many);t.state.help.contact.want='gone';await t.api.loadHelp('contact');assert.equal(t.state.help.contact.open,'');assert.equal(t.state.help.contact.status,'ready')}
{const t=make(many,{failAt:0});await t.api.loadHelp('bug');assert.equal(t.state.help.bug.status,'error')}
{const t=make(many,{failAt:20});t.state.help.contact.want='t40';await t.api.loadHelp('contact');assert.equal(t.state.help.contact.status,'ready');assert.equal(t.state.help.contact.rows.length,20)}
{const t=make(many,{guest:true});await t.api.loadHelp('contact');assert.deepEqual(t.calls,[],'a guest has nothing to load')}
console.log('help stitch contract: PASS');
