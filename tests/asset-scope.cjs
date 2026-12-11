const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const C=require('../src/core.js');
const S=require('../config/site.json');
const M=require('../config/menu.json');

const root=path.resolve(__dirname,'..');
const manifestName='asset-manifest.json';

test('asset scope accepts root and menu and rejects arbitrary directories',()=>{
 assert.deepEqual(C.validate({...S,assetScope:'root'},M),[]);
 assert.deepEqual(C.validate({...S,assetScope:'menu'},M),[]);
 assert.ok(C.validate({...S,assetScope:'../assets'},M).some(error=>error.startsWith('site.assetScope:')));
});

test('the menu scope isolates customer assets without changing the address of the menu',t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'lume-scoped-assets-'));
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 for(const name of ['assets','config','scripts','src','requirements.txt']){
  fs.cpSync(path.join(root,name),path.join(folder,name),{recursive:true});
 }
 const config=path.join(folder,'config/site.json');
 const custom=path.join(folder,'assets/custom/marca');
 fs.mkdirSync(custom,{recursive:true});
 const logo='<svg xmlns="http://www.w3.org/2000/svg"><title>Locale del collaudo</title></svg>';
 fs.writeFileSync(path.join(custom,'logo.svg'),logo);
 fs.copyFileSync(path.join(root,'dist/assets/social-preview.png'),path.join(custom,'social.png'));
 const site={
  ...S,
  baseUrl:'https://ristorante.example',
  menuPath:'/speciale/carta/',
  assetScope:'menu',
  restaurant:{...S.restaurant,logo:'assets/marca/logo.svg'},
  seo:{...S.seo,image:'assets/marca/social.png'}
 };
 fs.writeFileSync(config,JSON.stringify(site));
 const run=(...args)=>spawnSync(process.execPath,['scripts/build.mjs',...args],{cwd:folder,encoding:'utf8'});
 const build=run();
 assert.equal(build.status,0,build.stderr||build.error?.message);

 const dist=path.join(folder,'dist');
 const read=name=>fs.readFileSync(path.join(dist,name),'utf8');
 const scoped='speciale/carta/assets/';
 const qr=site.baseUrl+site.menuPath+'?mode=table';
 const manifest=JSON.parse(read(manifestName));
 assert.equal(manifest.assetDirectory,scoped);
 assert.ok(manifest.css.startsWith(scoped));
 assert.ok(manifest.js.startsWith(scoped));
 assert.equal(manifest.qrUrl,qr);
 assert.equal(manifest.canonical.en,site.baseUrl+site.menuPath+'en/');
 assert.ok(!fs.existsSync(path.join(dist,'assets')));
 assert.equal(read(scoped+'marca/logo.svg'),logo);
 assert.ok(read(scoped+'menu-qr.svg').includes(qr));

 const localAssetPaths=(file,html)=>{
  const fileUrl=new URL(file,site.baseUrl);
  const values=[
   ...Array.from(html.matchAll(/\b(?:src|href)="([^"]+)"/g),match=>match[1]),
   ...Array.from(html.matchAll(/\bsrcset="([^"]+)"/g),match=>match[1]).flatMap(value=>value.split(',').map(src=>src.trim().split(' ')[0]))
  ];
  return values.map(value=>new URL(value,fileUrl)).filter(url=>url.origin===site.baseUrl&&/\.(?:css|js|svg|pdf|webp)$/.test(url.pathname)).map(url=>url.pathname.slice(1));
 };
 for(const file of [
  'index.html','embed.html',
  'speciale/carta/index.html','speciale/carta/en/index.html',
  'speciale/carta/print/index.html','speciale/carta/en/print/index.html',
  'speciale/carta/module.html','speciale/carta/en/module.html'
 ]){
  const html=read(file);
  const paths=localAssetPaths(file,html);
  assert.ok(paths.some(asset=>asset===scoped+'marca/logo.svg'),file);
  assert.ok(paths.some(asset=>asset===scoped+'burrata-960.webp'),file);
  assert.ok(paths.some(asset=>asset===scoped+'menu-'+(file.includes('/en/')?'en':'it')+'.pdf'),file);
  for(const name of paths){
   assert.ok(name.startsWith(scoped),file+' points outside the menu: '+name);
   assert.ok(fs.statSync(path.join(dist,name)).isFile(),name);
  }
  if(file.endsWith('module.html')){
   assert.ok(paths.includes(manifest.js));
   const payload=JSON.parse(html.match(/<script type="application\/json" data-lume-payload>(.*?)<\/script>/)[1]);
   assert.equal(payload.options.assetDirectory,scoped);
   assert.equal(payload.options.assetPrefix,site.baseUrl+'/');
   assert.equal(payload.menu.items.find(item=>item.id==='burrata').image,'assets/burrata.webp');
  }else{
   assert.ok(paths.includes(manifest.css));
   assert.ok(paths.includes(scoped+'favicon.svg'));
  }
 }

 const page=read('speciale/carta/en/index.html');
 assert.ok(page.includes('property="og:image" content="'+site.baseUrl+'/'+scoped+'marca/social.png"'));
 const structured=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
 const items=structured['@graph'][1].hasMenuSection.flatMap(section=>section.hasMenuItem);
 const burrata=items.find(item=>item.url===manifest.canonical.en+'?dish=burrata');
 assert.equal(burrata.image,site.baseUrl+'/'+scoped+'burrata.webp');
 const headers=read('_headers');
 assert.ok(headers.includes('/'+manifest.css+'\n  Cache-Control: public, max-age=31536000, immutable\n'));
 assert.ok(headers.includes('/'+scoped+'menu-it.pdf\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n'));

 const previousManifest=read(manifestName);
 const contents=run('--skip-assets');
 assert.equal(contents.status,0,contents.stderr||contents.error?.message);
 assert.equal(read(manifestName),previousManifest);
 fs.writeFileSync(config,JSON.stringify({...site,menuPath:'/assets/carta/'}));
 const invalid=run();
 assert.equal(invalid.status,1);
 assert.match(invalid.stderr,/menuPath: il percorso \/assets\/ è riservato/);
 assert.equal(read(manifestName),previousManifest);
});
