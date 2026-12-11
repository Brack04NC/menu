import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const require=createRequire(import.meta.url);
const C=require('../src/core.js');
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config=path.join(root,'config');
const siteFile=path.join(config,'site.json');
const menuFile=path.join(config,'menu.json');

function parseCSV(text){
  const delimiter=text.split(/\r?\n/)[0].includes(';')?';':',';
  const rows=[];
  let row=[],value='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){value+='"';i++;}
      else quoted=!quoted;
    }else if(c===delimiter&&!quoted){
      row.push(value);
      value='';
    }else if((c==='\n'||c==='\r')&&!quoted){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(value);
      if(row.some(Boolean))rows.push(row);
      row=[];
      value='';
    }else value+=c;
  }
  if(quoted)throw new Error('Virgolette CSV non chiuse');
  if(value||row.length){row.push(value);rows.push(row);}
  return rows;
}

function readOriginal(){
  return {site:fs.readFileSync(siteFile),menu:fs.readFileSync(menuFile)};
}

function parseJSON(raw,file){
  try{return JSON.parse(raw);}
  catch(error){throw new Error('JSON non valido: '+file,{cause:error});}
}

function check(candidateSite,candidateMenu){
  const errors=C.validate(candidateSite,candidateMenu);
  if(errors.length)throw new Error('Dati non validi:\n- '+errors.join('\n- '));
}

function saveBackup(original){
  const folder=path.join(config,'backups');
  fs.mkdirSync(folder,{recursive:true});
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  let previous;
  try{
    previous={site:JSON.parse(original.site),menu:JSON.parse(original.menu)};
  }catch(error){
    if(!(error instanceof SyntaxError))throw error;
    const directory=fs.mkdtempSync(path.join(folder,stamp+'-raw-'));
    try{
      fs.writeFileSync(path.join(directory,'site.json'),original.site,{flag:'wx',mode:0o600});
      fs.writeFileSync(path.join(directory,'menu.json'),original.menu,{flag:'wx',mode:0o600});
    }catch(writeError){
      fs.rmSync(directory,{recursive:true,force:true});
      throw writeError;
    }
    return directory;
  }
  const file=path.join(folder,stamp+'-'+process.pid+'.json');
  fs.writeFileSync(file,JSON.stringify(previous,null,2)+'\n',{flag:'wx',mode:0o600});
  return file;
}

