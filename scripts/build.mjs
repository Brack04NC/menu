import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url),project=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const C=require('../src/core.js'),V=require('../src/view.js');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex').slice(0,12);
const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const isFile=file=>fs.statSync(file,{throwIfNoEntry:false})?.isFile()===true;
const assetName=file=>file.slice('assets/'.length);
const widths=[480,960,1536];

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

function headersFor(files,hashed){
 const paths=new Map();
 for(const file of files){
  const policy=hashed.includes(file)?'public, max-age=31536000, immutable':'no-cache';
  const requestPath='/'+file.split('/').map(encodeURIComponent).join('/');
  paths.set(requestPath,policy);
  if(requestPath.endsWith('/index.html')){
   const directory=requestPath.slice(0,-'index.html'.length);
   paths.set(directory,policy);
   if(directory!=='/')paths.set(directory.slice(0,-1),policy);
  }
 }
 return '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n'
  + [...paths].map(([route,policy])=>route+'\n  Cache-Control: '+policy+'\n').join('');
}

export function build({root=project,skipAssets=false,now=new Date()}={}){
 const read=file=>fs.readFileSync(path.join(root,file),'utf8');
 const site=JSON.parse(read('config/site.json')),menu=JSON.parse(read('config/menu.json')),strings=JSON.parse(read('src/i18n.json'));
 const errors=C.validate(site,menu);
 for(const lang of Array.isArray(site?.languages)?site.languages:[]){
  for(const key of Object.keys(strings.it)){
   if(!strings[lang]?.[key])errors.push('Interfaccia: traduzione mancante '+lang+'.'+key);
  }
 }
 const socialImage=site?.seo?.image;
 if(typeof socialImage!=='string'||!/^assets\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(socialImage)||socialImage.includes('..')||socialImage.split('/').includes('.')){
  errors.push('seo.image: percorso immagine locale non valido');
 }
 if(typeof site?.menuPath==='string'&&site.menuPath.startsWith('/assets/'))errors.push('menuPath: il percorso /assets/ è riservato');
 if(errors.length)throw new Error('Pubblicazione bloccata:\n- '+errors.join('\n- '));

 site.baseUrl=new URL(site.baseUrl).origin;
 const originals=path.join(root,'assets/originals'),custom=path.join(root,'assets/custom');
 const photos=menu.items.filter(item=>item.image).map(item=>item.image);
 for(const photo of new Set(photos)){
  if(!isFile(path.join(originals,assetName(photo))))errors.push('Foto mancante: '+photo);
 }
 if(site.restaurant.logo&&!isFile(path.join(custom,assetName(site.restaurant.logo))))errors.push('Logo mancante in assets/custom');
 if(errors.length)throw new Error('Pubblicazione bloccata:\n- '+errors.join('\n- '));

 const temp=fs.mkdtempSync(path.join(root,'.dist-build-'));
 const dist=path.join(root,'dist');
 try{
  const outputAssets=path.join(temp,'assets');
  fs.mkdirSync(outputAssets);
  const write=(file,value)=>{
   const target=path.join(temp,file);
   fs.mkdirSync(path.dirname(target),{recursive:true});
   fs.writeFileSync(target,value);
  };
  const menuDir=site.menuPath.slice(1);
  const langDir=lang=>lang===site.defaultLanguage?menuDir:menuDir+lang+'/';
  const absolute=file=>new URL(file,site.baseUrl+'/').href;
  const canonical=Object.fromEntries(site.languages.map(lang=>[lang,absolute(langDir(lang))]));
  const qr=new URL(canonical[site.defaultLanguage]);
  qr.searchParams.set('mode','table');
  const qrUrl=qr.href;

  const branding=['light','dark'].map(theme=>`#lume-menu[data-theme="${theme}"]{${Object.entries(site.branding[theme]).map(([key,value])=>`--lm-${key}:${value}`).join(';')};${site.branding.typography==='sans'?"--lm-serif:system-ui,-apple-system,sans-serif;":''}}`).join('\n');
  const css=branding+'\n'+read('src/styles.css'),js=['core.js','view.js','app.js'].map(file=>read('src/'+file)).join('\n;\n');
  const cssFile='assets/menu-'+hash(css)+'.css',jsFile='assets/menu-'+hash(js)+'.js';
  const generated=new Set([
   'favicon.svg','social-preview.png','menu-qr.png','menu-qr.svg','supporto-qr.pdf',
   ...site.languages.map(lang=>'menu-'+lang+'.pdf'),
   ...fs.readdirSync(originals,{withFileTypes:true}).filter(entry=>entry.isFile()&&entry.name.endsWith('.webp')).flatMap(entry=>photoFiles(entry.name))
  ]);

  if(fs.existsSync(custom)){
   fs.cpSync(custom,outputAssets,{recursive:true});
  }
  const prepared=Object.fromEntries(site.languages.map(lang=>[lang,C.prepare(site,menu,lang,now)]));
  const staticMenus=Object.fromEntries(site.languages.map(lang=>[lang,{...prepared[lang],items:C.staticCatalog(prepared[lang])}]));
  if(skipAssets){
   const previousAssets=path.join(dist,'assets');
   const previousManifest=path.join(dist,'asset-manifest.json');
   if(!fs.existsSync(previousAssets)||!isFile(previousManifest)){
    throw new Error('--skip-assets richiede gli asset e il manifest di una build completa');
   }
   if(JSON.parse(fs.readFileSync(previousManifest,'utf8')).qrUrl!==qrUrl){
    throw new Error('--skip-assets: la destinazione del QR è cambiata. Esegui la build completa.');
   }
   for(const file of generated){
    const previous=path.join(previousAssets,file);
    if(isFile(previous))fs.copyFileSync(previous,path.join(outputAssets,file));
   }
  }else{
   const dataPath=path.join(temp,'print-data.json');
   fs.writeFileSync(dataPath,JSON.stringify({site,prepared:staticMenus,strings,qrUrl}));
   const python=process.env.CODEX_PRIMARY_RUNTIME_PYTHON||'python3';
   const result=spawnSync(python,[path.join(root,'scripts/assets.py'),dataPath,outputAssets,originals],{encoding:'utf8'});
   if(result.status!==0)throw new Error(result.stderr||result.stdout||result.error?.message||'Generazione immagini/PDF fallita');
   if(result.stdout)process.stdout.write(result.stdout);
   fs.unlinkSync(dataPath);
  }

  const requiredAssets=new Set([
   ...[...generated].map(file=>'assets/'+file),
   ...photos.flatMap(photoFiles),
   socialImage,
   ...(site.restaurant.logo?[site.restaurant.logo]:[])
  ]);
  const missing=[...requiredAssets].filter(file=>!isFile(path.join(temp,file)));
  if(missing.length){
   const hint=skipAssets?' Esegui la build completa per rigenerare gli asset.':'';
   throw new Error('Asset mancanti in dist: '+missing.join(', ')+'.'+hint);
  }

  write(cssFile,css);
  write(jsFile,js);
  const indexable=site.seo.indexable&&!site.isDemo;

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
     ...(item.image?{image:absolute(item.image)}:{})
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
    ...(r.address&&typeof r.address==='object'?{address:{'@type':'PostalAddress',...r.address}}:{})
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
   return `<title>${C.escape(C.localize(site.seo.title,lang))}</title><meta name="description" content="${C.escape(C.localize(site.seo.description,lang))}"><meta name="robots" content="${robots}"><link rel="canonical" href="${C.escape(url)}">${alternates}<link rel="alternate" hreflang="x-default" href="${C.escape(canonical[site.defaultLanguage])}"><meta property="og:type" content="website"><meta property="og:title" content="${C.escape(C.localize(site.seo.title,lang))}"><meta property="og:description" content="${C.escape(C.localize(site.seo.description,lang))}"><meta property="og:url" content="${C.escape(url)}"><meta property="og:image" content="${C.escape(absolute(socialImage))}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="${lang==='it'?'it_IT':'en_GB'}"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="${site.branding.light.paper}"><script type="application/ld+json">${safeJSON(ld)}</script>`;
  }

  function markupFor(lang,options,{print=false}={}){
   const markup=V.root(prepared[lang],strings[lang],options);
   if(print)return markup.replace('class="lm-root"','class="lm-root lm-print"').replace(/<details /g,'<details open ');
   return markup+`<script type="application/json" data-lume-payload>${safeJSON({site,menu,strings,lang,options})}</script><script src="${options.assetPrefix+jsFile}" defer></script>`;
  }

  function page(lang,file,{print=false,embed=false}={}){
   const p=prepared[lang],t=strings[lang],directory=path.posix.dirname(file);
   const assetPrefix=directory==='.'?'':'../'.repeat(directory.split('/').length);
   const rel=target=>(path.posix.relative(directory,target)||'.')+'/';
   const options={assetPrefix,languagePaths:Object.fromEntries(site.languages.map(code=>[code,rel(langDir(code))])),printPath:rel(langDir(lang)+'print/')};
   const heading=print?`<div class="lm-print-bar"><button onclick="window.print()">${C.escape(t.print)}</button><span>${C.escape(t.printNote)}</span></div>`:'';
   const printStyles=print?'<style>.lm-print-bar{padding:18px;font:14px system-ui;display:flex;gap:20px;align-items:center}.lm-print-bar button{padding:12px;border-radius:6px;cursor:pointer}#lume-menu.lm-print .lm-intro,#lume-menu.lm-print .lm-feature,#lume-menu.lm-print .lm-nojs-nav,#lume-menu.lm-print .lm-menu-end,#lume-menu.lm-print .lm-topbar-actions{display:none}#lume-menu.lm-print .lm-fallback-details summary{display:none}@media print{.lm-print-bar{display:none}}</style>':'';
   const meta=print?`<title>${C.escape(site.restaurant.name+' · '+t.print)}</title><meta name="robots" content="noindex,follow">`:metadata(p,{embed});
   const embedStyle=embed?'<style>#lume-menu .lm-topbar-inner{padding-inline:24px}#lume-menu .lm-page-shell{padding-inline:24px}</style>':'';
   return `<!doctype html>\n<html lang="${lang}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">${meta}<link rel="icon" href="${assetPrefix}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="${assetPrefix+cssFile}">${printStyles}${embedStyle}</head><body class="lume-document">${heading}${markupFor(lang,options,{print})}</body></html>\n`;
  }

  for(const lang of site.languages){
   const route=langDir(lang);
   write(route+'index.html',page(lang,route+'index.html'));
   write(route+'print/index.html',page(lang,route+'print/index.html',{print:true}));
   write(route+'module.html',markupFor(lang,{
    assetPrefix:site.baseUrl+'/',
    languagePaths:canonical,
    printPath:canonical[lang]+'print/'
   }));
  }
  write('index.html',page(site.defaultLanguage,'index.html'));
  write('embed.html',page(site.defaultLanguage,'embed.html',{embed:true}));
  write('robots.txt','User-agent: *\nAllow: /\n'+(indexable?'Sitemap: '+absolute('sitemap.xml')+'\n':''));
  const locations=indexable?site.languages.map(lang=>'<url><loc>'+C.escape(canonical[lang])+'</loc><lastmod>'+site.updatedAt+'</lastmod></url>').join(''):'';
  write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+locations+'</urlset>\n');
  const manifest={schemaVersion:1,css:cssFile,js:jsFile,updatedAt:site.updatedAt,qrUrl,canonical};
  write('asset-manifest.json',JSON.stringify(manifest,null,2)+'\n');
  write('_headers',headersFor(listFiles(temp,'').sort(),[cssFile,jsFile]));

  const previous=path.join(root,'.dist-previous');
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
 }finally{
  fs.rmSync(temp,{recursive:true,force:true});
 }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{build({skipAssets:process.argv.includes('--skip-assets')});}
 catch(error){console.error(error.message);process.exitCode=1;}
}
