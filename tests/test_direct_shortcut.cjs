const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
(async()=>{
  require('../GPT-HotKeys Extension/Resources/levels.js');
  const L=global.ModelSwitcherLevels;
  const levels=[
    {slug:'sol-thinking',thinkingEffort:'standard',effort:'medium',available:true,value:0,min:0,max:1,label:'Medium',display:'Sol Medium'},
    {slug:'sol-thinking',thinkingEffort:'extended',effort:'high',available:true,value:1,min:0,max:1,label:'High',display:'Sol High'}
  ];
  const model={id:'6.2',name:'Sol',available:true,levels};
  const binding=L.assign({model:'Sol',key:'key'},levels[1],model);
  const href='https://chatgpt.com/c/test';
  let messages=[],handler,result,notices=[],selected=0,opens=0,moves=0,opened=false,reads=0,reactAvailable=true,changedOptions=false,displayMismatch=false,loseFocus=false,focused=true;
  const selectedModel=()=>({versionId:'6.2',slug:'sol-thinking',thinkingEffort:levels[selected].thinkingEffort});
  const state={selected:{versionId:'6.2',slug:'sol-thinking',thinkingEffort:'extended'},rowId:'6.2',effort:'high',menuOpen:false};
  const good={ok:true,stage:'complete',changed:true,state,timings:{completeMs:20},durationMs:35};
  result=good;
  const button={isConnected:true,focus(){},getAttribute:k=>k==='aria-expanded'?String(opened):k==='data-selected-reasoning-effort'?levels[selected].effort:null};
  const stateDOM=()=>({...levels[selected],model:model.name,...(displayMismatch?{display:'Unknown label'}:{})});
  const picker={FAST:{poll:16,settle:32},button:()=>button,disabled:()=>false,
    simple:async guard=>{guard();if(!opened)opens++;opened=true;},
    stableState:async(guard,predicate)=>{guard();const s=stateDOM();if(!predicate(s))throw Error('Reasoning state did not settle.');return s;},
    choose:async(name,guard)=>{guard();assert.equal(name,model.name);return stateDOM();},
    move:async(value,guard)=>{guard();moves++;selected=value;return stateDOM();},
    close:async(timing,guard)=>{guard?.();opened=false;},
    restore:async(original,guard)=>{guard();selected=original.value;}
  };
  const element=()=>({style:{},setAttribute(){},remove(){},attachShadow:()=>({append(box){notices.push(box.textContent);}})});
  const doc={visibilityState:'visible',hasFocus:()=>focused,querySelector:()=>null,addEventListener(){},activeElement:button,
    createElement:element,documentElement:{append(){}}};
  const api={runtime:{onMessage:{addListener:fn=>handler=fn},sendMessage:async msg=>{
    messages.push(msg.type);
    if(msg.type==='model-switcher-read-react'){
      reads++;return reactAvailable?{ok:true,models:changedOptions?[]:[model],selected:selectedModel()}:{ok:false,error:'React unavailable'};
    }
    assert.equal(msg.type,'model-switcher-switch-react');
    assert.equal(msg.request.href,href);assert.equal(msg.request.versionId,model.id);
    assert.equal(msg.request.slug,levels[1].slug);assert.equal(msg.request.thinkingEffort,levels[1].thinkingEffort);
    assert(msg.request.expiresAt>Date.now());
    if(loseFocus)focused=false;
    return result;
  }},storage:{local:{get:async()=>({catalog:{models:[model]},bindings:[binding]})},onChanged:{addListener(){}}}};
  let serial=0;
  // Do not execute automatic scan timers; the shortcut is the only operation under test.
  const context={location:{href,pathname:'/c/test'},document:doc,window:{addEventListener(){}},navigator:{},browser:api,
    ModelPicker:picker,ModelSwitcherLevels:L,ModelSwitcherPresentation:{start(){return {stop(){}};}},
    performance,Date,console,setTimeout:()=>++serial,clearTimeout(){},setInterval(){}};
  vm.createContext(context);
  const code=fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','content.js'),'utf8').replace(/\}\)\(\);\s*$/,'globalThis.testApply=apply;})();');
  vm.runInContext(code,context);await Promise.resolve();await Promise.resolve();
  const live=async()=>(await handler({type:'model-switcher-current-scan'})).lastShortcut;
  const run=async()=>{await context.testApply(binding);assert.equal(opened,false);return live();};
  let m=await run();
  assert.equal(messages.length,1);assert.equal(m.stage,'complete');assert.equal(m.mode,'direct React');assert.equal(m.pageMs,35);assert.equal(opens,0);
  result={...good,alreadySelected:true,changed:false};m=await run();
  assert.equal(messages.length,2);assert.equal(m.stage,'already selected');assert.equal(opens,0);
  // A nominally successful result with mismatched committed state is a failure.
  result={...good,state:{...state,selected:{...state.selected,thinkingEffort:'standard'}}};m=await run();
  assert.equal(m.mode,'DOM fallback');assert.equal(m.stage,'complete');assert.equal(m.fallback.verification,'committed React');
  assert.equal(selected,1);assert.equal(moves,1);assert.equal(opens,1);assert.equal(notices.length,0);
  // A direct operation may already have succeeded despite returning failure.
  result={ok:false,stage:'verify committed selection',changed:true,error:'Not confirmed'};m=await run();
  assert.equal(m.stage,'already selected');assert.equal(moves,1);assert.equal(m.directError,'Not confirmed');assert.equal(m.changed,true);
  // No usable React props: native picker confirms label, exact position,
  // reasoning and selected row after reopening.
  reactAvailable=false;selected=0;m=await run();
  assert.equal(m.stage,'complete');assert.equal(m.fallback.verification,'reopened DOM');assert.equal(selected,1);assert.equal(moves,2);
  // Stale visible label is not accepted; restoration returns to original.
  selected=0;displayMismatch=true;m=await run();
  assert.equal(m.stage,'failed');assert.equal(selected,0);assert.match(m.error,/settle/);displayMismatch=false;
  // An available live catalog that says the target disappeared must block DOM.
  reactAvailable=true;changedOptions=true;let oldOpens=opens;m=await run();
  assert.equal(m.stage,'failed');assert.equal(opens,oldOpens);assert.match(m.error,/options changed/);changedOptions=false;
  // A pending callback timeout / focus change must not replay a selection.
  result={ok:false,error:'Picker callback timed out.',changed:true};m=await run();
  assert.equal(m.stage,'failed');assert.equal(opens,oldOpens);assert.match(m.error,/unresolved/);
  result={ok:false,error:'Not confirmed',changed:false};loseFocus=true;m=await run();
  assert.equal(m.stage,'failed');assert.equal(opens,oldOpens);assert.match(m.error,/focus lost/);
  console.log('PASS: direct fast path, fallback after mismatch, already-selected detection, independent DOM verification, stale catalog, cancellation and pending callback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