function applyConfig(original,candidateSite,candidateMenu){
  const lock=path.join(config,'.menu-update');
  try{fs.mkdirSync(lock,{mode:0o700});}
  catch(error){
    if(error.code==='EEXIST')throw new Error('Aggiornamento della configurazione in corso o da recuperare in '+lock,{cause:error});
    throw error;
  }
  const stagedSite=path.join(lock,'site.json');
  const stagedMenu=path.join(lock,'menu.json');
  const previousSite=path.join(lock,'site.previous.json');
  let keepRecoveryFiles=false;
  try{
    const current=readOriginal();
    if(!current.site.equals(original.site)||!current.menu.equals(original.menu)){
      throw new Error('Configurazione cambiata durante l’operazione. Rileggi i dati e riprova.');
    }
    const backup=saveBackup(original);
    fs.writeFileSync(stagedMenu,JSON.stringify(candidateMenu,null,2)+'\n',{mode:fs.statSync(menuFile).mode&0o777});
    if(candidateSite!==null){
      fs.writeFileSync(stagedSite,JSON.stringify(candidateSite,null,2)+'\n',{mode:fs.statSync(siteFile).mode&0o777});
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
    return path.relative(root,backup);
  }finally{
    if(!keepRecoveryFiles)fs.rmSync(lock,{recursive:true,force:true});
  }
}

function updateIngredients(entry,row,languages){
  const fields=languages.map(lang=>'ingredients_'+lang);
  if(!fields.some(field=>Object.hasOwn(row,field)))return false;
  if(!fields.every(field=>Object.hasOwn(row,field))){
    throw new Error(entry.id+': indica le colonne degli ingredienti per tutte le lingue attive ('+fields.join(', ')+').');
  }
  const lists=fields.map(field=>row[field].split('|').filter(Boolean).map(value=>value.trim()));
  const count=lists[0].length;
  if(lists.some(list=>list.length!==count)){
    throw new Error(entry.id+': numero ingredienti diverso tra le lingue attive.');
  }
  const previous=Array.isArray(entry.ingredients)?entry.ingredients:[];
  const changed=previous!==entry.ingredients||previous.length!==count||lists.some((list,langIndex)=>
    list.some((value,index)=>{
      const oldValue=previous[index]?.[languages[langIndex]];
      return typeof oldValue!=='string'||value!==oldValue.trim();
    }));
  if(changed){
    entry.ingredients=Array.from({length:count},(_,index)=>{
      const ingredient={...previous[index]};
      languages.forEach((lang,langIndex)=>{ingredient[lang]=lists[langIndex][index];});
      return ingredient;
    });
  }
  return changed;
}

function updateAllergens(entry,row,requiresReview){
  const hasAllergens=Object.hasOwn(row,'allergens');
  const hasStatus=Object.hasOwn(row,'allergensStatus');
  const previous=entry.allergens;
  const next=hasAllergens?row.allergens.trim().split(/[|, ]+/).filter(Boolean).map(Number):previous;
  const changed=hasAllergens&&(!Array.isArray(previous)||!isDeepStrictEqual([...previous].sort(),[...next].sort()));
  const status=hasStatus?row.allergensStatus.trim():entry.allergensStatus;
  if((requiresReview||changed)&&(!hasAllergens||!hasStatus||status!=='verified')){
    throw new Error(entry.id+': verificare la dichiarazione degli allergeni e indicare entrambe le colonne allergens e allergensStatus (verified).');
  }
  if(changed)entry.allergens=next;
  if(hasStatus)entry.allergensStatus=status;
}

function csvColumns(languages){
  const localized=field=>languages.map(lang=>field+'_'+lang);
  return ['id','category','kind',...localized('name'),...localized('description'),'price','priceUnit',
    ...localized('ingredients'),'allergens','allergensStatus','allergensReviewed','diet','status'];
}

function csvFieldValue(item,column){
  if(!item||column==='allergensReviewed')return undefined;
  const [field,lang]=column.split('_');
  if(field==='ingredients'&&Array.isArray(item.ingredients))return item.ingredients.map(ingredient=>ingredient?.[lang]);
  return lang?item[field]?.[lang]:item[field];
}

function exportCSV(file,site,menu){
  const keys=csvColumns(site.languages);
  const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const rows=menu.items.map(item=>keys.map(column=>{
    const value=csvFieldValue(item,column);
    return Array.isArray(value)?value.join('|'):value;
  }));
  fs.writeFileSync(file,'\uFEFF'+[keys,...rows].map(row=>row.map(quote).join(';')).join('\r\n')+'\r\n');
  console.log('Esportate '+rows.length+' voci. Varianti, vini e menù fissi completi sono conservati nell’esportazione JSON.');
}

function importCSV(file,site,menu){
  const rows=parseCSV(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  const header=rows.shift()?.map(key=>key.trim());
  if(!header?.includes('id'))throw new Error('Colonna id obbligatoria');
  if(new Set(header).size!==header.length)throw new Error('Colonne duplicate nel CSV');
  const columns=csvColumns(site.languages);
  const unknown=header.filter(column=>!columns.includes(column));
  if(unknown.length)throw new Error('Colonne CSV non riconosciute per le lingue attive: '+unknown.map(column=>JSON.stringify(column)).join(', ')+'.');
  const seen=new Set(),candidate=structuredClone(menu);
  const itemIndex=new Map(menu.items.map((item,index)=>[item.id,index]));
  const fields=columns.filter(column=>column!=='id'&&column!=='allergensReviewed');
  const changes=[];
  for(const [index,values] of rows.entries()){
    if(values.length!==header.length)throw new Error('Riga CSV '+(index+2)+': numero di colonne diverso dall’intestazione');
    const row=Object.fromEntries(header.map((key,i)=>[key,values[i]]));
    if(seen.has(row.id))throw new Error('Identificativo ripetuto nel CSV: '+row.id);
    seen.add(row.id);
    const indexOfItem=itemIndex.get(row.id);
    const isNew=indexOfItem===undefined;
    let entry=candidate.items[indexOfItem];
    if(isNew){
      entry={id:row.id,aliases:[],badges:[],priceUnit:'portion',status:'available',ingredients:[],allergensStatus:'unknown'};
      candidate.items.push(entry);
    }
    for(const key of ['category','kind','priceUnit','status']){
      if(Object.hasOwn(row,key)&&row[key])entry[key]=row[key];
    }
    if(!entry.kind)entry.kind=candidate.categories.find(category=>category.id===entry.category)?.type;
    for(const key of ['name','description']){
      for(const lang of site.languages){
        const column=key+'_'+lang;
        if(Object.hasOwn(row,column)){
          entry[key]??={};
          entry[key][lang]=row[column];
        }
      }
    }
    if(Object.hasOwn(row,'price')){
      if(!/^\d+(?:[.,]\d{1,2})?$/.test(row.price.trim()))throw new Error('Prezzo non valido per '+row.id);
      entry.price=Number(row.price.replace(',','.'));
    }
    const recipeChanged=updateIngredients(entry,row,site.languages);
    updateAllergens(entry,row,isNew||recipeChanged);
    if(recipeChanged&&!isNew&&row.allergensReviewed?.trim()!=='yes'){
      throw new Error(entry.id+': dopo una modifica degli ingredienti, verificare la dichiarazione degli allergeni e impostare allergensReviewed=yes.');
    }
    if(Object.hasOwn(row,'diet')){
      if(row.diet)entry.diet=row.diet;
      else if(entry.diet!=null)delete entry.diet;
    }
    const previous=menu.items[indexOfItem];
    const changedFields=fields.flatMap(field=>{
      const before=csvFieldValue(previous,field);
      const after=csvFieldValue(entry,field);
      return isDeepStrictEqual(before,after)?[]:[{field,before,after}];
    });
    if(isNew||changedFields.length)changes.push({id:entry.id,isNew,fields:changedFields});
  }
  check(site,candidate);
  return {candidate,changes,unchanged:rows.length-changes.length};
}

function summarizeImport(changes,unchanged){
  const added=changes.filter(change=>change.isNew).length;
  console.log('Righe nuove '+added+' · Modificate '+(changes.length-added)+' · Invariate '+unchanged+'.');
  const format=value=>value===undefined?'(assente)':JSON.stringify(value);
  for(const change of changes){
    console.log('- '+change.id+(change.isNew?' (nuova)':' (modificata)'));
    for(const {field,before,after} of change.fields){
      console.log('  '+field+'  '+format(before)+' → '+format(after));
    }
  }
}

try{
  const [command,file,...flags]=process.argv.slice(2);
  const apply=flags.includes('--apply');
  if(!file)throw new Error('Uso: node scripts/data.mjs export-csv|import-csv|export-json|restore-json <file> [--apply]');
  if(command==='restore-json'){
    const data=parseJSON(fs.readFileSync(file),file);
    check(data?.site,data?.menu);
    if(apply){
      const backup=applyConfig(readOriginal(),data.site,data.menu);
      console.log('Configurazione ripristinata. Backup precedente: '+backup+'. Rigenera il sito.');
    }else console.log('Ripristino valido. Per applicare usa --apply.');
  }else if(['export-csv','import-csv','export-json'].includes(command)){
    const original=readOriginal();
    const site=parseJSON(original.site,'config/site.json'),menu=parseJSON(original.menu,'config/menu.json');
    if(command==='export-csv')exportCSV(file,site,menu);
    else if(command==='export-json'){
      fs.writeFileSync(file,JSON.stringify({schemaVersion:2,site,menu},null,2)+'\n');
      console.log('Configurazione e carta completa esportate.');
    }else{
      const {candidate,changes,unchanged}=importCSV(file,site,menu);
      if(apply){
        if(changes.length){
          const backup=applyConfig(original,null,candidate);
          console.log('Importazione applicata. Backup precedente: '+backup+'. Rigenera il sito per pubblicare.');
        }else console.log('Nessuna modifica da applicare.');
      }else console.log('Anteprima valida. Per applicare le modifiche usa --apply.');
      summarizeImport(changes,unchanged);
    }
  }else throw new Error('Comando non riconosciuto');
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
