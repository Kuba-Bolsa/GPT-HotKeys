const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
(async()=>{
  const root=path.join(__dirname,'..','GPT-HotKeys Extension','Resources');
  require('../GPT-HotKeys Extension/Resources/levels.js');
  const L=global.ModelSwitcherLevels, levels=[
    {slug:'sol',thinkingEffort:'standard',effort:'medium',available:true,value:0,min:0,max:1,label:'Medium',display:'Sol Medium'},
    {slug:'sol',thinkingEffort:'extended',effort:'high',available:true,value:1,min:0,max:1,label:'High',display:'Sol High'}
  ];
  const model={id:'6.2',name:'Sol',available:true,levels};
  const binding=L.assign({model:'Sol',key:'key'},levels[1],model);
  let selected=0,opened=false,opens=0,moves=0,reads=0,mask=0,handler;
  const state=()=>({...levels[selected],model:model.name});
  const FAST={poll:16,settle:32};
  const button={isConnected:true,focus(){},getAttribute:k=>k==='aria-expanded'?String(opened):null};
  const picker={FAST,button:()=>button,simple:async(guard,timing)=>{guard();assert.equal(timing,FAST);opened=true;opens++;},
    stableState:async(guard,predicate,timing)=>{guard();assert.equal(timing,FAST);const s=state();assert(predicate(s));return s;},
    choose:async(name,guard,timing)=>{guard();assert.equal(timing,FAST);assert.equal(name,'Sol');return state();},
    move:async(value,guard,timing,known)=>{guard();assert.equal(timing,FAST);assert.equal(known.value,selected);selected=value;moves++;return state();},
    close:async timing=>{assert.equal(timing,FAST);opened=false;}
  };
  const doc={visibilityState:'visible',hasFocus:()=>true,querySelector:()=>null,activeElement:button,addEventListener(){}};
  const api={runtime:{onMessage:{addListener:fn=>handler=fn},sendMessage:async msg=>{
    if(msg.type==='model-switcher-read-react'){reads++;return {ok:true,models:[model],selected:{versionId:model.id,slug:'sol',thinkingEffort:levels[selected].thinkingEffort}};}
    throw Error('Unexpected message');
  }},storage:{local:{get:async()=>({catalog:{models:[model]},bindings:[binding]})},onChanged:{addListener(){}}}};
  const tasks=new Map();let serial=0;
  const context={location:{href:'https://chatgpt.com/',pathname:'/'},document:doc,window:{addEventListener(){}},navigator:{},browser:api,
    ModelPicker:picker,ModelSwitcherLevels:L,ModelSwitcherPresentation:{start(){mask++;return {stop(){}};}},performance,Date,console,
    setTimeout:(fn,delay)=>{tasks.set(++serial,{fn,delay});return serial;},clearTimeout:id=>tasks.delete(id),setInterval:()=>{}};
  vm.createContext(context);
  const code=fs.readFileSync(path.join(root,'content.js'),'utf8').replace(/\}\)\(\);\s*$/,'globalThis.testApply=applyDOM;})();');
  vm.runInContext(code,context);await Promise.resolve();await Promise.resolve();
  await context.testApply(binding);
  assert.equal(selected,1);assert.equal(moves,1);assert.equal(opens,1);assert.equal(reads,2);assert.equal(mask,1);assert.equal(opened,false);
  let live=await handler({type:'model-switcher-current-scan'});
  assert.equal(live.lastShortcut.stage,'complete');assert.equal(live.lastShortcut.mode,'fast DOM');
  assert.equal(typeof live.lastShortcut.visibleMs,'number');assert.equal(typeof live.lastShortcut.verifyMs,'number');
  await context.testApply(binding); // already selected: no DOM changes
  assert.equal(moves,1);assert.equal(opens,1);assert.equal(reads,3);assert.equal(mask,1);
  live=await handler({type:'model-switcher-current-scan'});
  assert.equal(live.lastShortcut.stage,'already selected');assert.equal(live.lastShortcut.openMs,undefined);
  console.log('PASS: verified fast shortcut uses fresh React data, skips already-selected target and records timings.');
})().catch(err=>{console.error(err);process.exitCode=1;});
