import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url),project=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const C=require('../src/core.js'),V=require('../src/view.js');
const sha256=value=>crypto.createHash('sha256').update(value).digest('hex');
const hash=value=>sha256(value).slice(0,12);
const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const isFile=file=>fs.statSync(file,{throwIfNoEntry:false})?.isFile()===true;
const assetName=file=>file.slice('assets/'.length);
const widths=[480,960,1536];
const localized={it:true,en:true};
const palette={paper:true,surface:true,ink:true,muted:true,accent:true,line:true,soft:true};
const address={streetAddress:true,postalCode:true,addressLocality:true,addressRegion:true,addressCountry:true};
const option={id:true,label:localized,price:true,ingredients:localized,allergens:true,allergensStatus:true};
const entry={
 id:true,name:localized,description:localized,price:true,status:true,aliases:localized,allergensStatus:true,
 minPeople:true,reservationRequired:true,audience:true,diet:true,badges:true,
 schedule:{days:true,from:true,until:true,times:{start:true,end:true}}
};
const publicSite={
 schemaVersion:true,baseUrl:true,menuPath:true,languages:true,defaultLanguage:true,isDemo:true,contentReviewed:true,updatedAt:true,
 restaurant:{
  name:true,tagline:localized,location:localized,description:localized,hours:localized,closed:localized,
  timezone:true,currency:true,coverCharge:true,phone:true,email:true,landingUrl:true,reservationUrl:true,mapsUrl:true,
  logo:true,address
 },
 seo:{title:localized,description:localized,image:true,indexable:true},
 editorial:{intro:localized,subtitle:localized,sideNote:localized,ending:localized,endingSub:localized},
 privacy:{notice:localized,policyUrl:true},
 branding:{preset:true,light:palette,dark:palette,typography:true},
 features:{featured:true,favorites:true,print:true,showUnavailable:true,compactQr:true},
 featured:{id:true,title:localized,caption:localized}
};
const publicMenu={
 schemaVersion:true,
 categories:{id:true,type:true,layout:true,name:localized,subtitle:localized},
 allergens:{id:true,name:localized,description:localized},
 items:{
  ...entry,
  category:true,kind:true,priceUnit:true,image:true,ingredients:localized,allergens:true,
  note:localized,badge:localized,producer:localized,pairing:localized,region:true,grapes:true,vintage:true,alcohol:true,
  wineType:true,volume:true,glassPrice:true,glassVolume:true,pairingIds:true,variants:option,supplements:option
 },
 fixedMenus:{
  ...entry,
  availability:localized,conditions:localized,extraAllergens:true,
  courses:{label:localized,mode:true,choose:true,itemIds:true},
  inclusions:{name:localized,description:localized,ingredients:localized,allergens:true,allergensStatus:true,nonFood:true}
 }
};
const printSiteFields={
 restaurant:{name:true,tagline:localized,location:localized,currency:true,coverCharge:true},
 branding:{light:palette,typography:true},
 updatedAt:true,isDemo:true
};

function projectFields(value,fields){
 if(typeof value!=='object'||value===null)return value;
 if(Array.isArray(value))return value.map(item=>projectFields(item,fields));
 if(fields===true)return undefined;
 return Object.fromEntries(Object.entries(fields)
  .filter(([key])=>Object.hasOwn(value,key))
  .map(([key,shape])=>[key,projectFields(value[key],shape)]));
}

function localAsset(file){
 return typeof file==='string'&&/^assets\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(file)
  &&!file.includes('..')&&!file.split('/').includes('.');
}

function sourceAsset(directory,file){
 const source=path.join(directory,assetName(file));
 if(!isFile(source))return null;
 if(fs.realpathSync(source)!==source)throw new Error('Un asset pubblico deve essere un file diretto: '+file);
 return source;
}

function running(pid){
 try{process.kill(pid,0);return true;}
 catch(error){
  if(error.code==='ESRCH')return false;
  if(error.code==='EPERM')return true;
  throw error;
 }
}

function photoFiles(file){
 const stem=file.slice(0,-'.webp'.length);
 return [file,...widths.map(width=>stem+'-'+width+'.webp')];
}

function listFiles(root,directory){
 return fs.readdirSync(path.join(root,directory),{withFileTypes:true}).flatMap(entry=>{
  const name=path.posix.join(directory,entry.name);
  return entry.isDirectory()?listFiles(root,name):[name];
 });
}

