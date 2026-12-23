const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources',f),'utf8');

(async()=>{
  let handler,calls=0;
  let actions=[],persist=true;
  const href='https://chatgpt.com/c/test';
  const effortMap={standard:'medium',extended:'high',min:'low'};
  const versions=[
    {id:'Terra',options:[{slug:'terra',thinkingEffort:'standard'},{slug:'terra',thinkingEffort:'extended'}]},
    {id:'6.2',options:[{slug:'sol',thinkingEffort:null},{slug:'sol-thinking',thinkingEffort:'standard'},{slug:'sol-thinking',thinkingEffort:'extended'}]},
    {id:'latest',options:[{slug:'sol-thinking',thinkingEffort:'extended'},{slug:'astra',thinkingEffort:'extended'}]}
  ];
  for(const v of versions)for(const o of v.options)o.isAvailable=true;
  const model={models:{versionOptions:versions},selectedModel:null};
  const picker={modelListConfig:{options:[]},powerSelections:[],selectedPowerSelection:null};
  let render=()=>{};
  const defer=(fn)=>setTimeout(()=>{fn();render();},8);
  let effort=null;
  function setPower(power){picker.selectedPowerSelection=power;effort=power.reasoningEffort;}
  const rows=versions.map(v=>({id:v.id,disabled:false,selected:false,onSelect(){
    actions.push('model');defer(()=>preview(v.id));
  }}));
  picker.modelListConfig.options=rows;
  function preview(id){
    rows.forEach(r=>r.selected=r.id===id);
    picker.powerSelections=versions.find(v=>v.id===id).options.map((o,i)=>({
      id:o.slug+':'+o.thinkingEffort,model:o.slug,reasoningEffort:o.thinkingEffort===null?'none':effortMap[o.thinkingEffort],
      powerSettingIndex:i,isAvailable:o.isAvailable,thinkingEffort:o.thinkingEffort
    }));
    setPower(picker.powerSelections.find(p=>p.reasoningEffort==='medium')||picker.powerSelections[0]);
  }
  function commit(){
    model.selectedModel={versionId:rows.find(r=>r.selected).id,slug:picker.selectedPowerSelection.model,
      thinkingEffort:picker.selectedPowerSelection.thinkingEffort};
  }
  picker.onSelectPower=target=>{
    actions.push('power');assert(picker.powerSelections.includes(target));defer(()=>setPower(target));
  };
  picker.onCommitPower=(target,previous)=>{
    actions.push('commit');assert(picker.powerSelections.includes(target));assert(picker.powerSelections.includes(previous));
    assert.equal(target,picker.selectedPowerSelection);assert.notEqual(previous,target);
  };
  picker.onSelectComplete=()=>{actions.push('complete');if(persist)defer(commit);};
  preview('Terra');commit();
  // React can share a host Fiber between both committed and previous trees.
  // Simulate alternate roots on EVERY render, with the shared host's return
  // link pointing into the previous tree and stale callbacks there.
  const rootState={};
  const roots=[{stateNode:rootState,return:null},{stateNode:rootState,return:null}];
  roots[0].alternate=roots[1];roots[1].alternate=roots[0];
  const modelNodes=roots.map(r=>({return:r}));
  const pickerNodes=modelNodes.map(m=>({return:m}));
  for(let i=0;i<2;i++){
    roots[i].child=modelNodes[i];modelNodes[i].child=pickerNodes[i];
    modelNodes[i].alternate=modelNodes[1-i];pickerNodes[i].alternate=pickerNodes[1-i];
  }
  // A deep provider tree exceeds BOTH the 0.3.1 ancestor budget (600
  // combined nodes) and its 200-level walk. Build real child/return links.
  let parents=roots.slice();
  for(let i=0;i<380;i++){
    const next=parents.map(parent=>({return:parent}));
    next[0].alternate=next[1];next[1].alternate=next[0];
    parents.forEach((parent,j)=>parent.child=next[j]);
    parents=next;
  }
  parents.forEach((parent,i)=>{parent.child=modelNodes[i];modelNodes[i].return=parent;});
  let expectedStale=1;
  const host={};
  const button={isConnected:true,getClientRects:()=>[1],getAttribute:k=>k==='aria-expanded'?'false':k==='data-selected-reasoning-effort'?effort:null,
    closest:()=>null,__reactFiber$test:host,
    click(){throw Error('Clicked');},focus(){throw Error('Focused');},dispatchEvent(){throw Error('Dispatched event');}};
  host.stateNode=button;
  pickerNodes.forEach(p=>p.child=host);
  let active=1;
  const staleCallback=()=>{throw Error('Called a stale callback!');};
  render=()=>{
    active=1-active;rootState.current=roots[active];
    modelNodes[active].memoizedProps=model;pickerNodes[active].memoizedProps=picker;
    const old=1-active;
    modelNodes[old].memoizedProps={...model,selectedModel:{...model.selectedModel}};
    pickerNodes[old].memoizedProps={...picker,modelListConfig:{options:rows.map(r=>({...r,onSelect:staleCallback}))},
      onSelectPower:staleCallback,onCommitPower:staleCallback,onSelectComplete:staleCallback};
    host.return=pickerNodes[old];
  };
  render();
  const page={document:{querySelector:()=>null,querySelectorAll:()=>[button],visibilityState:'visible',hasFocus:()=>true},
    location:{origin:'https://chatgpt.com',href},performance,Date,setTimeout,clearTimeout};
  const browser={runtime:{id:'local',onMessage:{addListener:fn=>handler=fn}},
    scripting:{executeScript:async o=>{
      calls++;assert.equal(o.world,'MAIN');assert.deepEqual(Array.from(o.target.frameIds),[0]);
      const result=await vm.runInNewContext('('+o.func.toString()+')('+JSON.stringify(o.args[0])+')',page);
      return [{frameId:0,result}];
    }},storage:{local:{}}};
  const ctx=vm.createContext({browser,TextEncoder,Date});
  vm.runInContext(read('scan-storage.js'),ctx);vm.runInContext(read('background.js'),ctx);
  const sender={id:'local',url:href,tab:{id:5},frameId:0};
  const request=(versionId,slug,thinkingEffort,ms=1000)=>new Promise(resolve=>{
    handler({type:'model-switcher-switch-react',request:{versionId,slug,thinkingEffort,href,expiresAt:Date.now()+ms}},sender,resolve);
  });
  const switchTo=async(id,slug,native,expected)=>{
    const before={...model.selectedModel};
    actions=[];const r=await request(id,slug,native);assert(r.ok,JSON.stringify(r));
    assert.deepEqual(JSON.parse(JSON.stringify(r.previousSelection)),before);
    assert.deepEqual(actions,expected);assert.equal(r.state.selected.versionId,id);
    assert.equal(r.state.selected.slug,slug);assert.equal(r.state.selected.thinkingEffort,native);
    assert.equal(r.state.menuOpen,false);assert.equal(r.changed,expected.length>0);
    assert.equal(r.state.staleReturnLinks,expectedStale);assert.equal(r.trace.length,expected.length);
    assert(r.state.fiberPathDepth>380);
    return r;
  };
  assert.equal((await switchTo('6.2','sol-thinking','extended',['model','power','commit','complete'])).state.resolver,'hinted');
  assert((await switchTo('6.2','sol-thinking','extended',[])).alreadySelected);
  await switchTo('6.2','sol-thinking','standard',['power','commit','complete']);
  await switchTo('Terra','terra','standard',['model','complete']);
  await switchTo('6.2','sol',null,['model','power','commit','complete']);
  await switchTo('latest','astra','extended',['model','power','commit','complete']);
  await switchTo('latest','sol-thinking','extended',['power','commit','complete']);
  // A second host variant may be the expando while its alternate is mounted.
  const previousHost={stateNode:button,return:pickerNodes[1-active],alternate:host};
  host.alternate=previousHost;button.__reactFiber$test=previousHost;
  await switchTo('Terra','terra','extended',['model','power','commit','complete']);
  await switchTo('latest','sol-thinking','extended',['model','complete']);
  button.__reactFiber$test=host;
  // Actual mounted path includes a wrapper not reachable by stale return
  // links or their alternates. Hints miss it; bounded mounted search finds it.
  for(let i=0;i<2;i++)parents[i].child={return:parents[i],child:modelNodes[i]};
  expectedStale=2;
  assert.equal((await switchTo('Terra','terra','standard',['model','complete'])).state.resolver,'mounted search');
  await switchTo('latest','sol-thinking','extended',['model','complete']);
  actions=[];rows[0].disabled=true;
  assert.equal((await request('Terra','terra','standard')).ok,false);assert.deepEqual(actions,[]);
  rows[0].disabled=false;versions[0].options[0].isAvailable=false;
  assert.equal((await request('Terra','terra','standard')).ok,false);assert.deepEqual(actions,[]);
  versions[0].options[0].isAvailable=true;
  persist=false;const failed=await request('6.2','sol-thinking','extended',200);
  assert.equal(failed.ok,false);assert.equal(failed.stage,'verify committed selection');assert.equal(failed.changed,true);
  assert.deepEqual(actions,['model','power','commit','complete']);assert.equal(failed.state.selected.versionId,'latest');assert.equal(failed.previousSelection.versionId,'latest');
  const before=calls;
  assert.equal(handler({type:'model-switcher-switch-react'},{...sender,frameId:2},()=>{}),undefined);
  assert.equal(handler({type:'model-switcher-switch-react'},{...sender,url:'https://example.com/'},()=>{}),undefined);
  assert.equal((await request('6.2','sol-thinking','extended',-1)).stage,'invalid selection request');
  assert.equal(calls,before);
  console.log('PASS: direct cross-model, effort-only, instant, duplicate effort IDs, no-op, current Fiber, unavailable options and uncommitted preview.');
})().catch(err=>{console.error(err);process.exitCode=1;});
