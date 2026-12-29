import assert from 'node:assert/strict';
import fs from 'node:fs';

const app=fs.readFileSync('js/app.js','utf8');
const db=fs.readFileSync('js/db.js','utf8');

// Owner-scoped update of title and memo; status and project link stay as they are.
const update=db.match(/async function updateIdea\(id,payload\)\{[^\n]*/)?.[0]||'';
assert.ok(update,'LabDB.updateIdea exists');
assert.match(update,/\.update\(\{title,body,updated_at:new Date\(\)\.toISOString\(\)\}\)\.eq\('id',id\)\.eq\('user_id',uid\(\)\)/);
assert.match(update,/if\(!title\)throw new Error\('아이디어 제목을 입력해 주세요\.'\)/);
assert.doesNotMatch(update,/status|project_id|idea_media'\)\.delete/,'the text update never touches status, project link or photos');
assert.match(db,/addIdea,updateIdea,/);
assert.match(db,/async function removeIdeaMedia\(id\)\{[^\n]*\.eq\('id',id\)\.eq\('user_id',uid\(\)\)/);

// Since 2026-12-29 photos can be changed while editing: text, then new photos, then removals, all only on 수정 저장.
const start=app.indexOf('async function saveIdeaEdit()'),save=app.slice(start,app.indexOf('async function addIdea()',start));
const order=['DB.updateIdea(','Storage.uploadIdeaImages(','DB.removeIdeaMedia(','closeIdeaComposer()'].map(t=>save.indexOf(t));
assert.ok(order.every(i=>i>0));assert.deepEqual([...order].sort((a,b)=>a-b),order);
assert.match(app,/if\(rmIdeaSaved\)\{state\.ideaRemoved\.add\(rmIdeaSaved\.dataset\.removeIdeaPhoto\);renderIdeaFiles\(\);return\}/,'× on a saved photo only marks it, so 취소 keeps it');
assert.match(app,/async function addIdea\(\)\{\s*if\(state\.ideaSaving\)return;if\(state\.ideaEdit\)return saveIdeaEdit\(\);/,'saving while editing updates instead of creating a duplicate');

// A saved idea must survive a failed reload: the rollback only covers the save itself.
const add=app.slice(app.indexOf('async function addIdea()'),app.indexOf('async function deleteIdea('));
assert.ok(add.indexOf('await loadLab()')>add.indexOf('finally{setIdeaSaving(false)}'),'reload happens after the rollback block');
assert.equal(add.split('await loadLab()').length,2);

console.log('idea edit contract: PASS (owner-scoped update, photos on save, cancel, no data loss on reload failure)');
