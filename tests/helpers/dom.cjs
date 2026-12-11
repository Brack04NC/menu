const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {JSDOM,VirtualConsole,ResourceLoader}=require('jsdom');
const root=path.resolve(__dirname,'../..');
async function load(lang='it',query='',fixture={}){
 const dir=lang==='it'?'menu/':'menu/en/',file=path.join(root,'dist',dir,fixture.module?'module.html':'index.html');
 let html=fs.readFileSync(file,'utf8');
 if(fixture.mutate)html=html.replace(/(<script type="application\/json" data-lume-payload>)([\s\S]*?)(<\/script>)/,(all,start,json,end)=>{const payload=JSON.parse(json);fixture.mutate(payload);return start+JSON.stringify(payload).replace(/</g,'\\u003c')+end;});
 if(fixture.module)html='<!doctype html><html><head></head><body style="background-color: rgb(18, 34, 56);overflow: auto"><header id="host-header"><button id="host-button" data-action="theme">Host control</button></header>'+html+'<footer id="host-footer">Host footer</footer></body></html>';
 const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',err=>errors.push(err.message));virtualConsole.on('error',(...v)=>errors.push(v.join(' ')));
 let clock=null;
 class LocalAssets extends ResourceLoader{fetch(url){const local=path.join(root,'dist',new URL(url).pathname);return fs.existsSync(local)?Promise.resolve(fs.readFileSync(local)):null;}}
 const dom=new JSDOM(html,{url:'https://menu.example/'+(fixture.module?'landing/':dir)+query,runScripts:'dangerously',resources:new LocalAssets(),pretendToBeVisual:true,virtualConsole,beforeParse(w){
  if(fixture.historyState!==undefined)w.history.replaceState(fixture.historyState,'');
  w.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLElement.prototype.scrollBy=function({left=0}){this.scrollLeft+=left;};w.HTMLElement.prototype.scrollTo=function({left=0,top=0}){this.scrollLeft=left;this.scrollTop=top;};
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  if(fixture.now){
   let now=Date.parse(fixture.now),sequence=0;const NativeDate=w.Date,timers=new Map();
   w.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
   w.setTimeout=(fn,delay=0,...args)=>{const id=++sequence;timers.set(id,{fn,args,at:now+Number(delay)});return id;};w.clearTimeout=id=>timers.delete(id);
   clock={advance(ms){const target=now+ms;let cycles=0;while(true){const due=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;if(++cycles>10000)throw new Error('Timer loop did not settle');timers.delete(due[0]);now=due[1].at;due[1].fn(...due[1].args);}now=target;},pending:()=>timers.size};
  }
 }});
 await new Promise(resolve=>dom.window.addEventListener('load',resolve,{once:true}));
 const w=dom.window,doc=w.document,$=s=>doc.querySelector(s),$$=s=>[...doc.querySelectorAll(s)],click=s=>$(s).click(),change=(s,v)=>{const el=$(s);if(el.type==='checkbox')el.checked=v;else el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
 assert.deepEqual(errors,[]);assert.equal($('#lume-menu').dataset.mounted,'true');return {dom,w,$,$$,click,change,errors,clock};
}
module.exports={load};
