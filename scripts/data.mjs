import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),C=require('../src/core.js'),root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),siteFile=path.join(root,'config/site.json'),menuFile=path.join(root,'config/menu.json');
const originalSite=fs.readFileSync(siteFile),originalMenu=fs.readFileSync(menuFile);
const site=JSON.parse(originalSite),menu=JSON.parse(originalMenu),[command,file,...flags]=process.argv.slice(2),apply=flags.includes('--apply');
const keys=['id','category','kind','name_it','name_en','description_it','description_en','price','priceUnit','ingredients_it','ingredients_en','allergens','allergensStatus','diet','status'];
function parseCSV(text){const delimiter=text.split(/\r?\n/)[0].includes(';')?';':',';let rows=[],row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(Boolean))rows.push(row);row=[];value='';}else value+=c;}if(quoted)throw new Error('Virgolette CSV non chiuse');if(value||row.length){row.push(value);rows.push(row);}return rows;}
function check(candidateSite,candidateMenu){const errors=C.validate(candidateSite,candidateMenu);if(errors.length)throw new Error('Dati non validi:\n- '+errors.join('\n- '));}
function backup(){const folder=path.join(root,'config/backups');fs.mkdirSync(folder,{recursive:true});const stamp=new Date().toISOString().replace(/[:.]/g,'-');fs.writeFileSync(path.join(folder,stamp+'-'+process.pid+'.json'),JSON.stringify({site,menu},null,2)+'\n',{flag:'wx'});}

function applyConfig(candidateSite,candidateMenu){
  const lock=path.join(root,'config','.menu-update');
  try{fs.mkdirSync(lock);}
  catch(error){
    if(error.code==='EEXIST')throw new Error('Aggiornamento della configurazione in corso o da recuperare in '+lock,{cause:error});
    throw error;
  }
  const stagedSite=path.join(lock,'site.json');
  const stagedMenu=path.join(lock,'menu.json');
  const previousSite=path.join(lock,'site.previous.json');
  let keepRecoveryFiles=false;
  try{
    if(!fs.readFileSync(siteFile).equals(originalSite)||!fs.readFileSync(menuFile).equals(originalMenu)){
      throw new Error('Configurazione cambiata durante l’operazione. Rileggi i dati e riprova.');
    }
    backup();
    fs.writeFileSync(stagedMenu,JSON.stringify(candidateMenu,null,2)+'\n');
    if(candidateSite!==null){
      fs.writeFileSync(stagedSite,JSON.stringify(candidateSite,null,2)+'\n');
      fs.copyFileSync(siteFile,previousSite);
      fs.renameSync(stagedSite,siteFile);
    }
    try{
      fs.renameSync(stagedMenu,menuFile);
    }catch(error){
      if(candidateSite!==null){
        try{fs.renameSync(previousSite,siteFile);}
        catch(rollbackError){
          keepRecoveryFiles=true;
          throw new Error('Ripristino incompleto. Versione precedente del sito conservata in '+previousSite+' ('+rollbackError.message+')',{cause:error});
        }
      }
      throw error;
    }
  }finally{
    if(!keepRecoveryFiles)fs.rmSync(lock,{recursive:true,force:true});
  }
}

