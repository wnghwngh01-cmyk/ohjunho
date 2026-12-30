'use strict';
// Public profile opened by link (Stitch "공개 프로필", "공개 프로필 (상태 모음)", confirmed 2026-12-30). Visitors may be signed out.
(function(){
  const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const cfg=window.LAB_CONFIG,slug=new URLSearchParams(location.search).get('slug')||'',hero=$('#publicHero'),feed=$('#publicFeed');
  const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY);
  const publicUrl=path=>path?db.storage.from(cfg.PUBLIC_BUCKET).getPublicUrl(path).data.publicUrl:'';
  // Same badges as the plaza (KIND in js/stitch-views.js).
  const KIND={record:['기록','bg-[#EDF3F8] text-[#4E70A0]'],diary:['일기','bg-[#EBF7F0] text-[#1E3A2F]'],book:['독서록','bg-[#FEF6EC] text-[#C97A1E]'],community:['자유글','bg-[#F4F3F0] text-[#424844]']};
  const CARD='rounded-2xl border border-[#F0EFEA] bg-white',GRAY='rounded-md bg-[#F0EFEA]';
  const TEXT_BUTTON='flex min-h-[44px] items-center text-[13px] font-bold text-[#1E3A2F]';
  const OUTLINE='flex h-12 w-full items-center justify-center rounded-xl border border-[#E9E8E5] bg-white text-sm font-bold text-[#1A1C1A] active:bg-[#F4F3F0]';
  const HERO_LOADING=hero.innerHTML;
  const FEED_LOADING=`<div class="mt-3 ${CARD} p-4"><p class="sr-only">글을 불러오는 중</p><div class="grid grid-cols-3 gap-2">${'<div class="aspect-square rounded-lg bg-[#F0EFEA]"></div>'.repeat(3)}</div><div class="mt-3 h-5 w-12 ${GRAY}"></div><div class="mt-3 h-4 w-1/2 ${GRAY}"></div><div class="mt-3 h-3.5 ${GRAY}"></div><div class="mt-2 h-3.5 w-4/5 ${GRAY}"></div></div>`;
  const ICONS={
    lock:'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5M12 14.5v2"/>',
    offline:'<path d="m3 3 18 18M9.6 5.4A7 7 0 0 1 17 10.5h.5a4.5 4.5 0 0 1 3 7.8M6.2 7.6A7 7 0 0 0 5.5 11 4.3 4.3 0 0 0 7 19.5h10.5"/>'
  };
  const message=(icon,title,text,action)=>`<div class="${CARD} px-5 py-10 text-center"><svg class="mx-auto w-8 h-8 text-[#8E928F]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg><h1 class="mt-4 text-base font-bold">${title}</h1><p class="mt-2 text-[#424844] break-keep">${text}</p><div class="mt-6">${action}</div></div>`;
  const retry=what=>`<button type="button" data-retry="${what}" class="${OUTLINE}">다시 불러오기</button>`;
  const missing=()=>message('lock','볼 수 없는 공간이에요','주소가 바뀌었거나 주인이 공개를 껐을 수 있어요.',`<a href="./index.html" class="${OUTLINE}">하루를 담다로 가기</a>`);
  const failed=()=>message('offline','불러오지 못했어요','인터넷 연결을 확인하고 다시 눌러 주세요.',retry('all'));

  function avatarMarkup(p){
    const frame=window.HaruAvatarFrame,tier=frame.safeTier(p.avatar_frame_tier),color=frame.safeColor(p.avatar_frame_color,tier);
    return `<div class="avatar public-avatar" data-frame-tier="${tier}" data-frame-color="${color}" data-frame-crown-color="${['crown','blossom'].includes(tier)?frame.safeCrownColor(p.avatar_crown_color):''}"><span class="avatar-face"><span class="avatar-letter">${esc([...String(p.display_name||'').trim()][0]?.toUpperCase()||'하')}</span>${p.avatar_path?`<img class="avatar-photo" src="${esc(publicUrl(p.avatar_path))}" alt="">`:''}</span>${frame.art(tier)}</div>`;
  }
  function profileCard(p){
    const count=n=>`<strong class="font-bold text-[#1A1C1A]">${Number(n||0).toLocaleString('ko-KR')}</strong>`,bio=String(p.bio||'').trim();
    return `<div class="${CARD} p-5"><div class="flex items-center gap-4">${avatarMarkup(p)}<div class="min-w-0 flex-1"><h1 class="text-xl leading-7 font-bold line-clamp-2 break-words">${esc(p.lab_name)}</h1><div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"><span class="min-w-0 break-words text-[#424844]">${esc(p.display_name)}</span>${window.HaruShelterUI.titleBadge(p.active_title)}</div></div></div>${bio?`<p class="mt-4 text-[#424844] whitespace-pre-line break-words">${esc(bio)}</p>`:''}<p class="${bio?'mt-3':'mt-4'} flex flex-wrap gap-x-4 text-[13px] text-[#424844]"><span>팔로워 ${count(p.follower_count)}</span><span>팔로잉 ${count(p.following_count)}</span></p></div>`;
  }
  const bookAuthor=x=>{if(x.source_type!=='book')return'';const author=x.meta?.author||(x.meta?.tags||[]).find(tag=>String(tag).startsWith('저자:'))?.slice(3)||'';return author==='미입력'?'':author};
  function mediaPaths(x){
    const paths=(Array.isArray(x.meta?.public_media)?x.meta.public_media:[]).map(item=>typeof item==='string'?item:item?.path).filter(Boolean);
    if(x.cover_path&&!paths.includes(x.cover_path))paths.unshift(x.cover_path);
    return [...new Set(paths)].slice(0,6);
  }
  // One photo is 4:3 at full width, two share a row, three or more go three to a row. "+2" opens the rest in place.
  function photos(paths){
    if(!paths.length)return'';
    const more=paths.length-3,img=(path,i)=>`<img src="${esc(publicUrl(path))}" alt="공유 사진 ${i+1}" loading="lazy" class="w-full h-full object-cover">`;
    if(paths.length===1)return `<div class="mb-3 aspect-[4/3] overflow-hidden rounded-lg bg-[#E9E8E5]">${img(paths[0],0)}</div>`;
    return `<div class="mb-3 grid ${paths.length===2?'grid-cols-2':'grid-cols-3'} gap-2">${paths.map((path,i)=>`<div class="relative aspect-square overflow-hidden rounded-lg bg-[#E9E8E5]${i>2?' hidden':''}">${img(path,i)}${i===2&&more>0?`<button type="button" data-more-photos aria-label="사진 ${more}장 더 보기" class="absolute inset-0 flex items-center justify-center bg-[#1A1C1A]/40 text-base font-bold text-white">+${more}</button>`:''}</div>`).join('')}</div>`;
  }
  function day(value){
    const d=new Date(value);if(isNaN(d))return'';
    return `${d.getFullYear()===new Date().getFullYear()?'':`${d.getFullYear()}년 `}${d.getMonth()+1}월 ${d.getDate()}일`;
  }
  function postCard(x){
    const kind=KIND[x.source_type]||['공유글',KIND.community[1]],author=bookAuthor(x),title=x.source_type==='community'?'':String(x.title||'').trim(),body=String(x.body||'').trim(),file=x.meta?.public_file_path;
    return `<article class="mt-3 ${CARD} p-4">${photos(mediaPaths(x))}<div class="flex items-center gap-2"><span class="shrink-0 rounded-md px-2 text-xs leading-5 font-medium ${kind[1]}">${kind[0]}</span>${author?`<span class="min-w-0 truncate text-xs text-[#424844]">${esc(author)} 지음</span>`:''}</div>${title?`<h3 class="mt-2 text-sm font-bold break-words">${esc(title)}</h3>`:''}${body?`<p data-text class="mt-1.5 text-[13px] leading-5 text-[#424844] whitespace-pre-line break-words line-clamp-4">${esc(body)}</p><button type="button" data-more aria-expanded="false" class="${TEXT_BUTTON} hidden">더보기</button>`:''}${file?`<a class="${TEXT_BUTTON}" href="${esc(publicUrl(file))}" target="_blank" rel="noopener noreferrer"><span class="min-w-0 truncate">${esc(x.meta.public_file_name||'첨부 파일')} 열기</span></a>`:''}<time class="mt-2 block text-xs text-[#8E928F]" datetime="${esc(x.published_at)}">${day(x.published_at)}</time></article>`;
  }
  // "더보기" appears only where four lines were not enough; its 44px height replaces the gap above the date.
  function measure(){
    feed.querySelectorAll('[data-text]').forEach(text=>{
      const button=text.nextElementSibling;if(button.getAttribute('aria-expanded')==='true')return;
      const cut=text.scrollHeight>text.clientHeight+1;button.classList.toggle('hidden',!cut);text.closest('article').querySelector('time').classList.toggle('mt-2',!cut);
    });
  }
  const heading='<h2 class="mt-6 text-[13px] leading-5 font-bold">공유한 글</h2>';
  function drawPosts({data,error}){
    if(error){feed.innerHTML=`<div class="mt-3 ${CARD} p-6 text-center"><p class="mb-4 text-[#424844]">글을 불러오지 못했어요.</p>${retry('posts')}</div>`;return}
    if(!data?.length){feed.innerHTML=`<div class="mt-3 ${CARD} px-5 py-11 text-center text-[13px] text-[#8E928F]">아직 공유한 글이 없어요.</div>`;return}
    feed.innerHTML=heading+data.map(postCard).join('');measure();
  }
  // Supabase reports a lost connection as an error value, but a blocked request can also throw.
  const call=async(name,args)=>{try{return await db.rpc(name,args)}catch(error){return{data:null,error}}};
  async function loadPosts(){
    feed.innerHTML=FEED_LOADING;
    const result=await call('get_public_profile_publications',{p_slug:slug,p_limit:60});
    if(result.error)console.error('공개 글',result.error);drawPosts(result);
  }
  async function load(){
    if(!slug){hero.innerHTML=missing();hero.removeAttribute('aria-busy');return}
    hero.innerHTML=HERO_LOADING;hero.setAttribute('aria-busy','true');feed.innerHTML=FEED_LOADING;
    const {data,error}=await call('get_public_profile',{p_slug:slug}),p=data?.[0];
    if(error)console.error('공개 프로필',error);
    if(!p){hero.innerHTML=error?failed():missing();feed.innerHTML='';hero.removeAttribute('aria-busy');return}
    const posts=loadPosts(),frames=await call('get_avatar_frames_v2',{p_ids:[p.id]});
    // The frame is decoration: without it the profile is still worth showing.
    if(frames.error)console.error('프로필 테두리',frames.error);Object.assign(p,frames.data?.[0]||{});
    document.title=`${p.lab_name} · 하루를 담다`;hero.innerHTML=profileCard(p);hero.removeAttribute('aria-busy');
    await posts;
  }
  document.addEventListener('click',event=>{
    const again=event.target.closest('[data-retry]');
    if(again){if(!db)location.reload();else if(again.dataset.retry==='posts')void loadPosts();else void load();return}
    const rest=event.target.closest('[data-more-photos]');
    if(rest){rest.closest('.grid').querySelectorAll('.hidden').forEach(el=>el.classList.remove('hidden'));rest.remove();return}
    const more=event.target.closest('[data-more]');
    if(more){
      const open=more.getAttribute('aria-expanded')!=='true',card=more.closest('article');
      more.previousElementSibling.classList.toggle('line-clamp-4',!open);more.textContent=open?'접기':'더보기';more.setAttribute('aria-expanded',String(open));
      if(!open&&card.getBoundingClientRect().top<0)card.scrollIntoView({block:'start'});
    }
  });
  // A photo that cannot load leaves its gray box (or the initial in the avatar) instead of a broken image.
  document.addEventListener('error',event=>{if(event.target.tagName==='IMG')event.target.classList.add('hidden')},true);
  let width=innerWidth;window.addEventListener('resize',()=>{if(innerWidth!==width){width=innerWidth;measure()}});
  if(db)void load();else{hero.innerHTML=failed();hero.removeAttribute('aria-busy')}
})();
