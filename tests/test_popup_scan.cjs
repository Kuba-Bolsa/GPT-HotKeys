const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
(async()=>{
  let now=1000,serial=0,localListener;
  const tasks=new Map(),elements=new Map();
  function element(){return {hidden:false,disabled:false,textContent:'',value:'',replaceChildren(){},append(){}};}
  const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},createElement:element};
  const get=id=>document.getElementById(id);
  const catalog={models:[{name:'Sol',available:true,levels:[{effort:'medium'}]}],source:'react',scannedAt:1000,page:'Conversation'};
  const old={scanStatus:'Scan complete.',scanDiagnostic:{scanId:'1000-1',source:'react',stage:'complete',running:false},catalog,updatedAt:1000,persisted:true};
  let live=old, requests=0;
  const browser={storage:{local:{get:async()=>({...old,bindings:[]})},onChanged:{addListener:fn=>localListener=fn}},
    tabs:{query:async()=>[{id:1}],sendMessage:async(id,msg)=>{
      if(msg.type==='scan'){
        requests++;live={...old,scanStatus:'Reading models…',scanDiagnostic:{scanId:'1001-2',startedAt:1001,source:'react',stage:'queued',running:true}};
        return {queued:true,scanId:'1001-2'};
      }
      return live;
    }}};
  const clock=class extends Date{static now(){return now;}};
  const context={browser,document,ModelSwitcherLevels:{},Date:clock,
    setTimeout:(fn,delay)=>{tasks.set(++serial,{fn,at:now+delay});return serial;},clearTimeout:id=>tasks.delete(id)};
  vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../GPT-HotKeys Extension/Resources/popup.js'),'utf8'),context);
  async function flush(){for(let i=0;i<20;i++)await Promise.resolve();}
  async function next(){const [id,t]=[...tasks.entries()].sort((a,b)=>a[1].at-b[1].at)[0];tasks.delete(id);now=t.at;t.fn();await flush();}
  const complete=timestamp=>'Scan completed. Last scan: '+new Date(timestamp).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})+'.';
  await flush();assert.equal(get('status').textContent,complete(catalog.scannedAt));
  assert.equal(get('scan').disabled,false);
  await get('scan').onclick();assert.equal(requests,1);
  assert.equal(get('status').textContent,'Reading models…');assert(get('scan').disabled);
  await get('scan').onclick();assert.equal(requests,1);
  assert.equal(JSON.parse(get('diagnostic-text').value).stage,'queued');
  live={...live,scanStatus:'Waiting for model data… (attempt 1)',scanDiagnostic:{...live.scanDiagnostic,stage:'waiting for picker',error:'No picker'}};
  await next();assert.match(get('status').textContent,/attempt 1/);
  assert.equal(JSON.parse(get('diagnostic-text').value).error,'No picker');
  // No storage event is triggered by repeat status "Scan complete.".
  live={...live,scanStatus:'Scan complete.',scanDiagnostic:{scanId:'1001-2',stage:'complete',running:false},catalog:{...catalog,scannedAt:121000,page:'Home'}};
  localListener({scanStatus:{newValue:'Other tab status'}},'local');
  await next();
  assert.equal(get('status').textContent,complete(121000));
  assert.equal(JSON.parse(get('diagnostic-text').value).error,undefined);
  assert.equal(get('scan').disabled,false);assert.equal(tasks.size,0);
  console.log('PASS: popup clears old logs, polls active tab, observes identical completion without storage event.');
})().catch(err=>{console.error(err);process.exitCode=1;});
