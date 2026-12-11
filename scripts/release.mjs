import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const approvalFile='config/release-approval.json';
const buildInputs=['config/site.json','config/menu.json','assets','src','scripts/build.mjs','scripts/assets.py','requirements.txt'];
const sha256=value=>createHash('sha256').update(value).digest('hex');

function filesIn(directory){
  return fs.readdirSync(path.join(root,directory),{withFileTypes:true}).flatMap(entry=>{
    const relative=path.posix.join(directory,entry.name);
    if(entry.isDirectory())return filesIn(relative);
    if(entry.isFile())return [relative];
    throw new Error('Percorso di rilascio non regolare: '+relative);
  });
}

function fingerprint(files){
  const hashes=files.sort().map(file=>{
    const bytes=fs.readFileSync(path.join(root,file));
    // Applying a configuration backup can change indentation without changing the catalog.
    const contents=file.startsWith('config/')?JSON.stringify(JSON.parse(bytes.toString('utf8'))):bytes;
    return [file,sha256(contents)];
  });
  return sha256(JSON.stringify(hashes));
}

function sourceRevision(){
  const files=buildInputs.flatMap(input=>fs.statSync(path.join(root,input)).isDirectory()?filesIn(input):[input]);
  return fingerprint(files);
}

function revision(source){
  const files=filesIn('dist');
  if(!files.includes('dist/asset-manifest.json'))throw new Error('Distribuzione incompleta. Ricrea la versione da presentare con review.');
  return sha256(source+fingerprint(files));
}

try{
  const [command,...args]=process.argv.slice(2);
  if(args.length||!['review','verify'].includes(command)){
    throw new Error('Uso: node scripts/release.mjs review|verify');
  }
  const site=JSON.parse(fs.readFileSync(path.join(root,'config/site.json'),'utf8'));
  if(typeof site.isDemo!=='boolean')throw new Error('site.isDemo deve essere true o false.');
  if(command==='review'){
    const source=sourceRevision();
    const build=spawnSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:['ignore',2,2]});
    if(build.error)throw build.error;
    if(build.status!==0)throw new Error('Build completa non riuscita.');
    if(source!==sourceRevision())throw new Error('I sorgenti sono cambiati durante la build. Ripeti review con i file aggiornati.');
    console.log(JSON.stringify({schemaVersion:1,revision:revision(source)},null,2));
  }else if(site.isDemo){
    console.log('Carta dimostrativa. La verifica del rilascio cliente si applica ai locali reali.');
  }else{
    const record=path.join(root,approvalFile);
    if(!fs.existsSync(record))throw new Error('Approvazione mancante. Dopo la verifica con il locale, registra la revisione approvata in '+approvalFile+'.');
    let approval;
    try{approval=JSON.parse(fs.readFileSync(record,'utf8'));}
    catch(error){throw new Error('Approvazione illeggibile in '+approvalFile+': '+error.message);}
    if(site.contentReviewed!==true||approval?.schemaVersion!==1||approval.revision!==revision(sourceRevision())){
      throw new Error('La revisione corrente non coincide con quella approvata. Presenta la build completa aggiornata al responsabile del locale.');
    }
    console.log('Revisione del locale verificata: '+approval.revision);
  }
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
