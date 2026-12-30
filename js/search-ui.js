// Search index and templates for the Stitch 검색 screens ("검색 (결과)", "검색 (상태 모음)", confirmed 2026-12-28).
// js/app.js loads the rows and opens the chosen item; the input lives in index.html (#page-search).
(function(global){
  'use strict';
  const esc=global.HaruDiaryUI.esc,PAGE=30;
  const svg=(size,body)=>`<svg class="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  // Order of the kind buttons. `page` is where the item lives.
  const KINDS={
    diary:{label:'일기',page:'diary',icon:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'},
    record:{label:'기록',page:'records',icon:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>'},
    book:{label:'독서록',page:'books',icon:'<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>'},
    event:{label:'일정',page:'calendar',icon:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>'},
    idea:{label:'아이디어',page:'lab',icon:'<path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.1 14c.2-1 .7-1.7 1.4-2.5A4.6 4.6 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.2 1.5 1.4 2.5"/>'},
    finance:{label:'가계부',page:'personal',icon:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'}
  };
  const flat=value=>String(value??'').normalize('NFC').replace(/\s+/g,' ').trim();
  const pattern=(q,flags)=>new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),flags);
  const localDay=value=>{const d=new Date(value);return Number.isNaN(+d)?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
  // 12월 27일 · 2025년 12월 30일
  function dateText(day,today){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(day||'');return m?`${m[1]===String(today).slice(0,4)?'':`${m[1]}년 `}${+m[2]}월 ${+m[3]}일`:''}

  // One searchable entry per item: `fields` is what the query is matched against, the rest is what the row shows.
  function fromRecord(r){
    const base={id:r.id,date:r.entry_date||'',at:r.created_at||''},body=flat(r.body),tags=r.tags||[];
    if(r.category==='독서'){
      // 상태:·평점: tags are settings, not something the user wrote.
      const author=flat(tags.find(t=>t.startsWith('저자:'))?.slice(3)),shown=author==='미입력'?'':author;
      return{...base,kind:'book',title:flat(r.title)||'제목 없는 책',body,extra:shown?`저자 ${shown}`:'',fields:[flat(r.title),body,shown]};
    }
    const extra=tags.map(t=>`#${flat(t)}`).join(' ');
    if(r.category==='일상')return{...base,kind:'diary',title:flat(r.title)||'제목 없는 일기',body,extra,fields:[flat(r.title),body,extra]};
    // 기록 has no title field, so its first line stands in for one.
    const lines=String(r.body||'').split('\n').map(flat).filter(Boolean),first=flat(r.title)||lines[0]||'';
    return{...base,kind:'record',title:first||'사진 기록',body:r.title||first.length>20?body:lines.slice(1).join(' '),extra,fields:[flat(r.title),body,extra]};
  }
  function build({records=[],events=[],ideas=[],finance=[]}){
    const won=n=>`${Math.round(Number(n)||0).toLocaleString('ko-KR')}원`,type={income:'수입',expense:'지출',balance:'이전 시작 잔액'};
    return[
      ...records.map(fromRecord),
      ...events.map(e=>({kind:'event',id:e.id,date:e.start_date||'',end:e.end_date||'',at:e.created_at||'',title:flat(e.name),body:'',extra:'',fields:[flat(e.name)]})),
      ...ideas.map(i=>({kind:'idea',id:i.id,date:localDay(i.created_at),at:i.created_at||'',title:flat(i.title)||'제목 없는 아이디어',body:flat(i.body),extra:'',fields:[flat(i.title),flat(i.body)]})),
      ...finance.map(x=>({kind:'finance',id:x.id,date:x.tx_date||'',at:x.created_at||'',title:flat(x.title),body:`${x.tx_type==='balance'?'':`${flat(x.category)||'기타'} · `}${type[x.tx_type]||''} ${won(x.amount)}`.trim(),extra:'',fields:[flat(x.title),flat(x.category)]}))
    ].sort((a,b)=>b.date.localeCompare(a.date)||b.at.localeCompare(a.at));
  }
  function find(items,query){const q=flat(query);if(!q)return[];const re=pattern(q,'i');return items.filter(x=>x.fields.some(f=>re.test(f)))}

  // Starts the text a little before the match, so the matched word is inside the visible lines.
  function clip(text,q,before,max){
    const at=text.search(pattern(q,'i'));let start=at>before*2?at-before:0;
    if(start){const word=text.indexOf(' ',start-1)+1;if(word&&word<=at)start=word}
    const part=text.slice(start,start+max).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'').trim();
    return(start?'…':'')+part;
  }
  function mark(text,q){let out='',at=0;for(const m of text.matchAll(pattern(q,'gi'))){out+=`${esc(text.slice(at,m.index))}<mark class="bg-[#E8F1EC] text-[#1E3A2F] font-bold rounded">${esc(m[0])}</mark>`;at=m.index+m[0].length}return out+esc(text.slice(at))}
  function row(x,q,today){
    const hit=text=>pattern(q,'i').test(text),body=!hit(x.title)&&!hit(x.body)&&hit(x.extra)?x.extra:x.body;
    const start=dateText(x.date,today),end=x.end&&x.end!==x.date?` ~ ${dateText(x.end,today)}`:'';
    return `<button type="button" data-search-open="${x.kind}:${esc(x.id)}" class="w-full min-h-[44px] p-4 flex items-start gap-3 text-left hover:bg-[#FAF9F6] transition-colors"><span class="w-9 h-9 rounded-full bg-[#F4F3F0] text-[#424844] flex items-center justify-center shrink-0">${svg('w-[18px] h-[18px]',KINDS[x.kind].icon)}</span><span class="block min-w-0 flex-1"><span class="block truncate text-[14px] font-bold leading-normal text-[#1A1C1A]">${mark(clip(x.title,q,5,120),q)}</span>${body?`<span class="mt-0.5 line-clamp-2 text-[13px] leading-normal text-[#424844] break-words">${mark(clip(body,q,14,160),q)}</span>`:''}<span class="block mt-1 text-xs text-[#6B726D]">${KINDS[x.kind].label}${start?` · ${start}${end}`:''}</span></span></button>`;
  }
  const CARD='bg-white border border-[#F0EFEA] rounded-2xl';
  const note=(text,action='')=>`<div class="${CARD} px-4 py-10 text-center"><p class="text-[14px] leading-relaxed text-[#6B726D] break-keep break-words">${text}</p>${action}</div>`;
  function kinds(rows,kind){
    const present=Object.keys(KINDS).filter(k=>rows.some(x=>x.kind===k));if(present.length<2)return'';
    const button=(key,label,count)=>{const on=key===kind;return `<button type="button" data-search-kind="${key}" aria-pressed="${on}" class="min-h-[44px] px-0.5 rounded-xl border ${on?'bg-[#E8F1EC] border-[#1E3A2F] text-[#1E3A2F] font-semibold':'bg-white border-[#E9E8E5] text-[#424844] font-medium'} ${count>99?'text-xs tracking-tighter':'text-[13px]'} text-center whitespace-nowrap">${label} ${count}</button>`};
    return `<div class="grid grid-cols-4 gap-1.5" role="group" aria-label="종류">${button('all','전체',rows.length)}${present.map(k=>button(k,KINDS[k].label,rows.filter(x=>x.kind===k).length)).join('')}</div>`;
  }
  // status: loading | ready | error. Returns the HTML plus the kind really shown (a kind without results falls back to 전체).
  function view({status,items,query,kind='all',limit=PAGE,today}){
    const q=flat(query);
    if(status==='error')return{kind,say:'',html:note('검색할 내용을 불러오지 못했어요.','<button type="button" data-search-retry class="mt-1 min-h-[44px] px-4 text-[13px] font-medium text-[#1E3A2F]">다시 시도</button>')};
    if(!q)return{kind:'all',say:'',html:note('일기, 기록, 독서록, 일정, 아이디어, 가계부에서 찾아 드려요.')};
    if(status!=='ready')return{kind,say:'',html:note('불러오는 중이에요.')};
    const all=find(items,q);if(!all.length)return{kind:'all',say:'검색 결과 없음',html:note(`'${esc(q)}' 검색 결과가 없어요.`)};
    const chosen=all.some(x=>x.kind===kind)?kind:'all',rows=chosen==='all'?all:all.filter(x=>x.kind===chosen),shown=rows.slice(0,limit);
    const more=rows.length>shown.length?`<button type="button" data-search-more class="w-full min-h-[44px] rounded-xl bg-white border border-[#E9E8E5] text-[13px] font-medium text-[#1E3A2F]">결과 더 보기 (${shown.length}/${rows.length})</button>`:'';
    return{kind:chosen,say:`검색 결과 ${rows.length}개`,html:`${kinds(all,chosen)}<div class="${CARD} divide-y divide-[#F0EFEA] overflow-hidden">${shown.map(x=>row(x,q,today)).join('')}</div>${more}`};
  }
  global.HaruSearchUI={KINDS,PAGE,build,find,view,dateText,clip,mark};
})(typeof window!=='undefined'?window:globalThis);