function updateAllergens(entry,row,header,isNew){
  const hasAllergens=header.includes('allergens');
  const hasStatus=header.includes('allergensStatus');
  const oldAllergens=entry.allergens;
  const nextAllergens=hasAllergens?row.allergens.trim().split(/[|, ]+/).filter(Boolean).map(Number):oldAllergens;
  const changed=hasAllergens&&(!Array.isArray(oldAllergens)||[...oldAllergens].sort().join(',')!==[...nextAllergens].sort().join(','));
  const status=hasStatus?row.allergensStatus.trim():entry.allergensStatus;
  if((isNew||changed)&&(!hasAllergens||!hasStatus||status!=='verified')){
    throw new Error(entry.id+': verificare la dichiarazione degli allergeni e indicare entrambe le colonne allergens e allergensStatus (verified).');
  }
  if(hasAllergens)entry.allergens=nextAllergens;
  if(hasStatus)entry.allergensStatus=status;
}
try{
 if(!file)throw new Error('Uso: node scripts/data.mjs export-csv|import-csv|export-json|restore-json <file> [--apply]');
 if(command==='export-csv'){const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const rows=menu.items.map(i=>[i.id,i.category,i.kind,i.name.it,i.name.en,i.description.it,i.description.en,i.price,i.priceUnit,i.ingredients.map(x=>x.it).join('|'),i.ingredients.map(x=>x.en).join('|'),i.allergens.join('|'),i.allergensStatus,i.diet||'',i.status]);fs.writeFileSync(file,'\uFEFF'+[keys,...rows].map(row=>row.map(quote).join(';')).join('\r\n')+'\r\n');console.log('Esportate '+rows.length+' voci. Varianti, vini e menù fissi completi sono conservati nell’esportazione JSON.');}
 else if(command==='import-csv'){
  const rows=parseCSV(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')),header=rows.shift()?.map(k=>k.trim());if(!header?.includes('id'))throw new Error('Colonna id obbligatoria');if(new Set(header).size!==header.length)throw new Error('Colonne duplicate nel CSV');const seen=new Set(),candidate=structuredClone(menu);
  for(const [index,row] of rows.entries()){
   if(row.length!==header.length)throw new Error('Riga CSV '+(index+2)+': numero di colonne diverso dall’intestazione');
   const r=Object.fromEntries(header.map((k,i)=>[k,row[i]]));if(seen.has(r.id))throw new Error('Identificativo ripetuto nel CSV: '+r.id);seen.add(r.id);let entry=candidate.items.find(i=>i.id===r.id);const isNew=!entry;if(isNew){entry={id:r.id,aliases:[],badges:[],priceUnit:'portion',status:'available',ingredients:[],allergensStatus:'unknown'};candidate.items.push(entry);}for(const k of ['category','kind','priceUnit','status'])if(header.includes(k)&&r[k])entry[k]=r[k];if(!entry.kind)entry.kind=candidate.categories.find(c=>c.id===entry.category)?.type;
   for(const k of ['name','description']){entry[k]??={};for(const lang of site.languages)if(header.includes(k+'_'+lang))entry[k][lang]=r[k+'_'+lang];}
   if(header.includes('price')){if(!/^\d+(?:[.,]\d{1,2})?$/.test(r.price.trim()))throw new Error('Prezzo non valido per '+r.id);entry.price=Number(r.price.replace(',','.'));}
   updateAllergens(entry,r,header,isNew);
   if(header.includes('diet')){if(r.diet)entry.diet=r.diet;else delete entry.diet;}
   if(header.includes('ingredients_it')&&header.includes('ingredients_en')){const a=r.ingredients_it.split('|').filter(Boolean),b=r.ingredients_en.split('|').filter(Boolean);if(a.length!==b.length)throw new Error('Numero ingredienti IT/EN diverso per '+r.id);entry.ingredients=a.map((v,i)=>({it:v.trim(),en:b[i].trim()}));}
  }
  check(site,candidate);if(apply){applyConfig(null,candidate);console.log('Importazione applicata. Backup creato. Rigenera il sito per pubblicare.');}else console.log('Anteprima valida: '+rows.length+' voci aggiornate/aggiunte. Per applicare usa --apply. Nessuna voce viene eliminata dal CSV.');
 }
 else if(command==='export-json'){fs.writeFileSync(file,JSON.stringify({schemaVersion:2,site,menu},null,2)+'\n');console.log('Configurazione e carta completa esportate.');}
 else if(command==='restore-json'){const data=JSON.parse(fs.readFileSync(file));check(data.site,data.menu);if(apply){applyConfig(data.site,data.menu);console.log('Configurazione ripristinata. Rigenera il sito.');}else console.log('Ripristino valido. Per applicare usa --apply.');}
 else throw new Error('Comando non riconosciuto');
}catch(err){console.error(err.message);process.exitCode=1;}
