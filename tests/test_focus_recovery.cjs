const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..','GPT-HotKeys Extension','Resources');
(async()=>{
 let now=10000,focused=true,mode='simple',opened=false,selected='Sol',value=1,interrupted=false,restores=0;
 const tasks=new Map(),storage={},handlers=[];
 let serial=0;
 const start=()=>({stop(){}});
 const b={getAttribute:k=>k==='aria-expanded'?String(opened):null,isConnected:true,focus(){}};
 const names=['Sol','Astra'];
 const states=()=>({model:selected,min:0,max:1,value,effort:value?'high':'medium',label:value?'High':'Medium',display:selected});
 const m={contains:()=>false};
 const document={readyState:'complete',visibilityState:'visible',hasFocus:()=>focused,querySelector:()=>null,activeElement:b,addEventListener(){}};
 const picker={
  button:()=>b,menu:()=>opened?m:null,view:()=>mode,disabled:()=>false,blockedReasons:()=>[],
  simple:async guard=>{guard();opened=true;mode='simple';return m;},
  advanced:async guard=>{guard();opened=true;mode='advanced';return m;},
  stableState:async guard=>{guard();return states();},
  rows:()=>names.map(name=>({innerText:name,getAttribute:k=>k==='aria-checked'?String(name===selected):null})),
  text:e=>e.innerText,
  waitFor:async(fn,err,guard)=>{for(let i=0;i<20;i++){guard();const r=fn();if(r)return r;now+=150;}throw Error(err);},
  choose:async(name,guard)=>{guard();opened=true;mode='simple';selected=name;value=1;return states();},
  move:async(pos,guard)=>{guard();value=pos;if(selected==='Astra'&&!interrupted){interrupted=true;focused=false;guard();}return states();},
  restore:async(original,guard)=>{guard();selected=original.model;value=original.value;restores++;},
  close:async()=>{opened=false;}
 };
 const browser={storage:{local:{get:async()=>({}),set:async d=>Object.assign(storage,d)},onChanged:{addListener(){}}},
 runtime:{onMessage:{addListener:fn=>handlers.push(fn)},sendMessage:async msg=>{Object.assign(storage,msg.data);return {ok:true,catalogSaved:true,statusSaved:true,diagnosticSaved:true};}}};
 const context={document,location:{href:'https://chatgpt.com/c/test',pathname:'/c/test'},navigator:{},browser,window:{addEventListener(){}},
  console,ModelPicker:picker,ModelSwitcherLevels:{},ModelSwitcherPresentation:{start},
  Date:{now:()=>now},setTimeout:(fn,delay)=>{tasks.set(++serial,{fn,at:now+delay});return serial;},
  clearTimeout:id=>tasks.delete(id),setInterval:()=>0};
 vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'content.js'),'utf8').replace('scanMemory.catalog=catalog;queueReactScan();','scanMemory.catalog=catalog;queueDOMScan();'),context);
 await Promise.resolve();await Promise.resolve();
 async function runNext(){const item=[...tasks.entries()].sort((a,b)=>a[1].at-b[1].at)[0];assert(item);tasks.delete(item[0]);now=item[1].at;await item[1].fn();await Promise.resolve();}
 const read=async()=>await handlers[0]({type:'model-switcher-current-scan'});
 for(let i=0;i<12 && !interrupted;i++)await runNext();
 assert(interrupted);const paused=await read();
 assert.equal(paused.scanDiagnostic.stage,'restore deferred');
 assert.equal(paused.scanDiagnostic.interruption,'focus lost');
 assert.equal(paused.scanDiagnostic.levels[0].model,'Sol');
 assert.equal(paused.scanDiagnostic.levels[0].levels.length,2);
 assert.equal(restores,0);
 focused=true;
 for(let i=0;i<25 && !(storage.catalog);i++)await runNext();
 assert.equal(selected,'Sol');assert.equal(value,1);assert(restores>=2);
 assert.equal(storage.scanStatus,'Scan complete.');
 assert.equal(storage.catalog.models.length,2);
 assert(storage.scanDiagnostic.levels.some(x=>x.model==='Sol'&&x.resumed===true));
 console.log('PASS: focus loss, deferred restoration, completed model checkpoint, successful resumed scan.');
})().catch(err=>{console.error(err);process.exitCode=1;});
