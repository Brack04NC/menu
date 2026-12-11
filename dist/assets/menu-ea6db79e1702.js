'use strict';
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LumeMenuCore=factory();})(typeof window==='object'?window:globalThis,function(){
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localize=(v,lang='it')=>typeof v==='string'?v:(v?.[lang]??v?.it??'');
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function aliasGroups(aliases,lang='it'){
    const groups=Array.isArray(aliases)?[[null,aliases]]:(lang==='en'?['en','it']:['it','en']).map(code=>[code,aliases?.[code]]);
    return groups.flatMap(([language,values])=>{
      const terms=[],seen=new Set();
      for(const value of Array.isArray(values)?values:[]){
        if(typeof value!=='string')continue;
        const key=normalize(value);
        if(key&&!seen.has(key)){seen.add(key);terms.push(value.trim());}
      }
      return terms.length?[{lang:language,terms}]:[];
    });
  }
  const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const hexColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
  const textContrast=4.5;
  function luminance(color){
    const weights=[0.2126,0.7152,0.0722];
    return weights.reduce((sum,weight,index)=>{
      const channel=parseInt(color.slice(1+index*2,3+index*2),16)/255;
      const linear=channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
      return sum+weight*linear;
    },0);
  }
  function contrast(first,second){
    const a=luminance(first)+0.05,b=luminance(second)+0.05;
    return Math.max(a,b)/Math.min(a,b);
  }
  function validate(site,menu){
    const errors=[];
    const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
    const list=value=>Array.isArray(value)?value:[];
    const need=(ok,path,message)=>{if(!ok)errors.push(path+': '+message);};
    if(!object(site)||!object(menu)){
      need(object(site),'site','oggetto richiesto');
      need(object(menu),'menu','oggetto richiesto');
      return errors;
    }
    const languages=list(site.languages).filter(lang=>lang==='it'||lang==='en');
    function localized(value,path){
      for(const lang of languages){
        need(object(value)&&typeof value[lang]==='string'&&value[lang].trim(),path+'.'+lang,'traduzione '+lang+' mancante');
      }
    }
    function ingredients(value,path){
      need(Array.isArray(value),path,'elenco di ingredienti richiesto');
      list(value).forEach((ingredient,index)=>localized(ingredient,path+'['+index+']'));
    }
    function aliasList(value,path){
      need(Array.isArray(value)&&value.every(term=>typeof term==='string'&&normalize(term)),path,'usa un elenco di nomi alternativi non vuoti');
    }
    function checkAliases(value,path){
      if(value==null)return;
      if(Array.isArray(value)){aliasList(value,path);return;}
      if(!object(value)){need(false,path,'usa un oggetto con gli elenchi it ed en');return;}
      for(const [lang,terms] of Object.entries(value)){
        if(lang==='it'||lang==='en')aliasList(terms,path+'.'+lang);
        else need(false,path+'.'+lang,'lingue consentite it, en');
      }
    }
    const amount=(value,path)=>need(typeof value==='number'&&Number.isFinite(value)&&value>=0&&Math.abs(value*100-Math.round(value*100))<1e-6,path,'prezzo non valido (usa un numero, es. 12.50)');
    function asset(value,path,pattern){
      if(value!=null)need(typeof value==='string'&&pattern.test(value)&&!value.includes('..'),path,'percorso immagine non valido');
    }
    function https(value,path){
      if(value==null)return;
      try{need(typeof value==='string'&&value.trim()&&new URL(value,site.baseUrl).protocol==='https:',path,'URL HTTPS richiesto');}
      catch(_){need(false,path,'URL non valido');}
    }

    need(site.schemaVersion===2,'site.schemaVersion','deve essere 2');
    need(menu.schemaVersion===2,'menu.schemaVersion','deve essere 2');
    need(languages.length>0&&languages.length===list(site.languages).length&&new Set(languages).size===languages.length,'site.languages','lingue consentite: it, en');
    need(languages.includes(site.defaultLanguage),'site.defaultLanguage','lingua predefinita non abilitata');
    const restaurant=site.restaurant;
    need(object(restaurant),'site.restaurant','oggetto richiesto');
    need(typeof restaurant?.name==='string'&&restaurant.name.trim(),'site.restaurant.name','nome ristorante mancante');
    try{
      need(typeof restaurant?.timezone==='string'&&restaurant.timezone.trim(),'site.restaurant.timezone','fuso orario richiesto');
      new Intl.DateTimeFormat('en',{timeZone:restaurant?.timezone});
    }catch(_){need(false,'site.restaurant.timezone','fuso orario non valido');}
    try{
      const url=new URL(site.baseUrl);
      need(url.protocol==='https:'&&url.origin===site.baseUrl.replace(/\/$/,''),'site.baseUrl','baseUrl deve essere un dominio HTTPS senza percorso');
    }catch(_){need(false,'site.baseUrl','baseUrl non valido');}
    need(typeof site.menuPath==='string'&&/^\/(?:[a-zA-Z0-9_-]+\/)+$/.test(site.menuPath),'site.menuPath','usa un percorso come /menu/');
    if(own(site,'assetScope'))need(['root','menu'].includes(site.assetScope),'site.assetScope','usa root o menu');
    need(validDate(site.updatedAt),'site.updatedAt','updatedAt deve essere una data valida YYYY-MM-DD');
    need(typeof site.isDemo==='boolean','site.isDemo','isDemo deve essere true o false');
    need(site.isDemo!==false||site.contentReviewed===true,'site.contentReviewed','per un locale reale imposta contentReviewed:true dopo la verifica');
    need(typeof site.seo?.indexable==='boolean','site.seo.indexable','usa true o false');
    need(!(site.isDemo&&site.seo?.indexable===true),'site.seo.indexable','la demo non può essere indicizzabile: imposta seo.indexable:false');
    for(const field of ['tagline','location','description','hours','closed'])localized(restaurant?.[field],'site.restaurant.'+field);
    amount(restaurant?.coverCharge,'site.restaurant.coverCharge');
    const currency=restaurant?.currency;
    if(typeof currency==='string'&&/^[A-Z]{3}$/.test(currency)){
      try{new Intl.NumberFormat('it',{style:'currency',currency});}catch(_){need(false,'site.restaurant.currency','valuta non supportata');}
    }else need(false,'site.restaurant.currency','valuta non valida');
    for(const field of ['landingUrl','reservationUrl','mapsUrl'])https(restaurant?.[field],'site.restaurant.'+field);
    if(restaurant?.phone!=null)need(typeof restaurant.phone==='string'&&/^\+?[0-9 ()-]{5,25}$/.test(restaurant.phone),'site.restaurant.phone','telefono non valido');
    if(restaurant?.email!=null)need(typeof restaurant.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(restaurant.email),'site.restaurant.email','email non valida');
    asset(restaurant?.logo,'site.restaurant.logo',/^assets\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/);
    for(const field of ['title','description'])localized(site.seo?.[field],'site.seo.'+field);
    for(const field of ['intro','subtitle','sideNote','ending','endingSub'])localized(site.editorial?.[field],'site.editorial.'+field);
    localized(site.privacy?.notice,'site.privacy.notice');
    https(site.privacy?.policyUrl,'site.privacy.policyUrl');
    for(const theme of ['light','dark']){
      const colors=site.branding?.[theme]||{};
      const path='site.branding.'+theme;
      for(const key of ['paper','surface','ink','muted','accent','line','soft']){
        need(hexColor(colors[key]),path+'.'+key,'colore hex richiesto');
      }
      for(const foreground of ['ink','muted','accent']){
        for(const background of ['paper','surface','soft']){
          if(!hexColor(colors[foreground])||!hexColor(colors[background]))continue;
          const ratio=contrast(colors[foreground],colors[background]);
          need(ratio>=textContrast,path+'.'+foreground,`contrasto ${ratio.toFixed(2)}:1 su ${background}. Serve almeno 4.5:1 per il testo.`);
        }
      }
    }
    need(['serif','sans'].includes(site.branding?.typography),'site.branding.typography','usa serif o sans');
    need(object(site.features),'site.features','oggetto richiesto');
    if(object(site.features)){
      for(const key of ['featured','favorites','print','showUnavailable','compactQr']){
        if(own(site.features,key))need(typeof site.features[key]==='boolean','site.features.'+key,'usa true o false');
      }
    }

    const categories=list(menu.categories),allergenList=list(menu.allergens),items=list(menu.items),fixed=list(menu.fixedMenus);
    need(categories.length>0,'menu.categories','elenco di categorie richiesto');
    need(items.length>0,'menu.items','elenco di voci richiesto');
    need(Array.isArray(menu.fixedMenus),'menu.fixedMenus','elenco richiesto, anche se vuoto');
    const categoryIds=new Set(),itemIds=new Set(),allergyIds=new Set();
    function id(value,path,set){
      need(typeof value==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),path,'identificativo non valido');
      need(!set.has(value),path,'identificativo duplicato '+value);
      set.add(value);
    }
    categories.forEach((category,index)=>{
      const path='menu.categories['+index+']';
      if(!object(category)){need(false,path,'categoria non valida');return;}
      id(category.id,path+'.id',categoryIds);
      need(['food','wine','drink','fixed'].includes(category.type),path+'.type','tipo categoria non valido');
      localized(category.name,path+'.name');
      localized(category.subtitle,path+'.subtitle');
      need(['cards','list'].includes(category.layout),path+'.layout','layout categoria non valido');
    });
    allergenList.forEach((allergen,index)=>{
      const path='menu.allergens['+index+']';
      if(!object(allergen)){need(false,path,'allergene non valido');return;}
      need(Number.isInteger(allergen.id)&&allergen.id>=1&&allergen.id<=14&&!allergyIds.has(allergen.id),path+'.id','identificativo allergene non valido o duplicato');
      allergyIds.add(allergen.id);
      localized(allergen.name,path+'.name');
      localized(allergen.description,path+'.description');
    });
    need(allergyIds.size===14,'menu.allergens','la legenda deve comprendere i 14 gruppi di allergeni');
    function allergy(entry,path){
      need(entry.allergensStatus==='verified',path+'.allergensStatus','allergeni da verificare');
      need(Array.isArray(entry.allergens),path+'.allergens','elenco allergeni mancante');
      if(Array.isArray(entry.allergens)){
        need(entry.allergens.every(value=>Number.isInteger(value)&&allergyIds.has(value)),path+'.allergens','identificativo allergene sconosciuto o formato errato');
        need(new Set(entry.allergens).size===entry.allergens.length,path+'.allergens','allergeni duplicati');
      }
    }
    function checkSchedule(value,path){
      if(value==null)return;
      if(!object(value)){need(false,path,'calendario non valido');return;}
      if(value.days!=null)need(Array.isArray(value.days)&&value.days.length>0&&value.days.every(day=>Number.isInteger(day)&&day>=1&&day<=7),path+'.days','giorni da 1 (lunedì) a 7');
      for(const key of ['from','until']){
        if(value[key]!=null)need(validDate(value[key]),path+'.'+key,'data non valida');
      }
      if(validDate(value.from)&&validDate(value.until))need(value.from<=value.until,path+'.until','intervallo di date invertito');
      if(value.times!=null){
        need(Array.isArray(value.times)&&value.times.length>0,path+'.times','elenco di fasce orarie richiesto');
        const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
        list(value.times).forEach((time,index)=>{
          const timePath=path+'.times['+index+']';
          if(!object(time)){need(false,timePath,'fascia oraria non valida');return;}
          need(typeof time.start==='string'&&clock.test(time.start),timePath+'.start','orario iniziale non valido');
          need(typeof time.end==='string'&&clock.test(time.end)&&time.start!==time.end,timePath+'.end','orario finale non valido');
        });
      }
    }
    function common(entry,path){
      localized(entry.name,path+'.name');
      localized(entry.description,path+'.description');
      checkAliases(entry.aliases,path+'.aliases');
      amount(entry.price,path+'.price');
      need(['available','sold-out','suspended','seasonal'].includes(entry.status),path+'.status','stato non valido');
      checkSchedule(entry.schedule,path+'.schedule');
      if(entry.minPeople!=null)need(Number.isInteger(entry.minPeople)&&entry.minPeople>0,path+'.minPeople','minimo persone non valido');
      if(entry.reservationRequired!=null)need(typeof entry.reservationRequired==='boolean',path+'.reservationRequired','prenotazione non valida');
      if(entry.audience!=null)need(['all','children'].includes(entry.audience),path+'.audience','destinatari non validi');
      if(entry.diet!=null)need(['vegetarian','vegan'].includes(entry.diet),path+'.diet','preferenza alimentare non valida');
      if(entry.badges!=null)need(Array.isArray(entry.badges)&&entry.badges.every(badge=>['house','recommended','popular'].includes(badge)),path+'.badges','badge sconosciuto');
    }
    const byId=new Map(items.filter(object).map(item=>[item.id,item]));
    items.forEach((entry,index)=>{
      const path='menu.items['+index+']';
      if(!object(entry)){need(false,path,'voce non valida');return;}
      id(entry.id,path+'.id',itemIds);
      common(entry,path);
      const category=categories.find(category=>category?.id===entry.category);
      need(Boolean(category)&&category.type===entry.kind&&category.type!=='fixed',path+'.category','categoria o tipo non valido');
      allergy(entry,path);
      ingredients(entry.ingredients,path+'.ingredients');
      asset(entry.image,path+'.image',/^assets\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.webp$/);
      need(['portion','bottle','person','100g','kg'].includes(entry.priceUnit),path+'.priceUnit','unità prezzo non valida');
      if(entry.glassPrice!=null)amount(entry.glassPrice,path+'.glassPrice');
      if(entry.glassVolume!=null)need(typeof entry.glassVolume==='string'&&entry.glassVolume.trim(),path+'.glassVolume','usa un formato testuale o null');
      if(entry.kind==='wine'){
        need(['red','white','sparkling','rose'].includes(entry.wineType),path+'.wineType','tipo vino non valido');
        localized(entry.producer,path+'.producer');
        need(typeof entry.volume==='string'&&entry.volume.trim(),path+'.volume','formato bottiglia mancante');
        if(entry.pairing!=null)localized(entry.pairing,path+'.pairing');
      }
      if(entry.pairingIds!=null){
        need(Array.isArray(entry.pairingIds),path+'.pairingIds','elenco di abbinamenti richiesto');
        list(entry.pairingIds).forEach((ref,refIndex)=>need(typeof ref==='string'&&byId.has(ref),path+'.pairingIds['+refIndex+']','abbinamento inesistente o non valido'));
      }
      for(const key of ['variants','supplements']){
        const options=entry[key];
        if(options==null)continue;
        const optionPath=path+'.'+key,optionIds=new Set();
        need(Array.isArray(options),optionPath,'elenco richiesto');
        list(options).forEach((option,optionIndex)=>{
          const path=optionPath+'['+optionIndex+']';
          if(!object(option)){need(false,path,'opzione non valida');return;}
          id(option.id,path+'.id',optionIds);
          localized(option.label,path+'.label');
          amount(option.price,path+'.price');
          allergy(option,path);
          if(option.ingredients!=null)ingredients(option.ingredients,path+'.ingredients');
        });
      }
    });
    fixed.forEach((entry,index)=>{
      const path='menu.fixedMenus['+index+']';
      if(!object(entry)){need(false,path,'menù fisso non valido');return;}
      id(entry.id,path+'.id',itemIds);
      common(entry,path);
      localized(entry.availability,path+'.availability');
      localized(entry.conditions,path+'.conditions');
      need(entry.allergensStatus==='verified',path+'.allergensStatus','stato allergeni da verificare');
      need(Array.isArray(entry.courses)&&entry.courses.length>0,path+'.courses','portate mancanti');
      list(entry.courses).forEach((course,courseIndex)=>{
        const path='menu.fixedMenus['+index+'].courses['+courseIndex+']';
        if(!object(course)){need(false,path,'portata non valida');return;}
        localized(course.label,path+'.label');
        need(['all','choice'].includes(course.mode),path+'.mode','modalità portata non valida');
        const refs=list(course.itemIds),unique=new Set(refs);
        need(refs.length>0,path+'.itemIds','riferimenti alle portate mancanti');
        refs.forEach((ref,refIndex)=>need(byId.get(ref)?.kind==='food',path+'.itemIds['+refIndex+']','riferimento portata mancante o non alimentare'));
        need(unique.size===refs.length,path+'.itemIds','piatti duplicati nella stessa portata');
        if(course.mode==='choice')need(Number.isInteger(course.choose)&&course.choose>0&&course.choose<=unique.size,path+'.choose','numero di scelte non valido');
      });
      need(Array.isArray(entry.inclusions),path+'.inclusions','inclusioni mancanti');
      list(entry.inclusions).forEach((inclusion,inclusionIndex)=>{
        const path='menu.fixedMenus['+index+'].inclusions['+inclusionIndex+']';
        if(!object(inclusion)){need(false,path,'inclusione non valida');return;}
        localized(inclusion.name,path+'.name');
        localized(inclusion.description,path+'.description');
        if(own(inclusion,'nonFood'))need(typeof inclusion.nonFood==='boolean',path+'.nonFood','usa true o false');
        if(inclusion.nonFood===true){
          for(const field of ['ingredients','allergens']){
            const value=inclusion[field];
            need(value==null||(Array.isArray(value)&&value.length===0),path+'.'+field,'un servizio non può contenere dati alimentari');
          }
          return;
        }
        allergy(inclusion,path);
        ingredients(inclusion.ingredients,path+'.ingredients');
      });
      if(entry.extraAllergens!=null)need(Array.isArray(entry.extraAllergens)&&entry.extraAllergens.every(value=>Number.isInteger(value)&&allergyIds.has(value)),path+'.extraAllergens','allergeni extra non validi');
    });
    if(fixed.length)need(categories.some(category=>category?.type==='fixed'),'menu.categories','categoria menù fissi mancante');
    if(site.features?.featured){
      need(byId.has(site.featured?.id),'site.featured.id','piatto in evidenza inesistente');
      localized(site.featured?.title,'site.featured.title');
      localized(site.featured?.caption,'site.featured.caption');
    }
    return errors;
  }
  function localParts(date,timezone){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',weekday:'short',hourCycle:'h23'}).formatToParts(date);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,day:{Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6,Sun:7}[p.weekday],minutes:Number(p.hour)*60+Number(p.minute)};}
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  function inSchedule(schedule,date=new Date(),timezone='Europe/Rome'){
    if(!schedule)return true;const p=localParts(date,timezone);
    const dayAllowed=(day,dayDate)=>!((schedule.from&&dayDate<schedule.from)||(schedule.until&&dayDate>schedule.until))&&(!schedule.days||schedule.days.includes(day));
    if(!schedule.times)return dayAllowed(p.day,p.date);
    return schedule.times.some(t=>{const a=minutes(t.start),b=minutes(t.end);if(a<b)return dayAllowed(p.day,p.date)&&p.minutes>=a&&p.minutes<b;
      if(p.minutes>=a)return dayAllowed(p.day,p.date);
      const yesterday=new Date(p.date+'T12:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);return p.minutes<b&&dayAllowed(p.day===1?7:p.day-1,yesterday.toISOString().slice(0,10));});
  }
  function availability(entry,date,timezone){
    if(entry.status==='suspended'||entry.status==='sold-out')return entry.status;
    if(!inSchedule(entry.schedule,date,timezone))return entry.status==='seasonal'?'seasonal':'scheduled';
    return 'available';
  }
  function fixedAvailability(courses,state,courseState){
    if(state!=='available')return state;
    const missing=courses.some(course=>{
      const available=course.items.filter(item=>courseState(item)==='available').length;
      return available<(course.mode==='choice'?course.choose:course.items.length);
    });
    return missing?'unavailable':'available';
  }
  function declaredAvailability(entry){
    return entry.status==='suspended'||entry.status==='sold-out'?entry.status:'available';
  }
  function scheduleDisplay(schedule,lang){
    if(!schedule)return null;
    const locale=lang==='it'?'it-IT':'en-GB';
    // 1 January 2024 is a Monday, matching the schedule's weekday numbering.
    const weekday=new Intl.DateTimeFormat(locale,{weekday:'long',timeZone:'UTC'});
    const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'});
    return {
      days:[...new Set(schedule.days||[])].sort((a,b)=>a-b).map(day=>weekday.format(new Date(Date.UTC(2024,0,day)))).join(', '),
      from:schedule.from?date.format(new Date(schedule.from+'T12:00:00Z')):'',
      until:schedule.until?date.format(new Date(schedule.until+'T12:00:00Z')):'',
      times:(schedule.times||[]).map(time=>time.start+'–'+time.end).join(', ')
    };
  }
  function isVisible(item,site){return Boolean(item)&&item.availabilityState!=='suspended'&&(site.features.showUnavailable||item.availabilityState==='available');}
  function localizeMeasure(value,lang){
    if(typeof value!=='string')return value;
    // Keep custom formats intact. Change the separator only for a simple decimal followed by a unit.
    return value.replace(/^(\s*\d+)[.,](\d+(?=\s*(?:%|ml|cl|dl|l|fl\s*oz)\s*$))/i,(_,integer,fraction)=>
      integer+(lang==='it'?',':'.')+fraction
    );
  }
  function prepare(site,menu,lang='it',date=new Date()){
    const categories=menu.categories.map(category=>({...category,name:localize(category.name,lang),subtitle:localize(category.subtitle,lang)}));
    const allergens=menu.allergens.map(allergen=>({...allergen,name:localize(allergen.name,lang),description:localize(allergen.description,lang)}));
    const options=values=>(values||[]).map(option=>({...option,label:localize(option.label,lang),ingredients:(option.ingredients||[]).map(value=>localize(value,lang))}));
    const availabilityAt=item=>availability(item,date,site.restaurant.timezone);
    const items=menu.items.map(item=>{
      const variants=options(item.variants),supplements=options(item.supplements);
      return {
        ...item,
        name:localize(item.name,lang),
        description:localize(item.description,lang),
        ingredients:item.ingredients.map(value=>localize(value,lang)),
        note:localize(item.note,lang),
        badge:localize(item.badge,lang),
        producer:localize(item.producer,lang),
        pairing:localize(item.pairing,lang),
        ...(item.kind==='wine'?{
          volume:localizeMeasure(item.volume,lang),
          glassVolume:localizeMeasure(item.glassVolume,lang),
          alcohol:localizeMeasure(item.alcohol,lang)
        }:{}),
        variants,
        supplements,
        allergens:[...new Set([...item.allergens,...[...variants,...supplements].flatMap(option=>option.allergens)])].sort((a,b)=>a-b),
        scheduleDisplay:scheduleDisplay(item.schedule,lang),
        availabilityState:availabilityAt(item)
      };
    });
    const byId=new Map(items.map(item=>[item.id,item]));
    const fixedCategory=categories.find(category=>category.type==='fixed');
    const fixed=menu.fixedMenus.map(menu=>{
      const courses=menu.courses.map(course=>({...course,label:localize(course.label,lang),items:course.itemIds.map(id=>byId.get(id))}));
      const inclusions=menu.inclusions.map(inclusion=>({
        ...inclusion,
        name:localize(inclusion.name,lang),
        description:localize(inclusion.description,lang),
        ingredients:(inclusion.ingredients||[]).map(value=>localize(value,lang)),
        allergens:inclusion.allergens||[]
      }));
      const all=courses.flatMap(course=>course.items);
      return {
        ...menu,
        kind:'fixed',
        category:fixedCategory?.id,
        name:localize(menu.name,lang),
        description:localize(menu.description,lang),
        availability:localize(menu.availability,lang),
        conditions:localize(menu.conditions,lang),
        priceUnit:'person',
        courses,
        inclusions,
        ingredients:[...new Set([...all.flatMap(item=>item.ingredients),...inclusions.flatMap(inclusion=>inclusion.ingredients)])],
        allergens:[...new Set([...all.flatMap(item=>item.allergens),...inclusions.flatMap(inclusion=>inclusion.allergens),...(menu.extraAllergens||[])])].sort((a,b)=>a-b),
        courseCount:courses.reduce((count,course)=>count+(course.mode==='choice'?course.choose:course.items.length),0),
        scheduleDisplay:scheduleDisplay(menu.schedule,lang),
        availabilityState:fixedAvailability(courses,availabilityAt(menu),item=>item.availabilityState)
      };
    });
    return {site,categories,allergens,items:[...items,...fixed],lang};
  }
  function staticCatalog(prepared){
    const entries=new Map(prepared.items.filter(item=>item.kind!=='fixed').map(item=>[item.id,{...item,availabilityState:declaredAvailability(item)}]));
    return prepared.items.filter(item=>item.status!=='suspended').map(item=>{
      if(item.kind!=='fixed')return entries.get(item.id);
      const courses=item.courses.map(course=>({...course,items:course.items.map(dish=>entries.get(dish.id))}));
      return {...item,courses,availabilityState:fixedAvailability(courses,declaredAvailability(item),dish=>dish.availabilityState)};
    });
  }
  function effectivePrice(item,basis='bottle'){if(item.kind==='wine'&&basis==='glass')return item.glassPrice??null;const options=(item.variants||[]).map(x=>x.price);return Math.min(item.price,...options);}
  function editDistance(a,b){if(Math.abs(a.length-b.length)>1)return 2;let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=row;}return prev[b.length];}
  function searchMatch(item,query,categories,allergens,badgeLabels={}){
    const tokens=normalize(query).split(/\s+/).filter(Boolean);if(!tokens.length)return {matched:true,score:0,field:null,fuzzy:false};
    const fields=[
      ['name',normalize(item.name),100],
      ['aliases',normalize(aliasGroups(item.aliases).flatMap(group=>group.terms).join(' ')),80],
      ['ingredients',normalize((item.ingredients||[]).join(' ')),60],
      ['description',normalize([item.description,categories.find(c=>c?.id===item.category)?.name,item.region,item.grapes,item.vintage,item.producer,item.note,item.badge,item.availability,item.conditions,...(item.badges||[]).map(x=>badgeLabels[x]),...item.allergens.map(id=>allergens.find(a=>a.id===id)?.name),...(item.courses||[]).flatMap(c=>c.items.map(i=>i.name)),...(item.inclusions||[]).map(x=>x.name)].join(' ')),25],
      ['pairing',normalize(item.pairing),10]
    ];
    let score=0,field=null,fuzzy=false;
    for(const token of tokens){
      const found=fields.find(([,value])=>value.includes(token));
      if(found){const [key,,weight]=found;score+=weight;if(key==='aliases'||field===null)field=key;continue;}
      const similar=token.length>=5&&fields.slice(0,2).find(([,value])=>value.split(' ').some(word=>editDistance(token,word)===1));
      if(!similar)return {matched:false,score:0,field:null,fuzzy:false};
      const key=similar[0];score+=key==='name'?15:12;if(key==='aliases'||field===null)field=key;fuzzy=true;
    }
    return {matched:true,score,field,fuzzy};
  }
  function select(prepared,state,{ignoreCategory=false,date=new Date()}={}){
    const matches=[];
    const availabilityAt=item=>availability(item,date,prepared.site.restaurant.timezone);
    for(const item of prepared.items){
      const state=availabilityAt(item);
      item.availabilityState=item.kind==='fixed'?fixedAvailability(item.courses,state,availabilityAt):state;
    }
    for(const item of prepared.items){
      if(!isVisible(item,prepared.site))continue;
      if(!ignoreCategory&&state.category!=='all'&&item.category!==state.category)continue;
      if(state.diet==='vegetarian'&&!['vegetarian','vegan'].includes(item.diet))continue;
      if(state.diet==='vegan'&&item.diet!=='vegan')continue;
      if((state.exclusions||[]).length&&(item.allergensStatus!=='verified'||item.allergens.some(a=>state.exclusions.includes(a))))continue;
      if(state.wineType!=='all'&&item.kind==='wine'&&item.wineType!==state.wineType)continue;
      if(state.onlyAvailable&&item.availabilityState!=='available')continue;
      if(state.favoritesOnly&&!(state.favorites||[]).includes(item.id))continue;
      const p=effectivePrice(item,state.priceBasis);if(state.maxPrice!=null&&(p==null||p>state.maxPrice))continue;
      const result=searchMatch(item,state.query,prepared.categories,prepared.allergens,state.badgeLabels);if(!result.matched)continue;matches.push({...item,searchResult:result,comparisonPrice:p});
    }
    if(state.sort==='price-asc')matches.sort((a,b)=>(a.comparisonPrice??Infinity)-(b.comparisonPrice??Infinity));else if(state.sort==='price-desc')matches.sort((a,b)=>(b.comparisonPrice??-Infinity)-(a.comparisonPrice??-Infinity));else if(state.sort==='name')matches.sort((a,b)=>a.name.localeCompare(b.name,prepared.lang));else if(state.query.trim())matches.sort((a,b)=>b.searchResult.score-a.searchResult.score);return matches;
  }
  const defaults=()=>({category:'all',diet:'all',exclusions:[],wineType:'all',query:'',maxPrice:null,sort:'menu',priceBasis:'bottle',onlyAvailable:false,favoritesOnly:false,favorites:[],badgeLabels:{}});
  function changeCategory(state,id,categories){state.category=id;state.wineType='all';if(['wine','drink'].includes(categories.find(c=>c?.id===id)?.type))state.diet='all';return state;}
  // The fragment preserves filter state without including food exclusions or text in HTTP requests.
  const filterFragment='#lume?';
  function privateFilters(url){
    return url.hash.startsWith(filterFragment)?new URLSearchParams(url.hash.slice(filterFragment.length)):null;
  }
  function stateFromUrl(url,categories){
    const state=defaults(),target=new URL(url,'https://example.test'),params=target.searchParams;
    const filters=privateFilters(target)||params; // Accept old links that used query parameters.
    const category=categories.find(item=>item.id===params.get('category'));
    if(category)state.category=category.id;
    state.query=(filters.get('q')||'').slice(0,120);
    if(!['wine','drink'].includes(category?.type)&&['vegetarian','vegan'].includes(params.get('diet')))state.diet=params.get('diet');
    if(['red','white','sparkling','rose'].includes(params.get('wine')))state.wineType=params.get('wine');
    if(params.get('basis')==='glass')state.priceBasis='glass';
    const max=params.get('max');
    if(max!==null&&max!==''&&Number.isFinite(Number(max))&&Number(max)>=0)state.maxPrice=Number(max);
    if(['price-asc','price-desc','name'].includes(params.get('sort')))state.sort=params.get('sort');
    const exclusions=(filters.get('exclude')||'').split(',').filter(Boolean).map(Number);
    state.exclusions=[...new Set(exclusions.filter(id=>Number.isInteger(id)&&id>=1&&id<=14))];
    state.onlyAvailable=params.get('available')==='1';
    state.favoritesOnly=params.get('favorites')==='1';
    return state;
  }
  function urlForState(url,state,dishId=null){
    const target=new URL(url,'https://example.test'),params=target.searchParams;
    for(const key of ['category','q','diet','wine','basis','max','sort','exclude','available','favorites','dish'])params.delete(key);
    if(state.category!=='all')params.set('category',state.category);
    if(state.diet!=='all')params.set('diet',state.diet);
    if(state.wineType!=='all')params.set('wine',state.wineType);
    if(state.priceBasis==='glass')params.set('basis','glass');
    if(state.maxPrice!=null)params.set('max',String(state.maxPrice));
    if(state.sort!=='menu')params.set('sort',state.sort);
    if(state.onlyAvailable)params.set('available','1');
    if(state.favoritesOnly)params.set('favorites','1');
    if(dishId)params.set('dish',dishId);

    const current=privateFilters(target);
    const anchor=current?(current.get('anchor')||''):target.hash.slice(1);
    const filters=new URLSearchParams();
    if(state.query)filters.set('q',state.query);
    if(state.exclusions.length)filters.set('exclude',state.exclusions.join(','));
    if(filters.size){
      if(anchor)filters.set('anchor',anchor);
      target.hash=filterFragment+filters.toString();
    }else target.hash=anchor;
    return target;
  }
  return {escape,localize,normalize,aliasGroups,validate,prepare,availability,isVisible,inSchedule,localParts,effectivePrice,searchMatch,select,staticCatalog,defaults,changeCategory,stateFromUrl,urlForState,validDate};
});

;
'use strict';
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));else root.LumeMenuView=factory(root.LumeMenuCore);})(typeof window==='object'?window:globalThis,function(C){
 const e=C.escape;
 const paths={spark:'<path d="M12 2v20M2 12h20M5 5l14 14m0-14L5 19"/>',filter:'<path d="M3 5h18l-7 8v5l-4 2v-7Z"/>',search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',leaf:'<path d="M20 3C9 3 3 8 5 15c2 7 13 5 15-12ZM5 20l10-10"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',sliders:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',moon:'<path d="M20.6 13.3A9 9 0 0 1 10.7 3.4a9 9 0 1 0 9.9 9.9Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',heart:'<path d="M20 5c-3-3-6-1-8 1C10 4 7 2 4 5c-5 5 3 11 8 15 5-4 13-10 8-15Z"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',wine:'<path d="M8 3h8l1 6c0 6-10 6-10 0l1-6ZM12 14v7M8 21h8M7 8h10"/>',star:'<path d="m12 3 3 6 6 1-4.5 4.5 1 6.5L12 18l-5.5 3 1-6.5L3 10l6-1 3-6Z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m5 12 4 4L19 6"/>',up:'<path d="m5 15 7-7 7 7"/>',share:'<path d="M12 16V3m-5 5 5-5 5 5M5 12v8h14v-8"/>',print:'<path d="M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7z"/>',fork:'<path d="M5 3v6c0 4 6 4 6 0V3M8 3v18M19 3c-4 4-4 8 0 9v9M19 3v9"/>'};
 const icon=name=>'<svg class="lm-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(paths[name]||paths.fork)+'</svg>';
 function money(n,p){return new Intl.NumberFormat(p.lang==='it'?'it-IT':'en-GB',{style:'currency',currency:p.site.restaurant.currency,minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}).format(n);}
 const asset=(file,opt)=>e((opt.assetPrefix||'')+file.replace(/^assets\//,opt.assetDirectory||'assets/'));
 const imageSizes={
  card:'(max-width: 620px) 32vw, 400px',
  feature:'(max-width: 620px) 90vw, 500px',
  detail:'(max-width: 682px) calc(100vw - 32px), 650px'
 };
 function image(i,opt,variant='card'){
  if(!i.image)return '';
  const stem=i.image.replace(/\.webp$/,'');
  const source=width=>asset(stem+'-'+width+'.webp',opt);
  return `<img src="${source(480)}" srcset="${source(480)} 480w, ${source(960)} 960w, ${source(1536)} 1536w" sizes="${imageSizes[variant]}" alt="${e(i.name)}" width="1536" height="1024" ${variant==='feature'?'fetchpriority="high"':'loading="lazy"'} decoding="async">`;
 }
 function badges(i,t){return '<div class="lm-badges">'+(i.badges||[]).map(b=>`<span class="lm-badge lm-badge-${e(b)}">${icon(b==='house'?'star':b==='popular'?'heart':'check')}${e(t[b])}</span>`).join('')+(i.diet?`<span class="lm-badge">${icon('leaf')}${e(t[i.diet])}</span>`:'')+(i.availabilityState!=='available'?`<span class="lm-badge lm-status">${icon('clock')}${e(t[i.availabilityState])}</span>`:'')+'</div>';}
 function allergenText(i,p,t){return i.allergens.map(id=>p.allergens.find(a=>a.id===id)?.name).filter(Boolean).join(', ')||t.noneDeclared;}
 function prices(i,p,t){let base=`<strong>${e(money(i.price,p))}</strong><span>${e(i.kind==='wine'?t.bottle+' · '+i.volume:t[i.priceUnit]||'')}</span>`;if(i.kind==='wine'&&i.glassPrice!=null)base+=`<div><strong>${e(money(i.glassPrice,p))}</strong><span>${e(t.glass)}${i.glassVolume?' · '+e(i.glassVolume):''}</span></div>`;if(i.variants?.length)base=`<small>${e(t.from)}</small><strong>${e(money(C.effectivePrice(i),p))}</strong><span>${e(t[i.priceUnit]||'')}</span>`;return `<div class="lm-price">${base}</div>`;}
 function options(i,p,t){
  return ['variants','supplements'].map(kind=>{
   if(!i[kind]?.length)return '';
   const rows=i[kind].map(option=>{
    const ingredients=option.ingredients?.length?`<small>${e(t.ingredients)}: ${e(option.ingredients.join(', '))}</small>`:'';
    return `<li><span>${e(option.label)}</span><strong>${kind==='supplements'?'+ ':''}${e(money(option.price,p))}</strong>${ingredients}<small>${e(t.allergens)}: ${e(allergenText(option,p,t))}</small></li>`;
   }).join('');
   const base=kind==='variants'?`<li><span>${e(t.basePrice)}</span><strong>${e(money(i.price,p))}</strong></li>`:'';
   return `<h3>${e(t[kind])}</h3><ul class="lm-options">${base}${rows}</ul>`;
  }).join('');
 }
 function schedule(i,t){
  const window=i.scheduleDisplay;
  if(!window)return '';
  const parts=[window.days,window.times,window.from&&t.scheduleFrom+' '+window.from,window.until&&t.scheduleUntil+' '+window.until].filter(Boolean);
  return parts.length?`<p class="lm-small">${icon('clock')}<span>${e(t.schedule)}: ${e(parts.join(' · '))}</span></p>`:'';
 }
 function courseList(i,p,t,detail=false){return `<ul class="lm-courses">${i.courses.map(c=>`<li><span class="lm-course-label">${e(c.label)}${c.mode==='choice'?`<small>${e(t.chooseCount)} ${c.choose}</small>`:''}</span><div>${c.items.map(d=>detail?`<section class="lm-course-detail"><h4>${C.isVisible(d,p.site)?`<a href="#lm-summary-${e(d.id)}" data-dish="${e(d.id)}">${e(d.name)}</a>`:e(d.name)}</h4>${d.availabilityState!=='available'?`<small class="lm-course-state">${e(t[d.availabilityState])}</small>`:''}<p>${e(d.description)}</p><small>${e(t.ingredients)}: ${e(d.ingredients.join(', '))}</small><small>${e(t.allergens)}: ${e(allergenText(d,p,t))}</small></section>`:`<span>${e(d.name)}${d.availabilityState!=='available'?` <small class="lm-course-state">(${e(t[d.availabilityState])})</small>`:''}</span>`).join('')}</div></li>`).join('')}</ul>`;}
 function dishAliases(i,p,t){
  const groups=C.aliasGroups(i.aliases,p.lang);
  if(!groups.length)return '';
  const rows=groups.map(({lang,terms})=>`<div class="lm-alias-row">${lang?`<span class="lm-alias-lang">${lang.toUpperCase()}</span>`:''}<span${lang?` lang="${lang}"`:''}>${terms.map(e).join(' · ')}</span></div>`);
  return `<div class="lm-dish-aliases"><strong>${e(t.alsoSearch)}</strong>${rows.join('')}</div>`;
 }
 function details(i,p,t,opt={}){let extra=i.kind==='wine'?`<dl class="lm-wine-spec">${['producer','region','grapes','vintage','alcohol','volume'].filter(k=>i[k]).map(k=>`<div><dt>${e(t[k])}</dt><dd>${e(i[k])}</dd></div>`).join('')}</dl>${i.pairing?`<h3>${e(t.pairing)}</h3><p>${e(i.pairing)}</p><div class="lm-pairings">${(i.pairingIds||[]).map(id=>p.items.find(v=>v.id===id)).filter(d=>C.isVisible(d,p.site)).map(d=>`<a href="#lm-summary-${e(d.id)}" data-dish="${e(d.id)}">${e(d.name)} ${icon('right')}</a>`).join('')}</div>`:''}`:'';
 if(i.kind==='fixed')extra=courseList(i,p,t,true)+`<h3>${e(t.includes)}</h3><ul class="lm-inclusions">${i.inclusions.map(x=>`<li>${icon('check')}<div><strong>${e(x.name)}</strong><p>${e(x.description)}</p>${x.nonFood?'':`<small>${x.ingredients.length?`${e(t.ingredients)}: ${e(x.ingredients.join(', '))} · `:''}${e(t.allergens)}: ${e(allergenText(x,p,t))}</small>`}</div></li>`).join('')}</ul><h3>${e(t.conditions)}</h3><p>${e(i.conditions)}</p><p>${icon('clock')}${e(i.availability)}</p>${i.reservationRequired?`<p>${e(t.reservationRequired)}</p>`:''}${i.minPeople?`<p>${e(t.minPeople)}: ${i.minPeople}</p>`:''}${i.audience==='children'?`<p>${e(t.children)}</p>`:''}<p class="lm-notice">${e(i.courses.some(c=>c.mode==='choice')?t.choicesAllergens:t.allCourses)}</p>`;
 return `${i.image?`<div class="lm-detail-photo">${image(i,opt,'detail')}</div>`:''}<div class="lm-detail-copy">${p.site.isDemo&&!opt.staticDetail?`<p class="lm-eyebrow lm-detail-demo">${e(t.demoLabel)}</p>`:''}<div class="lm-detail-top"><h2 id="lm-dish-title">${e(i.name)}</h2>${prices(i,p,t)}</div>${badges(i,t)}<p class="lm-detail-description">${e(i.description)}</p>${extra}${schedule(i,t)}${i.kind!=='fixed'?`<h3>${e(t.ingredients)}</h3><p>${e(i.ingredients.join(', '))}</p>${options(i,p,t)}`:''}<h3>${e(t.declared)}</h3><div class="lm-detail-allergens">${i.allergens.length?i.allergens.map(id=>{const a=p.allergens.find(x=>x.id===id);return `<span><b>${id}</b>${e(a.name)}</span>`;}).join(''):`<p>${e(t.noneDeclared)}</p>`}</div><p class="lm-notice">${icon('info')}${e(t.traces)}</p><div class="lm-detail-actions js-only"><button data-action="share" data-id="${e(i.id)}">${icon('share')}${e(t.share)}</button>${p.site.features.favorites?`<button data-favorite="${e(i.id)}" aria-pressed="false">${icon('heart')}<span>${e(t.save)}</span></button>`:''}</div>${dishAliases(i,p,t)}<label class="lm-copy-fallback" hidden>${e(t.copyFallback)}<input readonly data-copy-link></label></div>`;
 }
 function card(i,p,t,opt={}){const fixed=i.kind==='fixed', list=p.categories.find(c=>c.id===i.category)?.layout==='list';const match=i.searchResult;
 return `<article id="lm-item-${e(i.id)}" class="lm-card ${fixed?'lm-fixed-card':i.kind==='wine'?'lm-wine-card':list?'lm-list-card':''} ${i.image?'lm-has-image':'lm-no-image'}" data-item="${e(i.id)}">${i.image?`<div class="lm-card-image">${image(i,opt)}</div>`:''}<div class="lm-card-body">${opt.showCategory?`<p class="lm-card-category">${e(p.categories.find(c=>c.id===i.category)?.name||'')}</p>`:''}${fixed?`<p class="lm-eyebrow">${e(t.fixed)} · ${i.courseCount} ${e(t.courses)}</p>`:i.kind==='wine'?`<p class="lm-eyebrow">${e(t[i.wineType])} · ${e(i.region||'')}</p>`:''}<div class="lm-card-title"><h3><a class="js-only" href="#lm-details-${e(i.id)}" data-dish="${e(i.id)}">${e(i.name)}</a><span class="lm-static-only">${e(i.name)}</span></h3>${p.site.features.favorites?`<button class="lm-favorite js-only" data-favorite="${e(i.id)}" aria-label="${e(t.save)}: ${e(i.name)}" aria-pressed="false">${icon('heart')}</button>`:''}</div>${badges(i,t)}<p class="lm-description">${e(i.description)}</p>${i.kind==='wine'?`<p class="lm-wine-sub">${e(i.producer)} · ${e(i.grapes||'')}</p>`:''}${fixed?`${courseList(i,p,t)}<h4>${e(t.includes)}</h4><div class="lm-inclusion-tags">${i.inclusions.map(x=>`<span>${icon('check')}${e(x.name)}</span>`).join('')}</div><p class="lm-small">${icon('clock')}${e(i.availability)}</p>`:''}${schedule(i,t)}${match&&match.field&&match.field!=='name'?`<span class="lm-match">${e(t['matched'+match.field[0].toUpperCase()+match.field.slice(1)])}</span>`:match?.fuzzy?`<span class="lm-match">${e(t.similar)}</span>`:''}<p class="lm-allergen-summary">${e(t.allergens)}: ${e(allergenText(i,p,t))}</p><div class="lm-card-bottom">${prices(i,p,t)}<a class="lm-detail-link js-only" href="#lm-details-${e(i.id)}" data-dish="${e(i.id)}" aria-label="${e(t.details)}: ${e(i.name)}">${icon('plus')}<span>${e(t.details)}</span></a></div><details class="lm-fallback-details" id="lm-details-${e(i.id)}"><summary id="lm-summary-${e(i.id)}" aria-label="${e(t.details)}: ${e(i.name)}">${e(t.details)}</summary>${details(i,p,t,{...opt,staticDetail:true}).replace('id="lm-dish-title"','')}</details></div></article>`;
 }
 function sections(items,p,t,opt={},state=C.defaults()){
  if(opt.catalog)p={...p,items};
  if(state.query.trim()||state.sort!=='menu'){
   if(!items.length)return '';
   const title=state.query.trim()?t.results:t.all;
   return `<section class="lm-menu-section lm-ordered-results" aria-labelledby="lm-results-title"><div class="lm-section-title"><h2 id="lm-results-title" tabindex="-1">${e(title)}<span>${items.length}</span></h2></div><div class="lm-dish-grid">${items.map(i=>card(i,p,t,{...opt,showCategory:true})).join('')}</div></section>`;
  }
  return p.categories.map(c=>{const rows=items.filter(i=>i.category===c.id);if(!rows.length)return '';return `<section class="lm-menu-section" id="lm-section-${e(c.id)}" aria-labelledby="lm-title-${e(c.id)}"><div class="lm-section-title"><div><p class="lm-eyebrow">${icon(c.type==='wine'?'wine':c.type==='fixed'?'star':'fork')}${e(c.subtitle)}</p><h2 id="lm-title-${e(c.id)}">${e(c.name)}<span>${rows.length}</span></h2></div></div><div class="lm-dish-grid ${c.type==='fixed'?'lm-fixed-grid':''} ${c.layout==='list'?'lm-compact-list':''}">${rows.map(i=>card(i,p,t,opt)).join('')}</div></section>`;}).join('');
 }
 function categoryButtons(p,t){return [{id:'all',name:t.all,type:'all'},...p.categories].map(c=>`<button type="button" data-category="${e(c.id)}" aria-pressed="${c.id==='all'}">${icon(c.type==='wine'?'wine':c.type==='fixed'?'star':c.id==='all'?'grid':'fork')}<span>${e(c.name)}</span><small data-count="${e(c.id)}"></small></button>`).join('');}
 function legend(p){return `<div class="lm-legend">${p.allergens.map(a=>`<div><b>${a.id}</b><div><h3>${e(a.name)}</h3><p>${e(a.description)}</p></div></div>`).join('')}</div>`;}
 function contact(p,t){const s=p.site,r=s.restaurant;return `<dl class="lm-info-rows"><div><dt>${e(t.hours)}</dt><dd>${e(C.localize(r.hours,p.lang))}</dd></div><div><dt>${e(t.closed)}</dt><dd>${e(C.localize(r.closed,p.lang))}</dd></div>${r.address?`<div><dt>${e(C.localize(r.location,p.lang))}</dt><dd>${e(typeof r.address==='string'?r.address:[r.address.streetAddress,r.address.postalCode,r.address.addressLocality].filter(Boolean).join(', '))}</dd></div>`:''}<div><dt>${e(t.cover)}</dt><dd>${e(money(r.coverCharge,p))}</dd></div></dl><div class="lm-contact-links">${r.phone?`<a href="tel:${e(r.phone.replace(/[ ()-]/g,''))}">${e(t.call)} · ${e(r.phone)}</a>`:''}${r.email?`<a href="mailto:${e(r.email)}">${e(t.email)}</a>`:''}${r.mapsUrl?`<a href="${e(r.mapsUrl)}" target="_blank" rel="noopener">${e(t.directions)}</a>`:''}${r.reservationUrl?`<a class="lm-primary" href="${e(r.reservationUrl)}" target="_blank" rel="noopener">${e(t.reserve)}</a>`:''}${r.landingUrl?`<a href="${e(r.landingUrl)}">${e(t.backSite)}</a>`:''}</div>`;}
 function panel(id,title,body,t,extraClass=''){return `<dialog id="lm-${id}-dialog" class="lm-panel ${extraClass}" aria-labelledby="lm-${id}-title"><header class="lm-dialog-heading"><h2 id="lm-${id}-title">${e(title)}</h2><button type="button" class="lm-close" data-close aria-label="${e(t.close)}">${icon('x')}</button></header><div class="lm-panel-scroll"${id==='allergens'?' tabindex="0"':''}>${body}</div></dialog>`;}
 function feature(p,t,opt={}){const s=p.site,featured=p.items.find(i=>i.id===s.featured?.id);
 return s.features.featured&&C.isVisible(featured,s)&&featured.availabilityState==='available'?`<section class="lm-feature ${featured.image?'':'lm-feature-no-photo'}" aria-label="${e(t.featured)}"><div class="lm-feature-copy"><p class="lm-eyebrow">${icon('spark')} ${e(t.featured)}</p><h2>${e(C.localize(s.featured.title,p.lang))}</h2><p>${e(featured.name)}</p><div><a class="lm-feature-button" href="#lm-summary-${e(featured.id)}" data-dish="${e(featured.id)}">${e(t.discover)} ${icon('plus')}</a><span>${e(money(featured.price,p))}</span></div></div>${featured.image?`<div class="lm-feature-photo">${image(featured,opt,'feature')}<span>${e(C.localize(s.featured.caption,p.lang))}</span></div>`:''}</section>`:'';
 }
 function root(prepared,t,opt={},initial={}){const items=C.staticCatalog(prepared),p={...prepared,items},s=p.site,r=s.restaurant,buttons=categoryButtons(p,t),languages=s.languages.map(lang=>`<a class="lm-lang" href="${e(opt.languagePaths?.[lang]||'#')}" lang="${lang}" hreflang="${lang}" ${lang===p.lang?'aria-current="page"':''} data-language="${lang}">${lang.toUpperCase()}</a>`).join('');

 const filterSelect=(key,vals)=>`<label>${e(t[key])}<select data-field="${key==='category'?'category':key==='sort'?'sort':'priceBasis'}">${vals.map(([v,k])=>`<option value="${e(v)}">${e(t[k]||k)}</option>`).join('')}</select></label>`;
 const filterForm=`<form class="lm-search js-only" role="search"><label class="lm-search-label lm-sr" for="lm-search">${e(t.search)}</label><div class="lm-search-bar">${icon('search')}<input id="lm-search" type="search" data-field="query" placeholder="${e(t.placeholder)}" maxlength="120" autocomplete="off"><button type="button" data-action="clear-search" aria-label="${e(t.clearSearch)}" hidden>${icon('x')}</button><button type="button" data-action="search-filters" aria-label="${e(t.filters)}" aria-expanded="false" aria-controls="lm-search-options">${icon('sliders')}<span>${e(t.filters)}</span></button></div><div id="lm-search-options" class="lm-search-options" hidden>${filterSelect('category',[['all','all'],...p.categories.map(c=>[c.id,c.name])])}<label>${e(t.maxPrice)} (${e(r.currency)})<input type="number" data-field="maxPrice" min="0" step="0.01" inputmode="decimal" placeholder="${e(t.anyPrice)}"></label>${filterSelect('sort',[['menu','menuOrder'],['price-asc','priceAsc'],['price-desc','priceDesc'],['name','nameOrder']])}${filterSelect('priceBasis',[['bottle','bottle'],['glass','glass']])}<p class="lm-price-hint">${e(t.priceHint)}</p><label class="lm-check"><input type="checkbox" data-field="onlyAvailable">${e(t.availableOnly)}</label>${s.features.favorites?`<label class="lm-check"><input type="checkbox" data-field="favoritesOnly">${e(t.favoritesOnly)}</label><p class="lm-small">${e(t.noFavorites)}</p>`:''}</div></form>`;
 return `<div id="lume-menu" class="lm-root${opt.embeddedModule?' lm-module':''}" lang="${p.lang}" data-theme="light">${initial.start||''}<a class="lm-skip" href="#lm-content">${e(t.skip)}</a><header class="lm-topbar"><div class="lm-topbar-inner"><div class="lm-brand-group"><a class="lm-brand" href="${e(opt.languagePaths?.[p.lang]||'#')}" aria-label="${e(r.name)}">${r.logo?`<img src="${asset(r.logo,opt)}" alt="${e(r.name)}" width="120" height="60">`:`<span>${e(r.name)}<b aria-hidden="true">${icon('spark')}</b></span>`}</a>${s.isDemo?`<span class="lm-demo-indicator">${e(t.demoLabel)}</span>`:''}</div><div class="lm-restaurant-label"><span>${e(C.localize(r.tagline,p.lang))}</span><span>${e(C.localize(r.location,p.lang))}</span></div><div class="lm-topbar-actions"><div class="lm-languages">${languages}</div><button class="js-only lm-theme" data-action="theme" aria-label="${e(t.theme)}" aria-pressed="false">${icon('moon')}</button><a class="lm-info-trigger" href="#lm-contact-summary" data-action="info" aria-label="${e(t.info)}">${icon('info')}<span>${e(t.info)}</span></a><a class="lm-allergens-trigger" href="#lm-legend-summary" data-action="allergens" aria-label="${e(t.allergenLegend)}">${icon('shield')}<span>${e(t.allergenLegend)}</span></a></div></div></header><div class="lm-page-shell"><aside class="lm-sidebar js-only"><p class="lm-eyebrow">${e(t.yourMenu)}</p><nav class="lm-category-list" aria-label="${e(t.categories)}">${buttons}</nav><div class="lm-side-note">${icon('leaf')}<p>${e(C.localize(s.editorial.sideNote,p.lang))}</p><span></span></div><button data-action="allergens">${icon('shield')}${e(t.allergenLegend)}</button></aside><main id="lm-content" tabindex="-1"><section class="lm-intro"><div><p class="lm-eyebrow">${e(t.atTable)}, ${e(r.name)}</p><h1>${e(C.localize(s.editorial.intro,p.lang))}</h1><p>${e(C.localize(s.editorial.subtitle,p.lang))}</p></div><span>${icon('sun')}${e(t.season)}</span></section><div class="lm-category-shell js-only"><button data-action="previous" aria-label="${e(t.previous)}">${icon('left')}</button><nav class="lm-mobile-categories" aria-label="${e(t.categories)}" tabindex="0">${buttons}</nav><button data-action="next" aria-label="${e(t.next)}">${icon('right')}</button></div><div class="lm-category-access js-only"><button data-action="categories">${icon('grid')}${e(t.categories)}</button><span>${e(t.categoryCount)}</span></div><nav class="lm-nojs-nav" aria-label="${e(t.categories)}">${p.categories.filter(category=>items.some(item=>item.category===category.id)).map(c=>`<a href="#lm-section-${e(c.id)}">${e(c.name)}</a>`).join('')}</nav><noscript><p class="lm-notice">${e(t.noJs)}</p></noscript>${filterForm}<div class="lm-feature-slot">${initial.feature?initial.feature(feature(p,t,opt)):feature(p,t,opt)}</div><div class="lm-tools js-only"><div class="lm-diet" role="group" aria-label="${e(t.diet)}">${['all','vegetarian','vegan'].map(k=>`<button data-diet="${k}" aria-pressed="${k==='all'}">${k==='all'?'':icon('leaf')}${e(t[k==='all'?'allDiets':k])}</button>`).join('')}</div><button data-action="exclusions">${icon('filter')}${e(t.allergenFilter)}<b data-exclusion-count hidden></b></button></div><div class="lm-wine-types js-only" role="group" aria-label="${e(t.wineType||t.wine)}" hidden>${['all','red','white','sparkling','rose'].map(k=>`<button data-wine="${k}" aria-pressed="${k==='all'}">${e(t[k])}</button>`).join('')}</div><div class="lm-active-filters js-only" hidden></div><p class="lm-results js-only" role="status" aria-live="polite" aria-atomic="true"></p><p class="lm-exclusion-results-hint js-only" hidden>${e(t.exclusionResultsHint)}</p><div class="lm-sections">${sections(items,p,t,opt)}</div><div class="lm-empty" hidden><span aria-hidden="true">${icon('spark')}</span><h2>${e(t.emptyTitle)}</h2><p data-empty-description>${e(t.emptyText)}</p><button type="button" class="lm-primary" data-action="widen-search" hidden>${e(t.searchAllCategories)}</button><button type="button" class="lm-primary" data-action="reset">${e(t.reset)}</button></div><div class="lm-menu-end"><span aria-hidden="true">${icon('spark')}</span><p>${e(C.localize(s.editorial.ending,p.lang))}</p><small>${e(C.localize(s.editorial.endingSub,p.lang))}</small></div><footer class="lm-footer"><div><span>${e(t.cover)} ${e(money(r.coverCharge,p))} · ${e(t.tax)}</span><span>${e(t.updated)} ${e(new Intl.DateTimeFormat(p.lang==='it'?'it-IT':'en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(s.updatedAt+'T12:00:00Z')))}</span></div><nav>${s.features.print?`<a href="${e(opt.printPath||'#')}" target="_blank" rel="noopener">${icon('print')}${e(t.print)}</a><a href="${asset('assets/menu-'+p.lang+'.pdf',opt)}" download>${e(t.pdf)}</a>`:''}<button class="js-only" data-action="privacy">${e(t.privacy)}</button>${r.landingUrl?`<a href="${e(r.landingUrl)}">${e(t.backSite)}</a>`:''}</nav>${s.isDemo?`<p class="lm-demo">${e(t.demo)}</p>`:''}<details id="lm-contact" class="lm-fallback-info"><summary id="lm-contact-summary">${e(t.info)}</summary>${contact(p,t)}</details><details id="lm-legend" class="lm-fallback-info"><summary id="lm-legend-summary">${e(t.allergens)}</summary><p>${e(t.allergyIntro)}</p>${legend(p)}<p>${e(t.traces)}</p></details></footer></main></div><button class="lm-to-top js-only" data-action="top" aria-label="${e(t.top)}" hidden>${icon('up')}</button><div class="lm-sr" data-announcement role="status"></div><dialog id="lm-dish-dialog" class="lm-dish-dialog" aria-labelledby="lm-dish-title"><button class="lm-close" data-close aria-label="${e(t.close)}">${icon('x')}</button><div class="lm-dish-scroll" tabindex="0"></div></dialog>${panel('allergens',t.allergens,`<p>${e(t.allergyIntro)}</p>${legend(p)}<p class="lm-notice">${icon('info')}${e(t.traces)}</p>`,t)}${panel('info',r.name,`<p>${e(C.localize(r.description,p.lang))}</p>${contact(p,t)}${s.isDemo?`<p class="lm-notice">${e(t.demo)}</p>`:''}`,t)}${panel('categories',t.categories,`<p>${e(t.categoryCount)}</p><nav class="lm-dialog-categories">${buttons}</nav>`,t)}${panel('exclusions',t.exclude,`<p>${e(t.excludeHint)}</p><div class="lm-exclusion-options">${p.allergens.map(a=>`<label><input type="checkbox" data-exclusion="${a.id}"><span><b>${a.id}</b> ${e(a.name)}</span></label>`).join('')}</div><div class="lm-panel-actions"><button class="lm-text-button" data-action="clear-exclusions">${e(t.resetFilters)}</button><button class="lm-primary" data-close>${e(t.apply)}</button></div>`,t)}${panel('privacy',t.privacy,`<p>${e(C.localize(s.privacy.notice,p.lang))}</p>${s.privacy.policyUrl?`<a href="${e(s.privacy.policyUrl)}" target="_blank" rel="noopener">${e(t.policy)}</a>`:''}<label class="lm-theme-choice">${e(t.themeMode)}<select data-theme-mode><option value="auto">${e(t.auto)}</option><option value="light">${e(t.light)}</option><option value="dark">${e(t.dark)}</option></select></label><button class="lm-text-button" data-action="clear-device">${e(t.clearDevice)}</button><p data-device-result role="status"></p>`,t)}</div>`;
 }
 return {icon,money,image,badges,allergenText,prices,details,card,sections,categoryButtons,legend,contact,feature,root};
});

;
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
