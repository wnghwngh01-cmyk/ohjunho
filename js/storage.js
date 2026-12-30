'use strict';
(function(){
  const cfg=window.LAB_CONFIG,db=()=>window.LabDB,client=()=>db().client;
  const activeUploads=new Map();
  function singleFlight(key,task){
    if(activeUploads.has(key))return activeUploads.get(key);
    const promise=Promise.resolve().then(task).finally(()=>activeUploads.delete(key));
    activeUploads.set(key,promise);return promise;
  }
  function safeName(name){
    const raw=String(name||'file').normalize('NFKD'),dot=raw.lastIndexOf('.'),ext=dot>0?raw.slice(dot+1).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,10):'';
    let stem=(dot>0?raw.slice(0,dot):raw).replace(/[^\x00-\x7F]/g,'_').replace(/[^a-zA-Z0-9_-]+/g,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'').slice(0,70);
    if(!stem)stem='file';return ext?`${stem}.${ext}`:stem;
  }
  const extForType=t=>t==='image/webp'?'webp':t==='image/png'?'png':'jpg';
  async function optimizeImage(file){
    if(!file)return null;if(file.size>cfg.MAX_IMAGE_BYTES)throw new Error(`${file.name}: 사진은 장당 12MB 이하만 업로드할 수 있습니다.`);
    if(!/^image\/(jpeg|png|webp)$/i.test(file.type||''))throw new Error(`${file.name}: JPG, PNG, WebP 사진만 지원합니다.`);
    let bitmap;try{bitmap=await createImageBitmap(file)}catch{return file}
    const scale=Math.min(1,cfg.IMAGE_MAX_EDGE/Math.max(bitmap.width,bitmap.height));
    if(scale===1&&file.size<=2.2*1024*1024){bitmap.close?.();return file}
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d',{alpha:false});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));if(!blob)return file;
    return new File([blob],`${safeName(file.name).replace(/\.[^.]+$/,'')}.${extForType(blob.type)}`,{type:blob.type,lastModified:Date.now()});
  }
  // Anything in the public bucket can be downloaded by anyone, and a phone photo may carry where it was taken. Redrawing keeps
  // only the picture (already turned the right way up). A photo that cannot be redrawn is refused, never published as it is.
  const PICTURE_CHUNKS=new Set(['VP8 ','VP8L','VP8X','ALPH','ICCP']);
  // A WebP made only of picture parts, as our own resizing makes, is reused so that it is not compressed twice.
  function isPlainWebp(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(buffer),name=at=>String.fromCharCode(...bytes.subarray(at,at+4));
    if(bytes.length<20||name(0)!=='RIFF'||name(8)!=='WEBP')return false;
    let at=12;while(at+8<=bytes.length){if(!PICTURE_CHUNKS.has(name(at)))return false;const size=view.getUint32(at+4,true);at+=8+size+size%2}
    return at===bytes.length;
  }
  async function publicImage(blob){
    if(isPlainWebp(await blob.arrayBuffer()))return blob.type==='image/webp'?blob:new Blob([blob],{type:'image/webp'});
    let bitmap;try{bitmap=await createImageBitmap(blob)}catch(cause){throw new Error('사진을 열지 못했습니다.',{cause})}
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close?.();
    const clean=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.9));if(!clean)throw new Error('공유할 사진을 만들지 못했습니다.');return clean;
  }
  const withType=(name,type)=>`${String(name||'photo').replace(/\.[^.]+$/,'')}.${extForType(type)}`;
  function uniquePath(kind,name){const u=db().user();if(!u)throw new Error('로그인이 필요합니다.');const rand=crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`;return `${u.id}/${kind}/${rand}_${safeName(name)}`}
  async function uploadPrivate(file,kind){
    if(!file)return null;if(file.size>cfg.MAX_DOCUMENT_BYTES)throw new Error('파일은 20MB 이하만 업로드할 수 있습니다.');
    const path=uniquePath(kind,file.name),contentType=file.type||'application/octet-stream';
    const {error}=await client().storage.from(cfg.PRIVATE_BUCKET).upload(path,file,{cacheControl:'3600',upsert:false,contentType});if(error)throw new Error(`파일 업로드: ${error.message}`);
    return {path,name:file.name,size:file.size,type:contentType};
  }
  async function uploadRecordImages(recordId,files,startOrder=0){return singleFlight(`record:${recordId}`,async()=>{
    const arr=[...files];if(arr.length>cfg.RECORD_IMAGE_LIMIT)throw new Error(`사진은 최대 ${cfg.RECORD_IMAGE_LIMIT}장까지 첨부할 수 있습니다.`);
    const saved=[],uploaded=[];
    try{
      for(let i=0;i<arr.length;i++){
        const f=await optimizeImage(arr[i]),meta=await uploadPrivate(f,'records');uploaded.push(meta.path);
        const row=await db().addRecordMedia({record_id:recordId,storage_path:meta.path,original_name:arr[i].name,mime_type:meta.type,size_bytes:meta.size,sort_order:startOrder+i});saved.push(row);
      }
      return saved;
    }catch(e){
      const removable=new Set(uploaded);
      for(const m of saved){
        try{await db().removeRecordMedia(m.id)}catch{removable.delete(m.storage_path)}
      }
      if(removable.size)await removePrivatePaths([...removable]).catch(()=>{});
      throw e;
    }
  })}
  async function uploadIdeaImages(ideaId,files,startOrder=0){return singleFlight(`idea:${ideaId}`,async()=>{
    const arr=[...files];if(arr.length>cfg.RECORD_IMAGE_LIMIT)throw new Error(`사진은 최대 ${cfg.RECORD_IMAGE_LIMIT}장까지 첨부할 수 있습니다.`);
    const saved=[],uploaded=[];
    try{
      for(let i=0;i<arr.length;i++){
        const f=await optimizeImage(arr[i]),meta=await uploadPrivate(f,'ideas');uploaded.push(meta.path);
        const row=await db().addIdeaMedia({idea_id:ideaId,storage_path:meta.path,original_name:arr[i].name,mime_type:meta.type,size_bytes:meta.size,sort_order:startOrder+i});saved.push(row);
      }
      return saved;
    }catch(e){
      const removable=new Set(uploaded);
      for(const m of saved){
        try{await db().removeIdeaMedia(m.id)}catch{removable.delete(m.storage_path)}
      }
      if(removable.size)await removePrivatePaths([...removable]).catch(()=>{});
      throw e;
    }
  })}
  async function removeRecordMedia(media){if(!media)return;await db().removeRecordMedia(media.id);const {error}=await client().storage.from(cfg.PRIVATE_BUCKET).remove([media.storage_path]);if(error)throw new Error(`사진 정보는 삭제됐지만 파일 정리에 실패했습니다: ${error.message}`)}
  async function removePrivatePaths(paths){const clean=[...new Set((paths||[]).filter(Boolean))];if(!clean.length)return;const {error}=await client().storage.from(cfg.PRIVATE_BUCKET).remove(clean);if(error)throw new Error(`파일 정리: ${error.message}`)}
  async function signedPrivate(path,seconds=3600){if(!path)return '';const {data,error}=await client().storage.from(cfg.PRIVATE_BUCKET).createSignedUrl(path,seconds);if(error)throw new Error(`파일 열기: ${error.message}`);return data?.signedUrl||''}
  // Map of path → URL for many files at once; a file that cannot be signed is simply missing from the map.
  async function signedPrivateMany(paths,seconds=3600){
    const clean=[...new Set((paths||[]).filter(Boolean))],urls=new Map(),jobs=[];
    for(let i=0;i<clean.length;i+=200)jobs.push(client().storage.from(cfg.PRIVATE_BUCKET).createSignedUrls(clean.slice(i,i+200),seconds).then(({data,error})=>{if(error)throw error;for(const x of data||[])if(x.signedUrl&&!x.error)urls.set(x.path,x.signedUrl)}).catch(error=>console.warn('사진 주소 만들기 실패',error)));
    await Promise.all(jobs);return urls;
  }
  async function signedRecordMedia(mediaList){return Promise.all((mediaList||[]).sort((a,b)=>a.sort_order-b.sort_order).map(async m=>({...m,url:await signedPrivate(m.storage_path,3600)})))}
  async function downloadPrivate(path,name='download'){const {data,error}=await client().storage.from(cfg.PRIVATE_BUCKET).download(path);if(error)throw new Error(`다운로드: ${error.message}`);const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200)}
  async function copyPrivateToPublic(privatePath,originalName,kind='publication'){
    if(!privatePath)return null;const {data:original,error:downErr}=await client().storage.from(cfg.PRIVATE_BUCKET).download(privatePath);if(downErr)throw new Error(`공유 파일 읽기: ${downErr.message}`);
    const blob=await publicImage(original),contentType=blob.type,path=uniquePath(`public/${kind}`,withType(originalName,contentType));
    const {error}=await client().storage.from(cfg.PUBLIC_BUCKET).upload(path,blob,{upsert:false,cacheControl:'3600',contentType});if(error)throw new Error(`공개 사본 업로드: ${error.message}`);return path;
  }
  async function uploadProfileImage(file){
    const resized=await optimizeImage(file);if(!resized)return null;const optimized=await publicImage(resized);
    const contentType=optimized.type,path=uniquePath('public/profile',withType('profile',contentType));
    const {error}=await client().storage.from(cfg.PUBLIC_BUCKET).upload(path,optimized,{upsert:false,cacheControl:'3600',contentType});
    if(error)throw new Error(`프로필 사진 업로드: ${error.message}`);return path;
  }
  function publicUrl(path){if(!path)return '';return client().storage.from(cfg.PUBLIC_BUCKET).getPublicUrl(path).data.publicUrl||''}
  async function removePublic(path){if(!path)return;const {error}=await client().storage.from(cfg.PUBLIC_BUCKET).remove([path]);if(error)throw new Error(`공개 사본 삭제: ${error.message}`)}
  async function uploadWorkFile(file){if(!file)return null;return uploadPrivate(file,'works')}
  async function uploadProjectFiles(projectId,files){return singleFlight(`project:${projectId}`,async()=>{
    const arr=[...files],saved=[],uploaded=[];
    try{
      for(const file of arr){
        const meta=await uploadPrivate(file,'projects');uploaded.push(meta.path);
        const row=await db().addProjectFile({project_id:projectId,storage_path:meta.path,original_name:file.name,mime_type:meta.type,size_bytes:meta.size});
        saved.push(row);
      }
      return saved;
    }catch(error){
      const removable=new Set(uploaded);
      for(const row of saved){
        try{await db().deleteProjectFile(row.id)}catch{removable.delete(row.storage_path)}
      }
      if(removable.size)await removePrivatePaths([...removable]).catch(()=>{});
      throw error;
    }
  })}

  window.LabStorage={safeName,optimizeImage,uploadPrivate,uploadRecordImages,uploadIdeaImages,removeRecordMedia,removePrivatePaths,signedPrivate,signedPrivateMany,signedRecordMedia,downloadPrivate,copyPrivateToPublic,uploadProfileImage,publicUrl,removePublic,uploadWorkFile,uploadProjectFiles};
})();