function assetInputsDigest(root,assetDirectory,data){
 const fonts='assets/fonts';
 const sources=[
  'scripts/assets.py','requirements.txt',
  ...fs.readdirSync(path.join(root,fonts)).filter(file=>file.endsWith('.ttf')).sort().map(file=>fonts+'/'+file),
  ...data.photos.map(file=>'assets/originals/'+file)
 ];
 const files=sources.map(file=>[file,sha256(fs.readFileSync(path.join(root,file)))]);
 return sha256(JSON.stringify({assetDirectory,data,files}));
}

function headersFor(files,hashed,indexable){
 const paths=new Map();
 for(const file of files){
  const policy=hashed.includes(file)?'public, max-age=31536000, immutable':'no-cache';
  const requestPath='/'+file.split('/').map(encodeURIComponent).join('/');
  const noindex=file.endsWith('/module.html')||(!indexable&&file.endsWith('.pdf'));
  const rules='  Cache-Control: '+policy+'\n'+(noindex?'  X-Robots-Tag: noindex\n':'');
  paths.set(requestPath,rules);
  if(requestPath.endsWith('/index.html')){
   const directory=requestPath.slice(0,-'index.html'.length);
   paths.set(directory,rules);
   if(directory!=='/')paths.set(directory.slice(0,-1),rules);
  }
 }
 return '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin\n'
  + [...paths].map(([route,rules])=>route+'\n'+rules).join('');
}

// Inline, dependency-free startup runs before the browser lays out the menu.
function startMenu({themeKey,paper,standalone,compactQr}){
 const root=document.currentScript.parentElement;
 if(standalone){
  root.classList.add('lm-loading');
  if(compactQr&&new URLSearchParams(location.search).get('mode')==='table')root.classList.add('lm-compact');
 }

 let saved;
 try{saved=localStorage.getItem(themeKey);}catch(_){}
 const autoDark=window.matchMedia?.('(prefers-color-scheme: dark)').matches;
 const theme=saved==='light'||saved==='dark'?saved:(autoDark?'dark':'light');
 root.dataset.theme=theme;
 if(standalone){
  document.body.style.backgroundColor=paper[theme];
  document.documentElement.style.colorScheme=theme;
  const themeColor=document.querySelector('[data-lume-theme-color]');
  if(themeColor)themeColor.content=paper[theme];
 }
}

function mountInitialFeature(){
 const slot=document.currentScript.parentElement;
 const template=slot.querySelector('template');
 if(slot.closest('.lm-compact'))slot.replaceChildren();
 else slot.replaceChildren(template.content);
}

function initialFeature(markup){
 if(!markup)return '';
 // The speculative loader ignores template content, so a table visit only requests the card thumbnail.
 return `<template>${markup}</template><noscript>${markup}</noscript><script>(${mountInitialFeature})()</script>`;
}

function recoverStaticMenu(){
 const root=document.getElementById('lume-menu');
 // The deferred bundle has finished, even when its request failed.
 document.addEventListener('DOMContentLoaded',()=>root.classList.remove('lm-loading'),{once:true});
}

export function build({root=project,skipAssets=false,now=new Date()}={}){
 root=fs.realpathSync(root);
 const scratch=fs.mkdtempSync(path.join(root,'.dist-build-'));
 const locks=path.join(root,'.dist-lock');
 const claim=path.join(locks,process.pid+'-'+path.basename(scratch));
 try{
  fs.mkdirSync(locks,{recursive:true});
  // Every builder announces itself before checking for another live build.
  fs.writeFileSync(claim,'',{flag:'wx'});
  for(const name of fs.readdirSync(locks)){
   const other=path.join(locks,name);
   if(other===claim)continue;
   const match=/^([1-9]\d*)-(\.dist-build-[a-zA-Z0-9]+)$/.exec(name);
   if(!match)throw new Error('Voce sconosciuta nella cartella di coordinamento della build: '+other);
   if(running(Number(match[1])))throw new Error('Build già in corso (PID '+match[1]+')');
   fs.rmSync(path.join(root,match[2]),{recursive:true,force:true});
   fs.rmSync(other,{force:true});
  }
  const dist=path.join(root,'dist'),previous=path.join(root,'.dist-previous');
  if(!fs.existsSync(dist)&&fs.existsSync(previous)){
   fs.renameSync(previous,dist);
   console.log('Ripristinata la distribuzione precedente dopo una build interrotta.');
  }
  return generate({root,dist,previous,temp:path.join(scratch,'dist'),skipAssets,now});
 }finally{
  fs.rmSync(scratch,{recursive:true,force:true});
  fs.rmSync(claim,{force:true});
 }
}

