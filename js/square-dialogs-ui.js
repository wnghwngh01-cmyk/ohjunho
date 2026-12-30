// 광장 창 ("광장에 공유", "광장 이용 전 확인", "신고하기", "공유 창 상태", "확인·신고 창 상태", confirmed 2026-12-30).
// The three sheets are static in index.html. This file fills them and runs share, terms and report.
(function(global){
  'use strict';
  const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
  const esc=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const PHOTO_LIMIT=6,PREVIEW_PHOTOS=3;
  const BADGE={record:['기록','bg-[#EDF3F8] text-[#4E70A0]'],diary:['일기','bg-[#EBF7F0] text-[#1E3A2F]'],book:['독서록','bg-[#FEF6EC] text-[#C97A1E]']};
  const DEFAULT_TITLE={record:'기록',diary:'오늘의 일기',book:'독서록'};
  const tagValue=(source,prefix)=>(source.tags||[]).find(tag=>String(tag).startsWith(`${prefix}:`))?.slice(prefix.length+1)||'';

  // Everything in meta can be read by anyone, so mood, tags, the written date and photo file names never go in.
  function payload(source,type){
    const meta={};if(type==='book')meta.author=tagValue(source,'저자');
    return{title:source.title||DEFAULT_TITLE[type],body:source.body||'',meta};
  }
  const photosOf=source=>[...(source.record_media||[])].sort((a,b)=>a.sort_order-b.sort_order).slice(0,PHOTO_LIMIT);
  // A server guard explains itself in Korean (guest accounts, for example); everything else gets the sheet's own sentence.
  const failText=(error,fallback)=>error?.cause?.code==='42501'&&/[가-힣]/.test(error.cause.message||'')?error.cause.message:fallback;

  function previewHtml(type,data,photos,urls){
    const [label,color]=BADGE[type],author=data.meta.author&&data.meta.author!=='미입력'?data.meta.author:'',more=photos.length-PREVIEW_PHOTOS;
    const cells=photos.slice(0,PREVIEW_PHOTOS).map((photo,i)=>{const url=urls.get(photo.storage_path);return`<div class="relative aspect-square rounded-lg overflow-hidden bg-[#E9E8E5]">${url?`<img src="${esc(url)}" alt="공유할 사진 ${i+1}" class="w-full h-full object-cover">`:''}${i===PREVIEW_PHOTOS-1&&more>0?`<span class="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-sm font-bold">+${more}</span>`:''}</div>`}).join('');
    return`${cells?`<div class="grid grid-cols-3 gap-2 mb-3">${cells}</div>`:''}<span class="inline-block mb-2 px-2 py-0.5 rounded-md text-xs font-medium ${color}">${label}</span><h3 class="text-sm leading-5 font-bold text-[#1A1C1A] break-words">${esc(data.title)}</h3>${author?`<p class="mt-0.5 text-xs text-[#8E928F]">${esc(author)} 지음</p>`:''}${data.body?`<p class="mt-1.5 text-[13px] leading-5 text-[#424844] line-clamp-3 whitespace-pre-line break-words">${esc(data.body)}</p>`:''}`;
  }

  function create({DB,Storage,toast,openModal,dismissModal,report,publicationMedia,publicationMediaPaths,getProfile,setProfile,refresh,refreshSquare}){
    const isOpen=id=>$('#'+id).classList.contains('show');
    const showError=(id,text)=>{const box=$('#'+id);box.textContent=text||'';box.classList.toggle('hidden',!text)};

    /* ---------- 광장 이용 전 확인: agreeing carries on with what the person was doing ---------- */
    let resume=null,accepting=false;
    function ensureTerms(next){
      if(getProfile()?.terms_accepted_at)return true;
      resume=typeof next==='function'?next:null;
      $('#communityTermsCheck').checked=false;$('#communityTermsAccept').disabled=true;openModal('communityTermsModal');return false;
    }
    async function acceptTerms(){
      if(accepting||!$('#communityTermsCheck').checked)return;
      const button=$('#communityTermsAccept');accepting=true;button.disabled=true;
      try{setProfile(await DB.acceptTerms('2026-09-09'))}
      catch(error){report('약관 동의',error);toast(failText(error,'동의를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'));return}
      finally{accepting=false;button.disabled=!$('#communityTermsCheck').checked}
      // Closed while saving: the agreement stands, but nothing starts on its own.
      const next=isOpen('communityTermsModal')?resume:null;resume=null;dismissModal('communityTermsModal');await next?.();
    }

    /* ---------- 광장에 공유 ---------- */
    let share=null,sharing=false,shareSeq=0;
    function renderShare(){
      const {type,data,photos,urls,old}=share,withPhotos=$('#publishMedia').checked,button=$('#publishConfirm');
      $('#publishTitle').textContent=old?'공유 업데이트':'광장에 공유';
      $('#publishIntro').textContent=old?'광장 글을 지금 내용으로 바꿔요. 좋아요와 댓글은 그대로 남아요.':'공유하면 글 전체를 누구나 볼 수 있어요. 원본은 내 공간에 그대로 남아요.';
      $('#publishPreview').innerHTML=previewHtml(type,data,withPhotos?photos:[],urls);
      $('#publishMediaRow').classList.toggle('hidden',!photos.length);$('#publishMediaLabel').textContent=`사진 ${photos.length}장도 함께 공유`;
      $('#publishKeepNote').classList.toggle('hidden',!!old);
      $('#publishProfileNote').classList.toggle('hidden',!!getProfile()?.public_profile);
      button.disabled=sharing;button.textContent=sharing?'공유하는 중…':old?'업데이트하기':'공유하기';$('#publishMedia').disabled=sharing;
    }
    async function openShare(type,id){
      if(!BADGE[type])return toast('이 항목은 광장에 공유할 수 없어요.');
      if(sharing)return toast('앞의 글을 공유하는 중이에요. 잠시 뒤 다시 눌러 주세요.');
      if(!ensureTerms(()=>openShare(type,id)))return;
      const seq=++shareSeq;let source,old;
      try{[source,old]=await Promise.all([DB.getSource(type,id),DB.getPublicationForSource(type,id)])}
      catch(error){report('공유 준비',error);if(seq===shareSeq)toast('글을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.');return}
      if(seq!==shareSeq)return;
      share={type,id,data:payload(source,type),photos:photosOf(source),urls:new Map(),old};
      // Updating keeps the last photo choice: a post shared without photos must not gain them silently.
      $('#publishMedia').checked=!old||publicationMedia(old).length>0;showError('publishError','');renderShare();openModal('publishModal');
      const current=share;if(!current.photos.length)return;
      const urls=await Storage.signedPrivateMany(current.photos.slice(0,PREVIEW_PHOTOS).map(photo=>photo.storage_path)).catch(()=>null);
      if(urls&&share===current){current.urls=urls;renderShare()}
    }
    async function submitShare(){
      if(!share||sharing)return;
      const {type,id,data,photos,old}=share,media=$('#publishMedia').checked?photos:[],uploaded=[];
      sharing=true;showError('publishError','');renderShare();
      try{
        for(const [index,photo] of media.entries()){const ext=/\.[a-z0-9]{2,5}$/i.exec(photo.storage_path)?.[0]||'';uploaded.push(await Storage.copyPrivateToPublic(photo.storage_path,`photo-${index+1}${ext}`,type))}
        await DB.upsertPublication({source_type:type,source_id:id,audience:'public',title:data.title,body:data.body,meta:{...data.meta,public_media:uploaded.map((path,index)=>({path,name:`공유 사진 ${index+1}`}))},cover_path:uploaded[0]||null});
      }catch(error){
        await Promise.allSettled(uploaded.map(path=>Storage.removePublic(path)));report('광장 공유',error);
        const text=failText(error,'공유하지 못했어요. 잠시 뒤 다시 눌러 주세요.');sharing=false;renderShare();
        if(isOpen('publishModal'))showError('publishError',text);else toast(text);return;
      }
      // The post is up. Nothing below may report a failed share or remove the photos it now uses.
      const keep=new Set(uploaded),stale=[...publicationMediaPaths(old),old?.meta?.public_file_path].filter(path=>path&&!keep.has(path));
      await Promise.allSettled([...new Set(stale)].map(path=>Storage.removePublic(path)));
      setProfile({...getProfile(),public_profile:true});sharing=false;share=null;
      if(isOpen('publishModal'))dismissModal('publishModal');
      toast(old?'광장 글을 업데이트했어요.':'광장에 공유했어요.');await refresh().catch(()=>{});
    }

    /* ---------- 신고하기 ---------- */
    let target=null,reporting=false;
    const reason=()=>$('#reportModal input[name="reportReason"]:checked')?.value||'';
    const syncReport=()=>{$('#reportSubmit').disabled=reporting||!reason()};
    function openReport({type,id,userId,name,text}){
      if(reporting)return;
      const who=`${name||'사용자'}님`;target={type,id,userId,who};
      $('#reportTargetName').textContent=`${who}의 ${type==='comment'?'댓글':'글'}`;$('#reportTargetText').textContent=text||'';$('#reportTargetText').classList.toggle('hidden',!text);
      $$('#reportModal input[name="reportReason"]').forEach(input=>{input.checked=false});$('#reportDetails').value='';$('#reportBlockUser').checked=false;
      $('#reportBlockLabel').textContent=`${who}도 차단하기`;$('#reportBlockRow').classList.toggle('hidden',!userId||userId===DB.user()?.id);
      showError('reportError','');$('#reportSubmit').textContent='신고하기';syncReport();openModal('reportModal');$('#reportScroll').scrollTop=0;
    }
    async function block(t){
      try{await DB.blockUser(t.userId);return true}
      catch(error){report('사용자 차단',error);return false}
    }
    async function submitReport(){
      if(!target||reporting||!reason())return;
      const t=target,button=$('#reportSubmit'),wantsBlock=$('#reportBlockUser').checked&&t.userId&&t.userId!==DB.user()?.id;
      reporting=true;showError('reportError','');button.textContent='신고하는 중…';syncReport();
      try{await DB.reportContent({target_type:t.type,target_id:t.id,target_user_id:t.userId,reason:reason(),details:$('#reportDetails').value.trim()})}
      catch(error){
        report('신고 접수',error);const text=failText(error,'신고를 보내지 못했어요. 적은 내용은 그대로 있어요.');
        reporting=false;button.textContent='다시 신고하기';syncReport();if(isOpen('reportModal'))showError('reportError',text);else toast('신고를 보내지 못했어요.');return;
      }
      const blocked=wantsBlock&&await block(t);reporting=false;target=null;
      if(isOpen('reportModal'))dismissModal('reportModal');
      if(!wantsBlock)toast('신고를 보냈어요.');
      else if(blocked){toast(`신고를 보내고 ${t.who}을 차단했어요.`);await refreshSquare().catch(()=>{})}
      // The report went through; only the block is missing, so only the block is retried.
      else toast(`신고는 보냈지만 ${t.who}을 차단하지 못했어요.`,{label:'다시 차단',run:async()=>{if(await block(t)){toast(`${t.who}을 차단했어요.`);await refreshSquare().catch(()=>{})}else toast('차단하지 못했어요. 잠시 뒤 다시 해 주세요.')}},{key:'report-block'});
    }

    function bind(){
      $('#publishMedia').addEventListener('change',()=>{if(share)renderShare()});$('#publishConfirm').addEventListener('click',submitShare);
      $('#communityTermsCheck').addEventListener('change',event=>{$('#communityTermsAccept').disabled=accepting||!event.target.checked});$('#communityTermsAccept').addEventListener('click',acceptTerms);
      $('#reportReasons').addEventListener('change',syncReport);$('#reportSubmit').addEventListener('click',submitReport);
    }
    return{bind,ensureTerms,openShare,openReport};
  }
  global.HaruSquareDialogs={create,payload,photosOf,previewHtml};
})(typeof window==='undefined'?globalThis:window);
