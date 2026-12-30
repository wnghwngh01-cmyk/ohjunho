import assert from 'node:assert/strict';
import fs from 'node:fs';

// 확인 창 ("확인 창 삭제", "확인 창 저장 안 함", "확인 창 (모음)"), confirmed 2026-12-30. Runs the real js/confirm-ui.js on a tiny fake page.
const read=p=>fs.readFileSync(p,'utf8');
const source=read('js/confirm-ui.js'),app=read('js/app.js'),workout=read('js/workout-ui.js'),index=read('index.html'),sw=read('sw.js');
const tick=()=>new Promise(done=>setTimeout(done,5));

function page(){
  let focused=null;
  class El{
    constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.on={};this.hidden=false;this.isConnected=true;this.text=''}
    set textContent(v){this.text=v;this.children=[]} get textContent(){return this.children.length?this.children.map(c=>c.textContent).join('|'):this.text}
    appendChild(c){this.children.push(c);return c}
    setAttribute(k,v){this.attrs[k]=v} removeAttribute(k){delete this.attrs[k]}
    addEventListener(k,f){this.on[k]=f} fire(k,extra={}){this.on[k]?.({target:this,stopPropagation(){},preventDefault(){},...extra})}
    focus(){focused=this}
  }
  const body=new El('body'),opener=new El('button');focused=opener;
  const document={body,createElement:t=>new El(t),get activeElement(){return focused}},stack=[{haruPage:'diary',haruOverlay:'sheet',haruRoot:true}],window={};
  const history={get state(){return stack.at(-1)},pushState(s){stack.push(s)},back(){stack.pop();setTimeout(()=>{popped.push(window.HaruConfirm.pop())},0)}},popped=[];
  new Function('window','document','history','location',source)(window,document,history,{href:''});
  const layer=()=>body.children[0],buttons=()=>layer().children[0].children[2].children;
  return{C:window.HaruConfirm,stack,history,popped,layer,buttons,opener,focused:()=>focused};
}

// Copy, colors and the safe default.
{const t=page(),answer=t.C.ask({title:'일기를 삭제할까요?',lines:[0,'삭제한 일기는 복구할 수 없어요.',false],ok:'삭제'});
  const box=t.layer().children[0];assert.equal(box.children[0].textContent,'일기를 삭제할까요?');assert.equal(box.children[1].textContent,'삭제한 일기는 복구할 수 없어요.');
  assert.deepEqual([...t.buttons()].map(b=>b.textContent),['닫기','삭제']);assert.match(t.buttons()[1].className,/confirm-danger/);assert.equal(t.focused(),t.buttons()[0],'the harmless button has focus');
  assert.equal(t.stack.length,2);assert.equal(t.history.state.haruOverlay,'sheet','an open sheet stays open below');assert.equal(t.history.state.haruRoot,false);
  assert.equal(await t.C.ask({title:'x',ok:'x'}),false,'a second question never stacks');
  t.buttons()[1].fire('click');t.buttons()[1].fire('click');assert.equal(await answer,true);assert.deepEqual(t.popped,[true]);assert.equal(t.stack.length,1,'the history step is gone before the answer');assert.equal(t.layer().hidden,true);assert.equal(t.focused(),t.opener)}
// No description, safe color.
{const t=page(),answer=t.C.ask({title:'<b>',ok:'차단',safe:true}),box=t.layer().children[0];assert.equal(box.children[1].hidden,true);assert.equal(box.attrs['aria-describedby'],undefined);assert.match(t.buttons()[1].className,/confirm-safe/);assert.equal(box.children[0].textContent,'<b>');t.buttons()[0].fire('click');assert.equal(await answer,false)}
// Back, Escape and the dark area all mean no.
for(const act of [t=>t.history.back(),t=>t.layer().fire('keydown',{key:'Escape'}),t=>t.layer().fire('click')]){const t=page(),answer=t.C.ask({title:'t',ok:'삭제'});act(t);assert.equal(await answer,false);await tick();assert.equal(t.stack.length,1);assert.equal(t.C.isOpen(),false);assert.equal(t.C.pop(),false,'later Back steps belong to the app')}
// Tab stays inside.
{const t=page();void t.C.ask({title:'t',ok:'삭제'});t.layer().fire('keydown',{key:'Tab'});assert.equal(t.focused(),t.buttons()[1]);t.layer().fire('keydown',{key:'Tab'});assert.equal(t.focused(),t.buttons()[0])}

// No browser dialog is left in the member app, and no answer is used without waiting for it.
for(const f of fs.readdirSync('js').filter(f=>f.endsWith('.js')&&!f.startsWith('admin'))){const code=read('js/'+f).replace(/^\s*\/\/.*$/gm,'');assert.doesNotMatch(code,/[^.\w]confirm\(/,f)}
for(const code of [app,workout])for(const m of code.matchAll(/(.{12})(?:askDelete|askDeleteRecord|Confirm\.ask|keepIdeaEdit)\(/g))assert.match(m[1],/await $|=> ?$|return $|unction $|window\.Haru$/,m[0]);
assert.match(app,/if\(Confirm\.pop\(\)\|\|Auth\.pop\(\)\)return;/);assert.match(app,/function handleNativeBack\(\)\{\s*if\(Confirm\.isOpen\(\)\)\{Confirm\.close\(false\);return'confirm'\}/);
assert.ok(index.indexOf('js/confirm-ui.js')>0&&index.indexOf('js/confirm-ui.js')<index.indexOf('js/app.js?'));assert.match(sw,/js\/confirm-ui\.js/);

// Deleting an original says what else goes, and what stays.
{const src=app.slice(app.indexOf('  function askDeleteRecord('),app.indexOf('  function setLightboxScale('));
  const make=(records,shared)=>new Function('state','askDelete','publishedMap',`${src}return askDeleteRecord`)({records},(what,...lines)=>[what,...lines.filter(Boolean)],type=>new Map(shared.filter(p=>p[0]===type).map(p=>[p[1],1])));
  const rows=[{id:'a',category:'일상',record_media:[{}]},{id:'b',category:'독서',record_media:[]},{id:'c',category:'생각'}];
  assert.deepEqual(make(rows,[])('a','diary'),['일기를','첨부한 사진도 함께 삭제돼요.','삭제한 일기는 복구할 수 없어요.']);
  assert.deepEqual(make(rows,[['book','b']])('b','book'),['독서록을','삭제한 독서록은 복구할 수 없어요.','광장에 공유한 글은 삭제되지 않아요.']);
  assert.deepEqual(make(rows,[['record','c']])('c','record'),['기록을','삭제한 기록은 복구할 수 없어요.','광장에 공유한 글은 삭제되지 않아요.'])}
assert.match(app,/askDeleteRecord\(id,returnPage==='diary'\?'diary':'book'\)/);assert.match(app,/askDeleteRecord\(id,'record'\)/);
console.log('PASS confirm-ui behavior');
process.exit(0);
