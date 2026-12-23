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
  const previousSelection={...state.selected,thinkingEffort:'standard'};
  const good={ok:true,stage:'complete',changed:true,previousSelection,state,timings:{completeMs:20},durationMs:35};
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
  const element=()=>({
    style:{},children:[],setAttribute(){},remove(){this.removed=true;},
    append(...children){this.children.push(...children);},
    attachShadow(){const host=this;return {append(box){if(box.style?.background)notices.push({host,box});}};}
  });
  const banners=()=>notices.filter(n=>n.host.style.top==='50%');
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
  }},storage:{local:{get:async()=>({catalog:{models:[model]},bindings:[binding,{key:':S:A::Digit1',model:'',effort:''},{key:':S:A::Digit2',model:'Sol',effort:''}]})},onChanged:{addListener(){}}}};
  let serial=0;const tasks=new Map(),keyHandlers=[];
  // Do not execute automatic scan timers; the shortcut is the only operation under test.
  const context={location:{href,pathname:'/c/test'},document:doc,window:{addEventListener(name,fn){if(name==='keydown')keyHandlers.push(fn);}},navigator:{},browser:api,
    ModelPicker:picker,ModelSwitcherLevels:L,ModelSwitcherPresentation:{start(){return {stop(){}};}},
    performance,Date,console,setTimeout:(fn,delay)=>{tasks.set(++serial,{fn,delay});return serial;},clearTimeout:id=>tasks.delete(id),setInterval(){}};
  vm.createContext(context);
  const code=fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','content.js'),'utf8').replace(/\}\)\(\);\s*$/,'globalThis.testApply=apply;})();');
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','banner-assets.js'),'utf8'),context);
  vm.runInContext(code,context);await Promise.resolve();await Promise.resolve();
  for(const code of ['Digit1','Digit2']){
    const event={isTrusted:true,shiftKey:true,altKey:true,code,
      preventDefault(){assert.fail('Unassigned shortcut intercepted');},
      stopImmediatePropagation(){assert.fail('Unassigned shortcut stopped');}};
    keyHandlers.at(-1)(event);
  }
  assert.equal(messages.length,0);
  assert.equal(notices.length,0);
  const live=async()=>(await handler({type:'model-switcher-current-scan'})).lastShortcut;
  const run=async()=>{await context.testApply(binding);assert.equal(opened,false);return live();};
  // Before verification returns, there must not be a success banner.
  let resolveResult;
  result=new Promise(resolve=>{resolveResult=resolve;});
  const pending=run();
  await Promise.resolve();
  assert.equal(banners().length,0);
  resolveResult(good);
  let m=await pending;
  assert.equal(banners().length,1);
  const first=banners()[0];
  assert.equal(first.box.children[1].textContent,'Sol High');
  assert.match(first.box.children[0].innerHTML,/<svg/);
  assert.match(first.box.style.font,/200 54.4px/);
  assert.equal(first.box.style.background,'rgba(80, 80, 80, .85)');
  assert.equal(first.host.style.transform,'translate(-50%, -50%)');
  assert.equal(first.host.style.pointerEvents,'none');
  const removal=[...tasks.values()].find(t=>t.delay===1400);
  assert(removal);removal.fn();assert(first.host.removed);
  assert.equal(messages.length,1);assert.equal(m.stage,'complete');assert.equal(m.mode,'direct React');assert.equal(m.pageMs,35);assert.equal(opens,0);
  result={...good,previousSelection:state.selected,alreadySelected:true,changed:false};m=await run();
  assert.equal(messages.length,2);assert.equal(m.stage,'already selected');assert.equal(opens,0);assert.equal(banners().length,1);
  // Even a completed callback sequence cannot notify if the committed identity was unchanged.
  result={...good,previousSelection:state.selected};m=await run();assert.equal(banners().length,1);
  // A nominally successful result with mismatched committed state is a failure.
  result={...good,state:{...state,selected:{...state.selected,thinkingEffort:'standard'}}};m=await run();
  assert.equal(m.mode,'DOM fallback');assert.equal(m.stage,'complete');assert.equal(m.fallback.verification,'committed React');
  assert.equal(selected,1);assert.equal(moves,1);assert.equal(opens,1);assert.equal(banners().length,2);
  // A direct operation may already have succeeded despite returning failure.
  result={ok:false,stage:'verify committed selection',changed:true,previousSelection,error:'Not confirmed'};m=await run();
  assert.equal(m.stage,'already selected');assert.equal(moves,1);assert.equal(m.directError,'Not confirmed');assert.equal(m.changed,true);assert.equal(banners().length,3);
  // Without evidence of the original committed state, a verified no-op is silent.
  result={ok:false,stage:'verify committed selection',changed:true,error:'Not confirmed'};m=await run();
  assert.equal(m.stage,'already selected');assert.equal(banners().length,3);
  // No usable React props: native picker confirms label, exact position,
  // reasoning and selected row after reopening.
  reactAvailable=false;selected=0;m=await run();
  assert.equal(m.stage,'complete');assert.equal(m.fallback.verification,'reopened DOM');assert.equal(selected,1);assert.equal(moves,2);assert.equal(banners().length,4);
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
  assert.equal(banners().length,4);
  console.log('PASS: verified switch banner, no-op suppression, direct fast path, fallback after mismatch, already-selected detection, independent DOM verification, stale catalog, cancellation and pending callback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
