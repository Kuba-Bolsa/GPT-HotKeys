const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
(async()=>{
  let now=1000,serial=0,handler,interval,reads=0,fail=false,transient=false,readPending=null,storage={};
  const tasks=new Map(),location={href:'https://chatgpt.com/',pathname:'/'};
  const model={id:'6.2',name:'GPT-6.2 Sol',available:true,levels:[{slug:'sol',thinkingEffort:'standard',effort:'medium',available:true}]};
  const api={runtime:{onMessage:{addListener:f=>handler=f},sendMessage:async msg=>{
    if(msg.type==='model-switcher-read-react'){reads++;
      if(transient){transient=false;return {ok:false,stage:'waiting for picker',error:'Expected one visible model picker.',pickerCounts:{visiblePrimary:0}};}
      if(readPending)await readPending;
      return fail?{ok:false,stage:'page world error',error:'Not supported'}:{ok:true,route:location.pathname,models:[model],selected:null};}
    assert.equal(msg.type,'model-switcher-save-scan');Object.assign(storage,msg.data);
    return {ok:true,catalogSaved:true,statusSaved:true,diagnosticSaved:true};
  }},storage:{local:{get:async()=>({})},onChanged:{addListener(){}}}};
  const never=()=>{throw Error('DOM scanner ran');};
  const picker=new Proxy({}, {get:()=>never});
  const context={location,document:{addEventListener(){}},window:{addEventListener(){}},navigator:{},browser:api,
    ModelPicker:picker,ModelSwitcherLevels:{},console,Date:{now:()=>now},
    setTimeout:(fn,delay)=>{tasks.set(++serial,{fn,at:now+delay});return serial;},clearTimeout:id=>tasks.delete(id),
    setInterval:fn=>{interval=fn;}};
  vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../GPT-HotKeys Extension/Resources/content.js'),'utf8'),context);
  await Promise.resolve();await Promise.resolve();
  async function next(){const [id,t]=[...tasks.entries()].sort((a,b)=>a[1].at-b[1].at)[0];tasks.delete(id);now=t.at;await t.fn();}
  await next();assert.equal(storage.catalog.source,'react');assert.equal(reads,1);
  assert.equal(storage.scanDiagnostic.configurations,1);assert.equal(tasks.size,0);
  location.href='https://chatgpt.com/g/project';location.pathname='/g/project';interval();
  await next();assert.equal(reads,2);assert.equal(storage.catalog.page,'Project / GPT');
  transient=true;
  const ack=await handler({type:'scan'});
  let progress=await handler({type:'model-switcher-current-scan'});
  assert.equal(progress.scanDiagnostic.scanId,ack.scanId);
  assert.equal(progress.scanDiagnostic.stage,'queued');assert.equal(progress.scanDiagnostic.error,undefined);
  await next();
  progress=await handler({type:'model-switcher-current-scan'});
  assert.equal(progress.scanDiagnostic.error,'Expected one visible model picker.');
  assert.equal(progress.scanDiagnostic.attempt,1);
  let release;readPending=new Promise(resolve=>release=resolve);
  const retry=next();await Promise.resolve();
  progress=await handler({type:'model-switcher-current-scan'});
  assert.equal(progress.scanDiagnostic.stage,'reading React');assert.equal(progress.scanDiagnostic.attempt,2);
  assert.equal(progress.scanDiagnostic.error,undefined);assert.equal(progress.scanDiagnostic.pickerCounts,undefined);
  release();await retry;readPending=null;
  assert.equal(storage.scanDiagnostic.stage,'complete');assert.equal(storage.scanDiagnostic.attempt,2);
  assert.equal(storage.scanDiagnostic.error,undefined);assert.equal(storage.scanDiagnostic.running,false);
  fail=true;await handler({type:'scan'});await next();
  assert.equal(storage.catalog.page,'Project / GPT');assert.match(storage.scanStatus,/Scan failed/);assert.equal(tasks.size,0);
  console.log('PASS: passive scan on home, route change and rescan; clean attempt logs, retry success, failure preserves catalog without DOM fallback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