function generate({root,dist,previous,temp,skipAssets,now}){
 const read=file=>fs.readFileSync(path.join(root,file),'utf8');
 const site=JSON.parse(read('config/site.json')),menu=JSON.parse(read('config/menu.json')),strings=JSON.parse(read('src/i18n.json'));
 const errors=C.validate(site,menu);
 for(const lang of Array.isArray(site?.languages)?site.languages:[]){
  for(const key of Object.keys(strings.it)){
   if(!strings[lang]?.[key])errors.push('Interfaccia: traduzione mancante '+lang+'.'+key);
  }
 }
 const socialImage=site?.seo?.image;
 if(!localAsset(socialImage))errors.push('seo.image: percorso immagine locale non valido');
 if(site?.restaurant?.logo!=null&&!localAsset(site.restaurant.logo))errors.push('restaurant.logo: percorso immagine locale non valido');
 if(typeof site?.menuPath==='string'&&site.menuPath.startsWith('/assets/'))errors.push('menuPath: il percorso /assets/ è riservato');
 if(errors.length)throw new Error('Pubblicazione bloccata:\n- '+errors.join('\n- '));

 site.baseUrl=new URL(site.baseUrl).origin;
 const originals=path.join(root,'assets/originals'),custom=path.join(root,'assets/custom');
 const photos=new Set(menu.items.filter(item=>item.status!=='suspended'&&item.image).map(item=>item.image));
 for(const photo of photos){
  if(!sourceAsset(originals,photo))errors.push('Foto mancante: '+photo);
 }
 if(site.restaurant.logo&&!sourceAsset(custom,site.restaurant.logo))errors.push('Logo mancante in assets/custom');
 if(errors.length)throw new Error('Pubblicazione bloccata:\n- '+errors.join('\n- '));
 // Social metadata can reference a photo independently of a visible dish.
 if(/^assets\/[^/]+\.webp$/.test(socialImage)&&![...photos].some(photo=>photoFiles(photo).includes(socialImage))&&!sourceAsset(custom,socialImage)){
  const original=socialImage.replace(/-(480|960|1536)\.webp$/,'.webp');
  if(sourceAsset(originals,socialImage))photos.add(socialImage);
  else if(sourceAsset(originals,original))photos.add(original);
 }

 const menuDir=site.menuPath.slice(1);
 const assetDirectory=site.assetScope==='menu'?menuDir+'assets/':'assets/';
 const assetOptions=site.assetScope==='menu'?{assetDirectory}:{};
 const publicAsset=file=>assetDirectory+assetName(file);
 const outputAssets=path.join(temp,assetDirectory);
 fs.mkdirSync(outputAssets,{recursive:true});
 const write=(file,value)=>{
  const target=path.join(temp,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,value);
 };
 const langDir=lang=>lang===site.defaultLanguage?menuDir:menuDir+lang+'/';
 const absolute=file=>new URL(file,site.baseUrl+'/').href;
 const canonical=Object.fromEntries(site.languages.map(lang=>[lang,absolute(langDir(lang))]));
 const qr=new URL(canonical[site.defaultLanguage]);
 qr.searchParams.set('mode','table');
 const qrUrl=qr.href;

 const branding=['light','dark'].map(theme=>`#lume-menu[data-theme="${theme}"]{${Object.keys(palette).map(key=>`--lm-${key}:${site.branding[theme][key]}`).join(';')};${site.branding.typography==='sans'?"--lm-serif:system-ui,-apple-system,sans-serif;":''}}`).join('\n');
 const css=branding+'\n'+read('src/styles.css'),js=['core.js','view.js','app.js'].map(file=>read('src/'+file)).join('\n;\n');
 const cssFile=assetDirectory+'menu-'+hash(css)+'.css',jsFile=assetDirectory+'menu-'+hash(js)+'.js';
 const generatedNames=[
  'favicon.svg','social-preview.png','menu-qr.png','menu-qr.svg','supporto-qr.pdf',
  ...site.languages.map(lang=>'menu-'+lang+'.pdf'),
  ...[...photos].map(assetName).flatMap(photoFiles)
 ];
 const generated=new Set(generatedNames);
 if(generated.size!==generatedNames.length){
  throw new Error('Nomi in conflitto tra fotografie e asset generati. Evita suffissi riservati alle varianti: -480, -960 e -1536.');
 }

 for(const file of new Set([site.restaurant.logo,socialImage].filter(Boolean))){
  const source=sourceAsset(custom,file);
  if(!source)continue;
  const firstComponent=assetDirectory+assetName(file).split('/')[0];
  if(generated.has(assetName(file).split('/')[0])||firstComponent===cssFile||firstComponent===jsFile){
   throw new Error('Nome riservato a un asset generato: '+file+'. Scegli un nome diverso in assets/custom.');
  }
  const target=path.join(temp,publicAsset(file));
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(source,target);
 }
 const browserSite=projectFields(site,publicSite),browserMenu=projectFields(menu,publicMenu);
 const prepared=Object.fromEntries(site.languages.map(lang=>[lang,C.prepare(browserSite,browserMenu,lang,now)]));
 const staticMenus=Object.fromEntries(site.languages.map(lang=>[lang,{...prepared[lang],items:C.staticCatalog(prepared[lang])}]));
 const printData={
  site:projectFields(browserSite,printSiteFields),
  prepared:Object.fromEntries(Object.entries(staticMenus).map(([lang,{categories,allergens,items}])=>[lang,{categories,allergens,items}])),
  strings:Object.fromEntries(site.languages.map(lang=>[lang,strings[lang]])),
  qrUrl,
  photos:[...photos].map(assetName).sort()
 };
 const assetInputsHash=assetInputsDigest(root,assetDirectory,printData);
 if(skipAssets){
  const previousAssets=path.join(dist,assetDirectory);
  const previousManifest=path.join(dist,'asset-manifest.json');
  if(!fs.existsSync(previousAssets)||!isFile(previousManifest)){
   throw new Error('--skip-assets richiede gli asset e il manifest di una build completa');
  }
  const previousBuild=JSON.parse(fs.readFileSync(previousManifest,'utf8'));
  if(previousBuild.qrUrl!==qrUrl){
   throw new Error('--skip-assets: la destinazione del QR è cambiata. Esegui la build completa.');
  }
  if(!previousBuild.assetInputsHash){
   throw new Error('--skip-assets: il manifest precedente non registra gli input degli asset. Esegui la build completa.');
  }
  if(previousBuild.assetInputsHash!==assetInputsHash){
   throw new Error('--skip-assets: gli input di PDF, QR o immagini sono cambiati. Esegui la build completa.');
  }
  for(const file of generated){
   const previous=path.join(previousAssets,file);
   if(isFile(previous))fs.copyFileSync(previous,path.join(outputAssets,file));
  }
 }else{
  const dataPath=path.join(temp,'print-data.json');
  fs.writeFileSync(dataPath,JSON.stringify(printData));
  const python=process.env.CODEX_PRIMARY_RUNTIME_PYTHON||'python3';
  const result=spawnSync(python,[path.join(root,'scripts/assets.py'),dataPath,outputAssets,originals],{encoding:'utf8'});
  if(result.status!==0)throw new Error(result.stderr||result.stdout||result.error?.message||'Generazione immagini/PDF fallita');
  if(assetInputsDigest(root,assetDirectory,printData)!==assetInputsHash){
   throw new Error('I sorgenti degli asset sono cambiati durante la build. Esegui di nuovo la build completa.');
  }
  if(result.stdout)process.stdout.write(result.stdout);
  fs.unlinkSync(dataPath);
 }

 const requiredAssets=new Set([
  ...[...generated].map(file=>assetDirectory+file),
  publicAsset(socialImage),
  ...(site.restaurant.logo?[publicAsset(site.restaurant.logo)]:[])
 ]);
 const missing=[...requiredAssets].filter(file=>!isFile(path.join(temp,file)));
 if(missing.length){
  const hint=skipAssets?' Esegui la build completa per rigenerare gli asset.':'';
  throw new Error('Asset mancanti in dist: '+missing.join(', ')+'.'+hint);
 }

 write(cssFile,css);
 write(jsFile,js);
 const indexable=site.seo.indexable===true&&!site.isDemo;
 for(const item of browserMenu.items){
  if(item.status==='suspended')delete item.image;
 }

 function offers(item,t){
  const currency=site.restaurant.currency;
  const offer=(price,name)=>({'@type':'Offer',price,priceCurrency:currency,...(name?{name}:{})});
  const base=offer(item.price,t[item.kind==='wine'?'bottle':item.priceUnit]);
  const variants=(item.variants||[]).map(option=>offer(option.price,option.label));
  if(item.kind==='wine'&&item.glassPrice!=null)variants.push(offer(item.glassPrice,t.glass));
  return variants.length?[base,...variants]:base;
 }

 function metadata(p,{embed}){
  const lang=p.lang,url=canonical[lang],r=site.restaurant,t=strings[lang];
  const items=staticMenus[lang].items.map(item=>({
   category:item.category,
   data:{
    '@type':'MenuItem',
    name:item.name,
    description:item.description,
    url:url+'?dish='+item.id,
    offers:offers(item,t),
    ...(item.image?{image:absolute(publicAsset(item.image))}:{})
   }
  }));
  const prices=items.flatMap(item=>[item.data.offers].flat().map(offer=>offer.price));
  const restaurant={
   '@type':'Restaurant',
   '@id':absolute('#restaurant'),
   name:r.name,
   description:C.localize(r.description,lang),
   url:r.landingUrl?absolute(r.landingUrl):url,
   hasMenu:{'@id':url+'#menu'},
   menu:url,
   servesCuisine:C.localize(r.tagline,lang),
   ...(prices.length?{priceRange:V.money(Math.min(...prices),p)+' – '+V.money(Math.max(...prices),p)}:{}),
   ...(r.phone?{telephone:r.phone}:{}),
   ...(r.email?{email:r.email}:{}),
   ...(r.address&&typeof r.address==='object'?{address:{'@type':'PostalAddress',...projectFields(r.address,address)}}:{})
  };
  const structuredMenu={
   '@type':'Menu',
   '@id':url+'#menu',
   name:r.name+' · '+t.edition,
   inLanguage:lang,
   url,
   hasMenuSection:p.categories.map(category=>({
    '@type':'MenuSection',
    name:category.name,
    hasMenuItem:items.filter(item=>item.category===category.id).map(item=>item.data)
   }))
  };
  const robots=indexable?(embed?'noindex,follow':'index,follow'):'noindex,nofollow';
  const alternates=site.languages.map(code=>`<link rel="alternate" hreflang="${code}" href="${C.escape(canonical[code])}">`).join('');
  const ld={'@context':'https://schema.org','@graph':[restaurant,structuredMenu]};
  return `<title>${C.escape(C.localize(site.seo.title,lang))}</title><meta name="description" content="${C.escape(C.localize(site.seo.description,lang))}"><meta name="robots" content="${robots}"><link rel="canonical" href="${C.escape(url)}">${alternates}<link rel="alternate" hreflang="x-default" href="${C.escape(canonical[site.defaultLanguage])}"><meta property="og:type" content="website"><meta property="og:title" content="${C.escape(C.localize(site.seo.title,lang))}"><meta property="og:description" content="${C.escape(C.localize(site.seo.description,lang))}"><meta property="og:url" content="${C.escape(url)}"><meta property="og:image" content="${C.escape(absolute(publicAsset(socialImage)))}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="${lang==='it'?'it_IT':'en_GB'}"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" data-lume-theme-color content="${site.branding.light.paper}"><script type="application/ld+json">${safeJSON(ld)}</script>`;
 }

 function markupFor(lang,options,{print=false}={}){
  const initial=print?undefined:{
   start:`<script>(${startMenu})(${safeJSON({
    themeKey:'lume:'+site.baseUrl+site.menuPath+':theme',
    paper:{light:site.branding.light.paper,dark:site.branding.dark.paper},
    standalone:options.standalone===true,
    compactQr:options.standalone===true&&site.features.compactQr
   })})</script>`,
   feature:options.standalone===true&&site.features.compactQr?initialFeature:undefined
  };
  const markup=V.root(prepared[lang],strings[lang],options,initial);
  if(print)return markup.replace('class="lm-root"','class="lm-root lm-print"').replace(/<details /g,'<details open ');
  const payload={site:browserSite,menu:browserMenu,strings:{[lang]:strings[lang]},lang,options};
  const restore=options.standalone?`<script>(${recoverStaticMenu})()</script>`:'';
  return markup+`<script type="application/json" data-lume-payload>${safeJSON(payload)}</script><script src="${options.assetPrefix+jsFile}" defer></script>`+restore;
 }

 function page(lang,file,{print=false,embed=false}={}){
  const p=prepared[lang],t=strings[lang],directory=path.posix.dirname(file);
  const assetPrefix=directory==='.'?'':'../'.repeat(directory.split('/').length);
  const rel=target=>(path.posix.relative(directory,target)||'.')+'/';
  const options={assetPrefix,...assetOptions,languagePaths:Object.fromEntries(site.languages.map(code=>[code,rel(langDir(code))])),printPath:rel(langDir(lang)+'print/'),standalone:true};
  const heading=print?`<div class="lm-print-bar"><button onclick="window.print()">${C.escape(t.print)}</button><span>${C.escape(t.printNote)}</span></div>`:'';
  const printStyles=print?'<style>.lm-print-bar{padding:18px;font:14px system-ui;display:flex;gap:20px;align-items:center}.lm-print-bar button{padding:12px;border-radius:6px;cursor:pointer}#lume-menu.lm-print .lm-intro,#lume-menu.lm-print .lm-feature,#lume-menu.lm-print .lm-nojs-nav,#lume-menu.lm-print .lm-menu-end,#lume-menu.lm-print .lm-topbar-actions{display:none}#lume-menu.lm-print .lm-fallback-details summary{display:none}@media print{.lm-print-bar{display:none}}</style>':'';
  const meta=print?`<title>${C.escape(site.restaurant.name+' · '+t.print)}</title><meta name="robots" content="noindex,follow">`:metadata(p,{embed});
  const embedStyle=embed?'<style>#lume-menu .lm-topbar-inner{padding-inline:24px}#lume-menu .lm-page-shell{padding-inline:24px}</style>':'';
  return `<!doctype html>\n<html lang="${lang}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin">${meta}<link rel="icon" href="${assetPrefix+assetDirectory}favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="${assetPrefix+cssFile}">${printStyles}${embedStyle}</head><body class="lume-document">${heading}${markupFor(lang,options,{print})}</body></html>\n`;
 }

 for(const lang of site.languages){
  const route=langDir(lang);
  write(route+'index.html',page(lang,route+'index.html'));
  write(route+'print/index.html',page(lang,route+'print/index.html',{print:true}));
  write(route+'module.html',markupFor(lang,{
   embeddedModule:true,
   assetPrefix:site.baseUrl+'/',
   ...assetOptions,
   languagePaths:canonical,
   printPath:canonical[lang]+'print/'
  }));
 }
 write('index.html',page(site.defaultLanguage,'index.html'));
 write('embed.html',page(site.defaultLanguage,'embed.html',{embed:true}));
 write('robots.txt','User-agent: *\nAllow: /\n'+(indexable?'Sitemap: '+absolute('sitemap.xml')+'\n':''));
 const locations=indexable?site.languages.map(lang=>'<url><loc>'+C.escape(canonical[lang])+'</loc><lastmod>'+site.updatedAt+'</lastmod></url>').join(''):'';
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+locations+'</urlset>\n');
 const manifest={schemaVersion:1,css:cssFile,js:jsFile,updatedAt:site.updatedAt,qrUrl,canonical,assetInputsHash,...assetOptions};
 write('asset-manifest.json',JSON.stringify(manifest,null,2)+'\n');
 write('_headers',headersFor(listFiles(temp,'').sort(),[cssFile,jsFile],indexable));

 fs.rmSync(previous,{recursive:true,force:true});
 if(fs.existsSync(dist))fs.renameSync(dist,previous);
 try{
  fs.renameSync(temp,dist);
 }catch(error){
  if(fs.existsSync(previous))fs.renameSync(previous,dist);
  throw error;
 }
 fs.rmSync(previous,{recursive:true,force:true});
 console.log('Build completata: '+menu.items.length+' voci + '+menu.fixedMenus.length+' menù fissi, '+site.languages.join('/'));
 return {site,menu,manifest};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{build({skipAssets:process.argv.includes('--skip-assets')});}
 catch(error){console.error(error.message);process.exitCode=1;}
}
