'use strict';
(function(){
 const C=window.LumeMenuCore,V=window.LumeMenuView;
 function mount(root,payload){
  if(!root||root.dataset.mounted==='true')return;
  const {site,menu,strings,lang,options={}}=payload,t=strings[lang];
  const errors=C.validate(site,menu);if(errors.length){console.error('Menù non inizializzato: dati non validi.',errors);return;}
  const p=C.prepare(site,menu,lang),$=s=>root.querySelector(s),$$=s=>Array.from(root.querySelectorAll(s)),key='lume:'+site.baseUrl+site.menuPath;
  const getStorage=k=>{try{return localStorage.getItem(key+':'+k);}catch(_){return null;}},setStorage=(k,v)=>{try{localStorage.setItem(key+':'+k,v);}catch(_){}},removeStorage=k=>{try{localStorage.removeItem(key+':'+k);}catch(_){}};
  let favoriteIds=[];try{const stored=JSON.parse(getStorage('favorites')||'[]');if(Array.isArray(stored))favoriteIds=stored.filter(id=>p.items.some(i=>i.id===id));}catch(_){}
  let bodyLocked=false,priorOverflow='';
  const isModule=options.embeddedModule===true;
  const moduleHistoryKey=key+':navigation',menuUrl=new URL(site.menuPath,site.baseUrl);
  const moduleEntry=entry=>entry?.[moduleHistoryKey];
  const navigationUrl=(entry=history.state)=>isModule?new URL(moduleEntry(entry)?.url??menuUrl):new URL(location.href);
  let hostLocation=location.href;
  let state=C.stateFromUrl(navigationUrl(),p.categories),currentDish=null,searchTimer,themeMode=getStorage('theme')||'auto';
  const dishDialog=$('#lm-dish-dialog'),dishScroll=$('.lm-dish-scroll'),searchInput=$('[data-field="query"]');
  const searchLabel=$('.lm-search-label'),widenSearch=$('[data-action="widen-search"]');
  const emptyDescription=$('[data-empty-description]'),emptyReset=$('.lm-empty [data-action="reset"]');
  const categoryBar=$('.lm-category-shell'),categoryDialog=$('#lm-categories-dialog'),topButton=$('[data-action="top"]');
  const panelOpeners=new WeakMap(),detailViews=new Map(),detailSession=Math.random().toString(36).slice(2);
  let catalogOpener,detailEntry,detailSequence=0;
  let scrollAfterCategoryDialog=false;
  let availabilityTimer,displayedAvailability='';
  const hasSchedules=p.items.some(i=>i.schedule);
  const media=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):{matches:false,addEventListener(){}},reduced=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  state.favorites=favoriteIds;state.badgeLabels={house:t.house,recommended:t.recommended,popular:t.popular};
  function announce(message){$('[data-announcement]').textContent=message;}
  function applyTheme(mode,persist=true){
   themeMode=['auto','light','dark'].includes(mode)?mode:'auto';
   const theme=themeMode==='auto'?(media.matches?'dark':'light'):themeMode;
   root.dataset.theme=theme;
   const button=$('[data-action="theme"]');
   button.setAttribute('aria-pressed',String(theme==='dark'));
   button.innerHTML=V.icon(theme==='dark'?'sun':'moon');
   $('[data-theme-mode]').value=themeMode;
   const themeColor=document.querySelector('[data-lume-theme-color]');
   if(options.standalone&&themeColor){
    const paper=site.branding[theme].paper;
    document.body.style.backgroundColor=paper;
    document.documentElement.style.colorScheme=theme;
    themeColor.content=paper;
   }
   if(persist){
    if(themeMode==='auto')removeStorage('theme');
    else setStorage('theme',themeMode);
   }
  }
  applyTheme(themeMode,false);media.addEventListener?.('change',()=>{if(themeMode==='auto')applyTheme('auto',false);});
  function updateFavorites(){state.favorites=favoriteIds;$$('[data-favorite]').forEach(btn=>{const id=btn.dataset.favorite,item=p.items.find(i=>i.id===id),saved=favoriteIds.includes(id);btn.setAttribute('aria-pressed',String(saved));btn.setAttribute('aria-label',(saved?t.unsave:t.save)+': '+item.name);const span=btn.querySelector('span');if(span)span.textContent=saved?t.unsave:t.save;});}
  function chips(){const result=[],add=(field,text,value)=>result.push({field,text,value});if(state.query)add('query','“'+state.query+'”');if(state.category!=='all')add('category',p.categories.find(c=>c.id===state.category).name);if(state.diet!=='all')add('diet',t[state.diet]);if(state.wineType!=='all')add('wineType',t[state.wineType]);if(state.maxPrice!=null)add('maxPrice',t.maxPrice+' '+V.money(state.maxPrice,p));if(state.priceBasis!=='bottle')add('priceBasis',t.priceBasis+': '+t.glass);if(state.onlyAvailable)add('onlyAvailable',t.availableOnly);if(state.favoritesOnly)add('favoritesOnly',t.favoritesOnly);if(state.sort!=='menu')add('sort',t.sort+': '+t[state.sort==='name'?'nameOrder':state.sort==='price-asc'?'priceAsc':'priceDesc']);state.exclusions.forEach(id=>add('exclusion',t.without+' '+p.allergens.find(a=>a.id===id).name,id));return result;}
  function scrollControls(){const nav=$('.lm-mobile-categories'),left=$('[data-action="previous"]'),right=$('[data-action="next"]');left.disabled=nav.scrollLeft<=1;right.disabled=nav.scrollLeft+nav.clientWidth>=nav.scrollWidth-1;}
  function syncControls(resultCount){
   $$('[data-field]').forEach(input=>{const field=input.dataset.field;if(field==='query')return;if(input.type==='checkbox')input.checked=Boolean(state[field]);else if(input.value!==String(state[field]??''))input.value=state[field]??'';});
   $$('[data-category]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.category===state.category)));$$('[data-diet]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.diet===state.diet)));$$('[data-wine]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.wine===state.wineType)));
   const category=p.categories.find(c=>c.id===state.category),type=category?.type;
   $('.lm-diet').hidden=['wine','drink'].includes(type);$('.lm-wine-types').hidden=type!=='wine';$$('[data-exclusion]').forEach(box=>box.checked=state.exclusions.includes(Number(box.dataset.exclusion)));
   searchLabel.textContent=category?t.searchCategory.replace('{category}',()=>category.name):t.search;
   searchLabel.classList.toggle('lm-sr',!category);
   $('.lm-exclusion-results-hint').hidden=state.exclusions.length===0;
   $('[data-action="clear-search"]').hidden=!state.query;const n=$('[data-exclusion-count]');n.textContent=state.exclusions.length;n.hidden=!state.exclusions.length;
   const active=chips(),el=$('.lm-active-filters');el.hidden=!active.length;el.innerHTML=active.map(x=>`<button data-remove="${C.escape(x.field)}" ${x.value?`data-value="${x.value}"`:''} aria-label="${C.escape(t.remove+': '+x.text)}">${C.escape(x.text)}${V.icon('x')}</button>`).join('')+(active.length?`<button data-action="reset">${C.escape(t.resetFilters)}</button>`:'');
   const filtered=C.select(p,state,{ignoreCategory:true});
   $$('[data-count]').forEach(count=>{count.textContent=count.dataset.count==='all'?filtered.length:filtered.filter(i=>i.category===count.dataset.count).length;});
   const canWiden=Boolean(state.query&&category&&resultCount===0&&filtered.length);
   widenSearch.hidden=!canWiden;
   emptyReset.hidden=canWiden;
   emptyDescription.textContent=canWiden?t.emptyOtherCategories:t.emptyText;
   updateFavorites();scrollControls();
  }
  const availabilityKey=()=>p.items.map(i=>i.id+':'+i.availabilityState).join('|');
  const rebuiltRegion=element=>element?.closest('.lm-sections,.lm-feature-slot,.lm-active-filters,.lm-empty');
  const focusAttributes=['class','data-dish','data-favorite','data-action','data-remove','data-value','data-copy-link'];
  function equivalentControl(active,region){
   const cardId=active.closest('.lm-card')?.id,tagName=active.tagName;
   const scope=()=>cardId?region?.querySelector('#'+cardId):region;
   const signature=focusAttributes.map(attribute=>active.getAttribute(attribute));
   const matches=()=>Array.from(scope()?.querySelectorAll('a,button,input')||[]).filter(control=>
    !control.closest('[hidden],.lm-fallback-details')&&control.tagName===tagName&&
    focusAttributes.every((attribute,index)=>control.getAttribute(attribute)===signature[index]));
   const index=matches().indexOf(active);
   return ()=>matches()[Math.max(index,0)];
  }
  function rememberControl(active,region=rebuiltRegion(active)){
   if(!active)return;
   const replacement=equivalentControl(active,region);
   return ()=>active.isConnected&&!active.closest('[hidden]')?active:replacement();
  }
  function restoreCatalogFocus(resolve){
   const target=resolve?.();
   if(target)target.focus({preventScroll:true});
   else $('[data-action="search-filters"]').focus();
  }
  function preserveRenderFocus(){
   const active=document.activeElement,region=rebuiltRegion(active);
   if(!region||!root.contains(region))return;
   const resolve=rememberControl(active,region);
   return ()=>{if(!active.isConnected||active.closest('[hidden]'))restoreCatalogFocus(resolve);};
  }
  function render(){
   const restore=preserveRenderFocus(),items=C.select(p,state);
   $('.lm-sections').innerHTML=V.sections(items,p,t,options,state);
   $('.lm-empty').hidden=items.length>0;
   $('.lm-results').textContent=items.length+' '+(items.length===1?t.result:t.resultPlural);
   const feature=$('.lm-feature-slot'),markup=root.classList.contains('lm-compact')?'':V.feature(p,t,options);
   if(feature.innerHTML!==markup)feature.innerHTML=markup;
   $('.lm-feature')?.toggleAttribute('hidden',state.category!=='all'||chips().length>0);
   syncControls(items.length);
   imageFallbacks();
   const next=availabilityKey();
   if(next!==displayedAvailability){displayedAvailability=next;refreshOpenDish();}
   restore?.();
   syncTopControl();
  }
  function refreshAvailability(){if(printSnapshot!==null)return;C.select(p,C.defaults());if(availabilityKey()!==displayedAvailability)render();}
  function scheduleAvailability(){clearTimeout(availabilityTimer);availabilityTimer=null;if(!hasSchedules||document.hidden)return;availabilityTimer=setTimeout(()=>{availabilityTimer=null;refreshAvailability();scheduleAvailability();},60000-(Date.now()%60000)+25);}
  function writeUrl(push=false,dish=currentDish){
   const url=C.urlForState(navigationUrl(),state,dish),table=url.searchParams.get('mode')==='table';
   try{
    if(isModule){
     hostLocation=location.href;
     const host=history.state,active=moduleEntry(host);
     const entry={...active,url:url.href,detail:dish?detailEntry:null};
     // Keep the landing's address and its original entry intact.
     if(active?.url!==entry.url||active?.detail?.session!==entry.detail?.session||active?.detail?.id!==entry.detail?.id){
      if(active||url.href!==menuUrl.href){
       const method=push||!active?'pushState':'replaceState';
       const hostIsRecord=Object.prototype.toString.call(host)==='[object Object]';
       if(!hostIsRecord)entry.hostState=host;
       history[method]({...(hostIsRecord?host:{}),[moduleHistoryKey]:entry},'');
      }
     }
    }else{
     history[push?'pushState':'replaceState']({...history.state,lume:true,dish,lumeDetail:dish?detailEntry:null},'',url);
    }
   }catch(_){}
   $$('[data-language]').forEach(link=>{
    const target=new URL(link.getAttribute('href'),url);target.search=table?'mode=table':'';target.hash='';
    link.href=C.urlForState(target,state,dish).href;
   });
   const brand=$('.lm-brand'),brandUrl=new URL(brand.getAttribute('href'),url);
   if(table)brandUrl.searchParams.set('mode','table');else brandUrl.searchParams.delete('mode');
   brand.href=brandUrl.href;
  }
  function cancelSearch(){clearTimeout(searchTimer);searchTimer=null;}
  function readSearch(){return searchInput.value.trim().slice(0,120);}
  function flushSearch(){if(searchTimer!=null){cancelSearch();state.query=readSearch();}}
  function syncSearch(){searchInput.value=state.query;}
  function commit(push=false){flushSearch();render();writeUrl(push);}
  function openPanel(dialog,opener){if(!dialog||dialog.open)return;if(dialog!==dishDialog)panelOpeners.set(dialog,rememberControl(opener||document.activeElement));if(!bodyLocked){priorOverflow=document.body.style.overflow;document.body.style.overflow='hidden';bodyLocked=true;}if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');dialog.querySelector('.lm-close')?.focus();}
  function closePanel(dialog){if(typeof dialog.close==='function')dialog.close();else{dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));}}
  function dismissUnavailableDish(){currentDish=null;detailEntry=null;if(dishDialog.open)closePanel(dishDialog);writeUrl(false,null);announce(t.suspended);}
  function refreshOpenDish(){
   const dialog=$('#lm-dish-dialog');if(!dialog.open||!currentDish)return;
   const item=p.items.find(i=>i.id===currentDish);if(!C.isVisible(item,site)){dismissUnavailableDish();return;}
   const scroll=$('.lm-dish-scroll'),top=scroll.scrollTop,active=document.activeElement,inside=scroll.contains(active),attrs=['data-action','data-favorite','data-dish','data-copy-link'].filter(a=>active?.hasAttribute(a)).map(a=>[a,active.getAttribute(a)]);
   const fallback=scroll.querySelector('.lm-copy-fallback'),copy=fallback&&!fallback.hidden?{value:fallback.querySelector('input').value,start:fallback.querySelector('input').selectionStart,end:fallback.querySelector('input').selectionEnd}:null;
   scroll.innerHTML=V.details(item,p,t,options);updateFavorites();imageFallbacks();
   if(copy){const label=scroll.querySelector('.lm-copy-fallback'),input=label.querySelector('input');label.hidden=false;input.value=copy.value;input.setSelectionRange(copy.start,copy.end);}
   if(inside&&attrs.length){const target=Array.from(scroll.querySelectorAll('button,a,input')).find(el=>attrs.every(([a,v])=>el.getAttribute(a)===v));target?.focus({preventScroll:true});}
   scroll.scrollTop=top;
  }
  function rememberDishView(active=document.activeElement){
   if(!detailEntry||!dishDialog.open)return;
   const focus=dishScroll.contains(active)&&active!==dishScroll?equivalentControl(active,dishScroll):null;
   detailViews.set(detailEntry.id,{top:dishScroll.scrollTop,focus});
  }
  function openDish(id,opener,{push=true,entry=null}={}){
   if(push){
    if(dishDialog.open)rememberDishView(opener);
    else catalogOpener=rememberControl(opener||document.activeElement);
   }
   refreshAvailability();
   const item=p.items.find(i=>i.id===id&&C.isVisible(i,site));
   if(!item){dismissUnavailableDish();return;}
   currentDish=id;
   detailEntry=entry?.session===detailSession?entry:{session:detailSession,id:++detailSequence,pushed:push};
   dishScroll.innerHTML=V.details(item,p,t,options);
   updateFavorites();
   imageFallbacks();
   if(!dishDialog.open)openPanel(dishDialog);
   else dishDialog.querySelector('.lm-close').focus();
   const view=detailViews.get(detailEntry.id);
   dishScroll.scrollTop=view?.top??0;
   view?.focus?.()?.focus({preventScroll:true});
   writeUrl(push,id);
  }
  dishDialog.addEventListener('cancel',()=>rememberDishView());
  $$('dialog').forEach(dialog=>{
   dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom){if(dialog===dishDialog)rememberDishView();closePanel(dialog);}}});
   dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    if(bodyLocked&&!$$('dialog').some(d=>d.open)){document.body.style.overflow=priorOverflow;bodyLocked=false;}
    if(dialog!==dishDialog){
     restoreCatalogFocus(panelOpeners.get(dialog));
     if(dialog===categoryDialog&&scrollAfterCategoryDialog){
      scrollAfterCategoryDialog=false;
      showCategoryResults();
     }
     return;
    }
    if(currentDish){
     const activeEntry=isModule?moduleEntry(history.state)?.detail:history.state?.lumeDetail;
     if(activeEntry?.session===detailSession&&activeEntry.id===detailEntry?.id&&activeEntry.pushed){history.back();return;}
     currentDish=null;
     detailEntry=null;
     writeUrl();
    }
    restoreCatalogFocus(catalogOpener);
   });
  });
  function imageFallbacks(){$$('img').forEach(img=>{if(img.dataset.fallbackBound)return;img.dataset.fallbackBound='true';const fail=()=>{const box=img.closest('.lm-card,.lm-feature');if(box){box.classList.add('lm-image-failed-parent');img.parentElement.classList.add('lm-image-failed');}else img.classList.add('lm-image-failed');};img.addEventListener('error',fail);if(img.complete&&img.naturalWidth===0&&img.currentSrc)fail();});}
  function reset(){cancelSearch();const favorites=favoriteIds;state=C.defaults();state.favorites=favorites;state.badgeLabels={house:t.house,recommended:t.recommended,popular:t.popular};syncSearch();commit(true);}
  root.addEventListener('submit',event=>{if(event.target.matches('.lm-search')){event.preventDefault();cancelSearch();state.query=readSearch();commit();}});
  searchInput.addEventListener('input',()=>{
   cancelSearch();
   searchTimer=setTimeout(()=>commit(),120);
  });
  function showCategoryResults(){
   const bar=categoryBar.getBoundingClientRect();
   if(!bar.height)return;
   const result=$('.lm-sections .lm-section-title')||$('.lm-sections .lm-card')||$('.lm-empty');
   const top=result.getBoundingClientRect().top,margin=Math.ceil(bar.height)+12;
   if(top<margin||top>window.innerHeight-80){
    result.style.scrollMarginTop=margin+'px';
    result.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
   }
  }
  function chooseCategory(id,control){
   C.changeCategory(state,id,p.categories);
   commit(true);
   const mobile=nav.querySelector('[data-category="'+state.category+'"]');
   const isMobile=Boolean(mobile&&categoryBar.getBoundingClientRect().height);
   if(isMobile)showRailButton(mobile);
   if(control.closest('dialog')===categoryDialog){
    if(isMobile){
     panelOpeners.set(categoryDialog,()=>mobile);
     scrollAfterCategoryDialog=true;
    }
    closePanel(categoryDialog);
   }else if(isMobile){
    mobile.focus({preventScroll:true});
    showCategoryResults();
   }
  }
  root.addEventListener('change',event=>{const el=event.target;if(el.dataset.field){const field=el.dataset.field;if(field==='query')return;if(field==='category'){chooseCategory(el.value,el);return;}if(field==='maxPrice')state.maxPrice=el.value===''||!Number.isFinite(Number(el.value))||Number(el.value)<0?null:Number(el.value);else state[field]=el.type==='checkbox'?el.checked:el.value;commit();}else if(el.dataset.exclusion){const id=Number(el.dataset.exclusion);state.exclusions=el.checked?[...new Set([...state.exclusions,id])]:state.exclusions.filter(a=>a!==id);commit();}else if(el.hasAttribute('data-theme-mode'))applyTheme(el.value);});
  root.addEventListener('click',async event=>{const el=event.target.closest('button,a');if(!el||!root.contains(el))return;
   if(el.classList.contains('lm-skip')){event.preventDefault();$('#lm-content').focus();return;}
   if(el.hasAttribute('data-language')&&searchTimer!=null){commit();return;}
   if(el.hasAttribute('data-close')){event.preventDefault();const dialog=el.closest('dialog');if(dialog===dishDialog)rememberDishView();closePanel(dialog);return;}
   if(el.dataset.dish){event.preventDefault();openDish(el.dataset.dish,el);return;}
   if(el.dataset.category){event.preventDefault();chooseCategory(el.dataset.category,el);return;}
   if(el.dataset.diet){state.diet=el.dataset.diet;commit(true);return;}if(el.dataset.wine){state.wineType=el.dataset.wine;commit(true);return;}
   if(el.dataset.favorite){const id=el.dataset.favorite,saved=favoriteIds.includes(id);favoriteIds=saved?favoriteIds.filter(x=>x!==id):[...favoriteIds,id];state.favorites=favoriteIds;setStorage('favorites',JSON.stringify(favoriteIds));if(state.favoritesOnly){render();const replacement=$('[data-favorite="'+id+'"]');(replacement||$('[data-field="favoritesOnly"]')).focus({preventScroll:true});}else updateFavorites();announce(saved?t.favoriteRemoved:t.favoriteSaved);return;}
   if(el.dataset.remove){const f=el.dataset.remove;if(f==='exclusion')state.exclusions=state.exclusions.filter(x=>x!==Number(el.dataset.value));else state[f]=C.defaults()[f];if(f==='query'){cancelSearch();syncSearch();}commit();$('[data-action="search-filters"]').focus({preventScroll:true});return;}
   const action=el.dataset.action;if(!action)return;event.preventDefault();
   if(['info','allergens','categories','exclusions','privacy'].includes(action)){openPanel($('#lm-'+action+'-dialog'),el);return;}
   if(action==='search-filters'){const options=$('#lm-search-options');options.hidden=!options.hidden;el.setAttribute('aria-expanded',String(!options.hidden));return;}
   if(action==='theme'){applyTheme(root.dataset.theme==='dark'?'light':'dark');return;}
   if(action==='clear-search'){cancelSearch();state.query='';syncSearch();commit();searchInput.focus();return;}
   if(action==='widen-search'){
    state.category='all';
    commit(true);
    showRailButton(nav.querySelector('[data-category="all"]'));
    const mobile=Boolean(categoryBar.getBoundingClientRect().height);
    ($('#lm-results-title')||searchInput).focus({preventScroll:mobile});
    if(mobile)showCategoryResults();
    return;
   }
   if(action==='reset'){reset();return;}if(action==='clear-exclusions'){state.exclusions=[];commit();return;}
   if(action==='previous'||action==='next'){const nav=$('.lm-mobile-categories'),delta=Math.max(160,nav.clientWidth*.75)*(action==='next'?1:-1);if(nav.scrollBy)nav.scrollBy({left:delta,behavior:reduced.matches?'auto':'smooth'});else nav.scrollLeft+=delta;scrollControls();return;}
   if(action==='share'){
    const dialog=el.closest('#lm-dish-dialog'),id=el.dataset.id;if(!dialog?.open||currentDish!==id)return;
    const path=site.menuPath+(lang===site.defaultLanguage?'':lang+'/'),shareUrl=new URL(path,site.baseUrl);
    shareUrl.searchParams.set('dish',id);
    const url=shareUrl.href;
    try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(url);if(!dialog.open||currentDish!==id)return;announce(t.copied);dialog.querySelector('[data-action="share"]').innerHTML=V.icon('check')+C.escape(t.copied);dialog.querySelector('.lm-copy-fallback').hidden=true;}
    catch(_){if(!dialog.open||currentDish!==id)return;const label=dialog.querySelector('.lm-copy-fallback'),input=label.querySelector('input');label.hidden=false;input.value=url;input.focus({preventScroll:true});input.select();input.scrollIntoView?.({block:'nearest'});}
    return;
   }
   if(action==='clear-device'){removeStorage('favorites');removeStorage('theme');favoriteIds=[];state.favoritesOnly=false;applyTheme('auto',false);commit();$('[data-device-result]').textContent=t.deviceCleared;return;}
   if(action==='top'){
    $('.lm-brand').focus({preventScroll:true});
    root.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
   }
  });
  const nav=$('.lm-mobile-categories');let drag=null,blockClick=false;
  function showRailButton(button){
   if(!button)return;
   const rail=nav.getBoundingClientRect(),target=button.getBoundingClientRect();
   const left=target.left<rail.left?target.left-rail.left:Math.max(0,target.right-rail.right);
   if(left)nav.scrollLeft+=left;
   scrollControls();
  }
  nav.addEventListener('pointerdown',ev=>{if(ev.pointerType==='touch'||ev.button!==0)return;drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,left:nav.scrollLeft,moved:false};});
  nav.addEventListener('pointermove',ev=>{if(!drag||drag.id!==ev.pointerId)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(!drag.moved&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>8){drag=null;return;}if(Math.abs(dx)>8){drag.moved=true;nav.setPointerCapture?.(ev.pointerId);nav.scrollLeft=drag.left-dx;ev.preventDefault();scrollControls();}});
  const endDrag=()=>{if(drag?.moved){blockClick=true;setTimeout(()=>blockClick=false,0);}drag=null;};nav.addEventListener('pointerup',endDrag);nav.addEventListener('pointercancel',()=>drag=null);nav.addEventListener('click',ev=>{if(blockClick){ev.preventDefault();ev.stopPropagation();blockClick=false;}},true);
  nav.addEventListener('keydown',ev=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
   ev.preventDefault();
   const buttons=Array.from(nav.querySelectorAll('[data-category]')),last=buttons.length-1;
   const active=buttons.indexOf(document.activeElement);
   const index=ev.key==='Home'?0:ev.key==='End'?last:ev.key==='ArrowRight'?Math.min(active+1,last):Math.max(active-1,0);
   const target=buttons[index];
   target.focus({preventScroll:true});
   showRailButton(target);
  });
  nav.addEventListener('scroll',scrollControls,{passive:true});window.addEventListener('resize',scrollControls);
  window.addEventListener('popstate',event=>{
   const previousLocation=hostLocation;
   hostLocation=location.href;
   if(isModule&&previousLocation!==hostLocation&&!moduleEntry(event.state))return;
   const wasInDish=Boolean(currentDish);
   rememberDishView();
   cancelSearch();
   const url=navigationUrl(event.state);
   state=C.stateFromUrl(url,p.categories);
   state.favorites=favoriteIds;
   state.badgeLabels={house:t.house,recommended:t.recommended,popular:t.popular};
   syncSearch();
   const id=url.searchParams.get('dish');
   currentDish=null;
   render();
   if(id&&p.items.some(item=>item.id===id)){
    const entry=isModule?moduleEntry(event.state)?.detail:event.state?.lumeDetail;
    openDish(id,null,{push:false,entry});
    return;
   }
   detailEntry=null;
   if(dishDialog.open)closePanel(dishDialog);
   else if(wasInDish){
    const opener=catalogOpener;
    restoreCatalogFocus(opener);
    if(isModule){
     const restoredUrl=location.href;
     // Chromium can restore the body focus after traversing the landing's anchor.
     requestAnimationFrame(()=>{
      if(location.href===restoredUrl&&!currentDish&&document.activeElement===document.body){
       restoreCatalogFocus(opener);
      }
     });
    }
   }
   writeUrl(false,null);
  });
  window.addEventListener('storage',event=>{if(event.key===key+':theme')applyTheme(event.newValue||'auto',false);if(event.key===key+':favorites'){try{const value=JSON.parse(event.newValue||'[]');favoriteIds=Array.isArray(value)?value.filter(id=>p.items.some(i=>i.id===id)):[];state.favorites=favoriteIds;render();}catch(_){}}});
  const sections=$('.lm-sections');
  let printSnapshot=null;
  window.addEventListener('beforeprint',()=>{
   if(printSnapshot!==null)return;
   const info=$$('.lm-fallback-info').map(details=>[details,details.open]);
   printSnapshot={nodes:Array.from(sections.childNodes),info};
   sections.innerHTML=V.sections(C.staticCatalog(p),p,t,{...options,catalog:true});
   $$('.lm-fallback-details,.lm-fallback-info').forEach(details=>details.open=true);
  });
  window.addEventListener('afterprint',()=>{
   if(printSnapshot===null)return;
   sections.replaceChildren(...printSnapshot.nodes);
   printSnapshot.info.forEach(([details,open])=>details.open=open);
   printSnapshot=null;
   refreshAvailability();
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAvailability();scheduleAvailability();});
  window.addEventListener('pageshow',()=>{refreshAvailability();scheduleAvailability();});
  window.addEventListener('pagehide',()=>{clearTimeout(availabilityTimer);availabilityTimer=null;});
  function syncTopControl(){
   if(isModule){
    const {top,bottom}=root.getBoundingClientRect();
    topButton.hidden=top>-550||bottom<90;
   }else topButton.hidden=window.scrollY<550;
  }
  const scrollTarget=isModule?document:window;
  scrollTarget.addEventListener('scroll',syncTopControl,{passive:true,capture:isModule});
  window.addEventListener('resize',syncTopControl);
  const startUrl=navigationUrl();
  if(startUrl.searchParams.get('mode')==='table'&&site.features.compactQr)root.classList.add('lm-compact');
  root.classList.add('lm-enhanced');
  root.dataset.mounted='true';
  syncSearch();
  render();
  const deep=startUrl.searchParams.get('dish');
  if(deep)openDish(deep,null,{push:false});
  else writeUrl();
  scheduleAvailability();
  return {getState:()=>({...state,exclusions:[...state.exclusions],favorites:[...favoriteIds]}),getPrepared:()=>p,refresh:()=>{render();scheduleAvailability();},setTheme:applyTheme};
 }
 window.LumeMenu={mount};const root=document.getElementById('lume-menu'),data=root?.nextElementSibling;if(data?.matches('script[data-lume-payload]')){try{window.LumeMenuInstance=mount(root,JSON.parse(data.textContent));}catch(err){console.error('Menù disponibile in modalità statica.',err);}}
})();
