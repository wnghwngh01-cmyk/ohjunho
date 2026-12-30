import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Photos copied to the public bucket (광장 글, 프로필) keep only the picture: no place, device or file name.
const chunk=(name,body)=>{const pad=body.length%2,b=Buffer.alloc(8+body.length+pad);b.write(name,0,'latin1');b.writeUInt32LE(body.length,4);Buffer.from(body).copy(b,8);return b};
const webp=(...parts)=>{const body=Buffer.concat(parts),head=Buffer.alloc(12);head.write('RIFF');head.writeUInt32LE(body.length+4,4);head.write('WEBP',8);return Buffer.concat([head,body])};
const plain=webp(chunk('VP8X',Buffer.alloc(10)),chunk('ICCP',[1,2,3]),chunk('VP8 ',[9,9,9])),located=webp(chunk('VP8X',Buffer.alloc(10)),chunk('VP8 ',[9,9]),chunk('EXIF',Buffer.from('GPS')));
const jpeg=Buffer.from([0xff,0xd8,0xff,0xe1,0,8,...Buffer.from('GPS'),0xff,0xd9]);

function setup({stored,type,decode=true}){
  const uploads=[],drawn=[];
  const api={download:async()=>({data:new Blob([stored],{type}),error:null}),upload:async(path,blob,options)=>{uploads.push({path,bytes:Buffer.from(await blob.arrayBuffer()),type:options.contentType});return{error:null}}};
  const canvas=()=>({getContext:()=>({drawImage:image=>drawn.push(image)}),toBlob:done=>done(new Blob([plain],{type:'image/webp'}))});
  const context={window:{LAB_CONFIG:{PRIVATE_BUCKET:'private',PUBLIC_BUCKET:'public',MAX_IMAGE_BYTES:1e7,IMAGE_MAX_EDGE:1800},LabDB:{client:{storage:{from:bucket=>bucket==='public'?api:{download:api.download}}},user:()=>({id:'u1'})}},document:{createElement:canvas},createImageBitmap:async()=>{if(!decode)throw new Error('bad');return{width:40,height:30,close(){}}},Blob,File,crypto,console,Uint8Array,DataView,setTimeout,URL};
  vm.createContext(context);vm.runInContext(fs.readFileSync('js/storage.js','utf8'),context);
  return{storage:context.window.LabStorage,uploads,drawn};
}
for(const [stored,type] of [[jpeg,'image/jpeg'],[located,'image/webp']]){
  const s=setup({stored,type});await s.storage.copyPrivateToPublic('u1/a.jpg','photo-1.jpg','diary');
  assert.equal(s.drawn.length,1);assert.ok(!s.uploads[0].bytes.includes('GPS'));assert.equal(s.uploads[0].type,'image/webp');assert.match(s.uploads[0].path,/^u1\/public\/diary\/[^/]+_photo-1\.webp$/);
}
{ // Already clean: the same bytes, not compressed again.
  const s=setup({stored:plain,type:'image/webp'});await s.storage.copyPrivateToPublic('u1/a.webp','photo-1.webp','diary');assert.equal(s.drawn.length,0);assert.ok(s.uploads[0].bytes.equals(plain));
}
{ // Unreadable: refuse instead of publishing the original.
  const s=setup({stored:jpeg,type:'image/jpeg',decode:false});await assert.rejects(s.storage.copyPrivateToPublic('u1/a.jpg','photo-1.jpg','diary'));assert.equal(s.uploads.length,0);
}
{ // Profile photo, small enough to skip resizing.
  const s=setup({stored:jpeg});await s.storage.uploadProfileImage(new File([jpeg],'우리집_IMG_0195.jpeg',{type:'image/jpeg'}));
  assert.ok(!s.uploads[0].bytes.includes('GPS'));assert.match(s.uploads[0].path,/_profile\.webp$/);
}
console.log('public-photo-privacy-behavior: PASS');
