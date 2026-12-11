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
