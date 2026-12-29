import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context={window:{},document:{querySelector(){return null},querySelectorAll(){return[]}},navigator:{},Intl,Date};
vm.createContext(context);for(const file of ['js/forge-stages.js','js/forge-ui.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const forge=context.window.HaruForgeUI,count=(text,part)=>text.split(part).length-1;
const gauge={left:0,width:100};assert.equal(forge.bellowsGrade({left:48,right:52},gauge),'perfect');assert.equal(forge.bellowsGrade({left:30,right:34},gauge),'good');assert.equal(forge.bellowsGrade({left:4,right:8},gauge),'normal');
// The shown odds follow the limits of attempt_forge.
const rates=(success,stay,destroy,stone)=>({...forge.shownRates({success,stay,destroy},stone)});
assert.deepEqual(rates(65,30,5,false),{success:65,stay:30,destroy:5});assert.deepEqual(rates(65,30,5,true),{success:67,stay:28,destroy:5});assert.deepEqual(rates(100,0,0,true),{success:100,stay:0,destroy:0});assert.deepEqual(rates(2.7,73.3,24,true),{success:4.7,stay:71.3,destroy:24});
assert.deepEqual([forge.withObject('삐친 고슴도치'),forge.withObject('금 간 고철검'),forge.withSubject('불을 삼킨 용'),forge.withTo('불을 삼킨 용'),forge.withTo('삐친 고슴도치'),forge.withTo('칼')],['삐친 고슴도치를','금 간 고철검을','불을 삼킨 용이','불을 삼킨 용으로','삐친 고슴도치로','칼로']);

// Shop: prices, new names, and what cannot be bought.
assert.deepEqual(Array.from(forge.SHOP,item=>item.points||item.shards),[120,100,200,900,1700,300,1000,3000,5,10,25]);
const sword={has_sword:true,sword_level:7,points:1240,shards:12,stamina:3},lock=(key,extra={})=>{const {blocked,reason}=forge.shopLock(forge.SHOP.find(item=>item.key===key),{...sword,...extra},'2026-12-29');return[blocked,reason]};
assert.deepEqual(lock('stamina_1'),[false,'']);assert.equal(lock('stamina_1',{stamina:5})[0],true);assert.deepEqual(lock('stamina_1',{stamina_buys_date:'2026-12-29',stamina_buys_count:5}),[true,'오늘은 5번 다 샀어요']);assert.equal(lock('stamina_1',{stamina_buys_date:'2026-12-28',stamina_buys_count:5})[0],false);
assert.equal(lock('shield_10')[0],true);assert.equal(lock('sword_10')[0],false);assert.equal(lock('sword_10',{sword_level:10})[0],true);assert.equal(lock('sword_10',{has_sword:false,sword_level:10})[0],false);assert.equal(lock('shard_shield')[0],true);
const shop=forge.shop(sword);assert.match(shop,/10강 벚꽃 뿔 사슴/);assert.match(shop,/지금 검은 사라져요/);assert.equal(count(shop,'data-forge-buy='),11);

// Lists: escaped names, new sword names by level (never the stored old name), own graves only.
const row={rank:1,user_id:'u2',display_name:'<b>달빛',sword_level:24,sword_name:'심연의 종언검',custom_name:'<i>보름이'};
const ranking=forge.ranking([row]);assert.match(ranking,/&lt;b&gt;달빛/);assert.match(ranking,/24강 떡 찧던 달토끼 “&lt;i&gt;보름이”/);assert.doesNotMatch(ranking,/종언검/);assert.match(forge.ranking([]),/아직 올라온 검이 없어요/);
const graves=forge.graveyard([{id:1,user_id:'me',author_name:'나',sword_level:21,hammer_count:87},{id:2,user_id:'you',author_name:'너',sword_level:20,hammer_count:64},{id:3,user_id:'me',author_name:'나',sword_level:20,publication_id:'p'}],'me');
assert.equal(count(graves,'data-forge-obituary='),1);assert.match(graves,/부고를 알렸어요/);assert.match(graves,/나, 87번 강화/);
const now=new Date(2026,11,29,18),records=forge.records([{outcome:'success',level_before:6,level_after:7,success_rate:70,stay_rate:26,destroy_rate:4,created_at:new Date(2026,11,29,15,20)},{outcome:'destroy',level_before:12,level_after:0,success_rate:40,stay_rate:50,destroy_rate:10,created_at:new Date(2026,11,27,15,20)}],now);
assert.match(records,/6강 → 7강/);assert.match(records,/오후 3:20/);assert.match(records,/파괴<\/span><span[^>]*>12강<\/span>/);assert.match(records,/12월 27일/);
const stats=forge.stats({total_enhances:12480,highest_level:27,stage_attempts:{7:100,8:50}});assert.match(stats,/12,480번/);assert.match(stats,/data-forge-bar="50"/);assert.match(forge.stats(null),/0강/);
for(const text of [ranking,graves,records,stats,shop]){assert.doesNotMatch(text,/\sstyle="|\p{Extended_Pictographic}/u)}

// Square cards of old posts also show the new picture and name.
const card=meta=>forge.publicationCard({body:'<b>안녕',meta:{sword_level:24,sword_name:'심연의 종언검',appraisal:4600,hammer_count:87,...meta}});
assert.match(card({forge_event:'showcase'}),/assets\/forge\/24\.webp[\s\S]*\+24강 떡 찧던 달토끼/);assert.match(card({forge_event:'obituary',custom_name:'<i>봄'}),/obituary[\s\S]*“&lt;i&gt;봄”[\s\S]*&lt;b&gt;안녕/);assert.doesNotMatch(card({}),/종언검/);
assert.equal(forge.GUIDE.length,4);
console.log('forge UI behavior: PASS (odds, particles, shop, lists, square cards)');
