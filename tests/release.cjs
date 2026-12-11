const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

const root=path.resolve(__dirname,'..');
const run=(cwd,command)=>spawnSync(process.execPath,['scripts/release.mjs',command],{cwd,encoding:'utf8'});

test('demo release verification works without a restaurant approval',t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'lume-demo-release-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  fs.mkdirSync(path.join(folder,'scripts'));
  fs.mkdirSync(path.join(folder,'config'));
  fs.copyFileSync(path.join(root,'scripts/release.mjs'),path.join(folder,'scripts/release.mjs'));
  fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify({isDemo:true}));
  const result=run(folder,'verify');
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/Carta dimostrativa/);
});

test('restaurant approval covers the exact source and distribution shown for review',t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'lume-release-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  fs.mkdirSync(path.join(folder,'config'));
  for(const entry of ['config/site.json','config/menu.json','src','scripts','assets','requirements.txt']){
    fs.cpSync(path.join(root,entry),path.join(folder,entry),{recursive:true});
  }
  const siteFile=path.join(folder,'config/site.json');
  const site=JSON.parse(fs.readFileSync(siteFile,'utf8'));
  Object.assign(site,{isDemo:false,contentReviewed:true});
  fs.writeFileSync(siteFile,JSON.stringify(site));

  const missing=run(folder,'verify');
  assert.equal(missing.status,1);
  assert.match(missing.stderr,/Approvazione mancante/);

  const review=run(folder,'review');
  assert.equal(review.status,0,review.stderr);
  assert.equal(JSON.parse(review.stdout).revision.length,64);
  fs.writeFileSync(path.join(folder,'config/release-approval.json'),review.stdout);
  const approved=run(folder,'verify');
  assert.equal(approved.status,0,approved.stderr);

  const file=path.join(folder,'config/menu.json');
  const original=fs.readFileSync(file);
  const next=JSON.parse(original);
  next.items[0].price+=1;
  fs.writeFileSync(file,JSON.stringify(next));
  const changed=run(folder,'verify');
  assert.equal(changed.status,1);
  assert.match(changed.stderr,/non coincide/);

  fs.writeFileSync(file,JSON.stringify(JSON.parse(original),null,4)+'\n');
  const restored=run(folder,'verify');
  assert.equal(restored.status,0,restored.stderr);
  fs.appendFileSync(path.join(folder,'dist/index.html'),'\n');
  const differentBuild=run(folder,'verify');
  assert.equal(differentBuild.status,1);
  assert.match(differentBuild.stderr,/non coincide/);
});
