/* Writes run from the extension background context, not from chatgpt.com. */
(() => {
  const api=globalThis.browser||globalThis.chrome;
  const store=globalThis.ModelSwitcherStorage;
  // Serialized by scripting.executeScript. Keep this function self-contained.
  // Read only UI-bound picker props in the page world; never call callbacks.
  function readReactPicker() {
    const fail=(stage,error)=>({ok:false,stage,error});
    if(location.origin!=='https://chatgpt.com')return fail('wrong origin','Not ChatGPT.');
    const selector='[data-composer-model-picker] button[data-composer-navigation-target="reasoning"]';
    const visible=b=>b.isConnected&&b.getClientRects().length;
    const primary=[...document.querySelectorAll(selector)];
    const fallback=[...document.querySelectorAll('[data-composer-model-picker] button[aria-haspopup="menu"]')];
    const visiblePrimary=primary.filter(visible), visibleFallback=fallback.filter(visible);
    const buttons=visiblePrimary.length?visiblePrimary:visibleFallback;
    if(buttons.length!==1)return {...fail('waiting for picker','Expected one visible model picker; found '+buttons.length+'.'),
      pickerCounts:{primary:primary.length,visiblePrimary:visiblePrimary.length,fallback:fallback.length,visibleFallback:visibleFallback.length,
        containers:document.querySelectorAll('[data-composer-model-picker]').length}};
    const b=buttons[0];
    const key=Object.keys(b).find(k=>k.startsWith('__reactFiber$'));
    if(!key)return fail('waiting for React','React Fiber not visible in page world.');
    // DOM expandos may point to the previous committed tree after an update.
    let fiber=b[key], root=fiber;
    for(let i=0;root?.return&&i<200;i++)root=root.return;
    if(root?.stateNode?.current && root.stateNode.current!==root && fiber.alternate)fiber=fiber.alternate;
    let list=null, modelProps=null;
    for(let i=0;fiber&&i<100;i++,fiber=fiber.return){
      const p=fiber.memoizedProps;
      if(!p)continue;
      if(!list && Array.isArray(p.modelListConfig?.options))list=p;
      if(!modelProps && Array.isArray(p.models?.versionOptions) && Object.hasOwn(p,'selectedModel'))modelProps=p;
      if(list&&modelProps)break;
    }
    if(!list||!modelProps)return fail('waiting for model data','Picker props not found.');
    if(modelProps.isLoading || modelProps.selectionBusy || list.powerSelectionDisabled && !list.modelListConfig.options.length)
      return fail('waiting for model data','Picker data is loading.');
    const rows=list.modelListConfig.options;
    const versions=modelProps.models.versionOptions;
    if(!rows.length||rows.length>100||versions.length>100)return fail('invalid catalog','Unexpected model count.');
    const str=x=>typeof x==='string' && x.length<=200 && x.length>0;
    const effortMap={min:'low',standard:'medium',extended:'high',xhigh:'xhigh',max:'max'};
    const models=[];
    const ids=new Set();
    for(const row of rows){
      if(!str(row.id)||!str(row.label)||ids.has(row.id)||typeof row.disabled!=='boolean')
        return fail('invalid catalog','Invalid or duplicate model row.');
      ids.add(row.id);
      const candidates=versions.filter(v=>v.id===row.id);
      if(candidates.length!==1)return fail('waiting for model data','Model version does not match picker row.');
      const v=candidates[0];
      if(!Array.isArray(v.options)||!v.options.length||v.options.length>30)
        return fail('invalid catalog','Unexpected reasoning options.');
      const levelIds=new Set(), levels=[];
      for(let index=0;index<v.options.length;index++){
        const option=v.options[index], native=option.thinkingEffort??null;
        const label=option.selectedLabel||option.title;
        const prefix=option.selectedDisplayVersion||option.versionLabel||v.shortLabel||v.label;
        if(!str(option.slug)||!str(label)||!str(prefix)||(native!==null&&!str(native))||typeof option.isAvailable!=='boolean')
          return fail('invalid catalog','Invalid reasoning option.');
        const levelId=JSON.stringify([option.slug,native]);
        if(levelIds.has(levelId))return fail('invalid catalog','Duplicate reasoning identity.');
        levelIds.add(levelId);
        levels.push({slug:option.slug,thinkingEffort:native,effort:native===null?'none':(effortMap[native]||native),
          label,display:prefix+' '+label,value:index,min:0,max:v.options.length-1,available:!row.disabled&&option.isAvailable});
      }
      models.push({id:row.id,name:row.label,available:!row.disabled&&levels.some(l=>l.available),
        group:typeof row.pickerGroupId==='string'?row.pickerGroupId.slice(0,100):null,levels});
    }
    if(!models.some(m=>m.available))return fail('waiting for model data','No available configurations.');
    const s=modelProps.selectedModel;
    const selected=s&&str(s.slug)&&str(s.versionId)&&(s.thinkingEffort==null||str(s.thinkingEffort))?
      {slug:s.slug,versionId:s.versionId,thinkingEffort:s.thinkingEffort??null}:null;
    return {ok:true,models,selected,route:location.pathname};
  }
  // Execute the complete selection inside the page world, using only live,
  // enabled UI options. Never construct a fake power selection or send a chat.
  // This function is serialized by scripting.executeScript.
  async function switchReactPicker(request) {
    const started=performance.now();
    const timings={}, trace=[], observations=[];
    const str=x=>typeof x==='string'&&x.length>0&&x.length<=200;
    const valid=request&&str(request.versionId)&&str(request.slug)&&
      (request.thinkingEffort===null||str(request.thinkingEffort))&&
      typeof request.href==='string'&&request.href.length<4096&&Number.isFinite(request.expiresAt);
    let stage='preflight', changed=false, last=null, lookup='not started';
    const now=()=>Math.round(performance.now()-started);
    const effortMap={min:'low',standard:'medium',extended:'high',xhigh:'xhigh',max:'max'};
    const wantedEffort=request?.thinkingEffort===null?'none':(effortMap[request?.thinkingEffort]||request?.thinkingEffort);
    const fail=message=>{throw Error(message);};
    function guard(){
      if(!valid || location.origin!=='https://chatgpt.com' || location.href!==request.href)
        fail('ChatGPT page changed or request is invalid.');
      if(Date.now()>=request.expiresAt)fail('Selection timed out.');
      if(document.visibilityState!=='visible'||!document.hasFocus())fail('ChatGPT tab is no longer active.');
      if(document.querySelector('button[data-testid="stop-button"],button[data-testid="stop-generating-button"]'))
        fail('Wait for the current response to finish.');
    }
    function missing(reason){lookup=reason;return null;}
    function getProps(){
      guard();
      const visible=b=>b.isConnected&&b.getClientRects().length;
      const primary=[...document.querySelectorAll('[data-composer-model-picker] button[data-composer-navigation-target="reasoning"]')].filter(visible);
      const buttons=primary.length?primary:[...document.querySelectorAll('[data-composer-model-picker] button[aria-haspopup="menu"]')].filter(visible);
      if(buttons.length!==1)return missing('visible pickers: '+buttons.length);
      const button=buttons[0];
      if(button.getAttribute('aria-expanded')!=='false')fail('Close the model picker first.');
      const disabled=button.getAttribute('data-disabled');
      if(button.disabled||button.getAttribute('aria-disabled')==='true'||(disabled!==null&&disabled!=='false')||
          button.closest?.('[inert]'))return missing('picker disabled or inert');
      const key=Object.keys(button).find(k=>k.startsWith('__reactFiber$'));
      if(!key)return missing('host Fiber unavailable');
      // Build hints from just TWO linear return chains. Do not recursively
      // follow alternates of every ancestor: that can fan out into stale
      // branches and exhaust a node limit even on a healthy page.
      const seed=button[key], hints=new Set(), roots=new Set();
      const chains=[seed,seed.alternate].filter(Boolean);
      const depths=[];
      for(const start of chains){
        const seen=new Set();let f=start;
        while(f&&!seen.has(f)&&seen.size<4096){
          seen.add(f);hints.add(f);
          if(f.alternate)hints.add(f.alternate);
          if(!f.return&&f.stateNode?.current)roots.add(f.stateNode.current);
          f=f.return;
        }
        depths.push(seen.size);
      }
      if(roots.size!==1)return missing('current root count: '+roots.size+'; chain depths: '+depths.join(','));
      const root=roots.values().next().value;
      // The exact mounted ancestry is established ONLY through child/sibling
      // links from root.current. Hints accelerate the normal case; if a
      // bailout/reparent left them incomplete, search the mounted tree with
      // a short time and node budget. No unrelated component props are read.
      function findPath(hintedOnly){
        const started=performance.now(), seen=new Set();
        const stack=[{node:root,parent:null}];
        let scanned=0;
        while(stack.length){
          const frame=stack.pop(), node=frame.node;
          if(seen.has(node))continue;
          seen.add(node);
          if((node===seed||node===seed.alternate)&&node.stateNode===button){
            const path=[];
            for(let f=frame;f;f=f.parent)path.push(f.node);
            return {path:path.reverse(),scanned};
          }
          if(++scanned>80000||performance.now()-started>35)return {scanned,limit:true};
          const preferred=[],other=[];
          let count=0;
          for(let child=node.child;child;child=child.sibling){
            if(++count>10000||performance.now()-started>35)return {scanned,limit:true};
            if(hints.has(child))preferred.push({node:child,parent:frame});
            else if(!hintedOnly)other.push({node:child,parent:frame});
          }
          // LIFO: try the hinted descendants first.
          for(let i=other.length-1;i>=0;i--)stack.push(other[i]);
          for(let i=preferred.length-1;i>=0;i--)stack.push(preferred[i]);
        }
        return {scanned};
      }
      let resolved=findPath(true), resolver='hinted';
      if(!resolved.path){
        resolved=findPath(false);resolver='mounted search';
      }
      if(!resolved.path)return missing('committed host '+(resolved.limit?'search limit':'not found')+'; visited: '+resolved.scanned+'; chain depths: '+depths.join(','));
      const path=resolved.path;
      let picker=null, model=null, staleReturnLinks=0;
      for(let i=path.length-1;i>=0;i--){
        const node=path[i], p=node.memoizedProps;
        if(i>0&&node.return!==path[i-1])staleReturnLinks++;
        if(!picker&&Array.isArray(p?.modelListConfig?.options)&&Array.isArray(p?.powerSelections))picker=p;
        if(!model&&Array.isArray(p?.models?.versionOptions)&&Object.hasOwn(p,'selectedModel'))model=p;
      }
      if(!picker||!model)return missing('picker props unavailable on committed path');
      lookup='committed path ('+resolver+')';
      const row=picker.modelListConfig.options.filter(r=>r.selected===true);
      const power=picker.selectedPowerSelection;
      const selected=model.selectedModel;
      last={
        selected:selected&&str(selected.slug)&&str(selected.versionId)?
          {versionId:selected.versionId,slug:selected.slug,thinkingEffort:selected.thinkingEffort??null}:null,
        rowId:row.length===1&&str(row[0].id)?row[0].id:null,
        powerId:str(power?.id)?power.id:null,
        effort:button.getAttribute('data-selected-reasoning-effort'),
        menuOpen:false,
        fiberPathDepth:path.length,
        returnChainDepths:depths,
        resolver,
        visitedFibers:resolved.scanned,
        staleReturnLinks,
        targetRowSelected:picker.modelListConfig.options.find(r=>r.id===request.versionId)?.selected===true,
        targetPowerCount:picker.powerSelections.filter(x=>x.model===request.slug&&x.reasoningEffort===wantedEffort&&x.isAvailable===true).length
      };
      const signature=JSON.stringify(last);
      if(observations.length<12&&signature!==observations.at(-1)?.signature)
        observations.push({atMs:now(),signature,state:last});
      return {button,picker,model};
    }
    async function waitFor(predicate,message){
      const start=performance.now();
      while(true){
        guard();
        const p=getProps();
        if(p&&!p.model.isLoading&&!p.model.selectionBusy&&predicate(p))return p;
        if(stage==='preflight'&&!p&&performance.now()-start>=500)fail(message+' '+lookup+'.');
        if(Date.now()+16>=request.expiresAt)fail(message);
        // No fixed settling delay: yield only while a render is pending.
        await new Promise(resolve=>setTimeout(resolve,16));
      }
    }
    function availableRow(p){
      const rows=p.picker.modelListConfig.options.filter(r=>r.id===request.versionId);
      const versions=p.model.models.versionOptions.filter(v=>v.id===request.versionId);
      if(rows.length!==1||rows[0].disabled!==false||versions.length!==1||
          !Array.isArray(versions[0].options))fail('Model unavailable. Rescan models.');
      const options=versions[0].options.filter(o=>o.slug===request.slug&&
        (o.thinkingEffort??null)===request.thinkingEffort);
      if(options.length!==1||options[0].isAvailable!==true)fail('Reasoning option unavailable. Rescan models.');
      return rows[0];
    }
    function powerTarget(p){
      const list=p.picker.powerSelections.filter(x=>x.model===request.slug&&x.reasoningEffort===wantedEffort);
      if(list.length!==1||list[0].isAvailable!==true||!str(list[0].id)||
          !Number.isInteger(list[0].powerSettingIndex)||list[0].powerSettingIndex<0)return null;
      return list[0];
    }
    const rowSelected=p=>availableRow(p).selected===true;
    function settledPower(p){
      const selected=p.picker.selectedPowerSelection;
      return !!selected&&str(selected.id)&&p.picker.powerSelections.filter(x=>x.id===selected.id).length===1&&
        p.button.getAttribute('data-selected-reasoning-effort')===selected.reasoningEffort;
    }
    function uiMatches(p){
      const target=powerTarget(p), selected=p.picker.selectedPowerSelection;
      return rowSelected(p)&&!!target&&selected?.id===target.id&&selected?.model===request.slug&&
        selected?.reasoningEffort===wantedEffort&&p.button.getAttribute('data-selected-reasoning-effort')===wantedEffort;
    }
    function committed(p){
      const s=p.model.selectedModel;
      return uiMatches(p)&&s?.versionId===request.versionId&&s?.slug===request.slug&&
        (s?.thinkingEffort??null)===request.thinkingEffort;
    }
    async function invoke(fn,...args){
      guard();
      if(typeof fn!=='function')fail('Required picker callback is unavailable.');
      changed=true;
      const call={stage,atMs:now(),returned:false};trace.push(call);
      let timer;
      try{
        // Call synchronously; if the app returns a promise, wait within this
        // request's deadline. Never send another action after a timeout.
        const value=fn(...args);
        await Promise.race([Promise.resolve(value),new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('Picker callback timed out.')),Math.max(0,request.expiresAt-Date.now()));
        })]);
      }finally{clearTimeout(timer);}
      call.returned=true;call.returnedAtMs=now();
      guard();
    }
    try{
      guard();
      let p=await waitFor(()=>true,'Picker not ready.');
      let row=availableRow(p);
      timings.preflightMs=now();
      if(committed(p))return {ok:true,alreadySelected:true,stage:'already selected',changed:false,timings,state:last,lookup,trace,observations:observations.map(({atMs,state})=>({atMs,state})),durationMs:now()};
      // Fail before mutation if the known completion sequence is unavailable.
      if(typeof p.picker.onSelectPower!=='function'||typeof p.picker.onCommitPower!=='function'||
          typeof p.picker.onSelectComplete!=='function'||(!row.selected&&typeof row.onSelect!=='function'))
        fail('Unsupported model picker callbacks.');
      if(!row.selected){
        if(p.picker.modelSelectionDisabled)fail('Model selection is disabled.');
        stage='select model';const t=now();
        await invoke(row.onSelect);
        // selectedModel is still the previously committed value at this stage.
        p=await waitFor(p=>rowSelected(p)&&!!powerTarget(p)&&settledPower(p),'Model selection not confirmed.');
        timings.chooseMs=now()-t;
      }
      stage='select reasoning';
      p=await waitFor(p=>rowSelected(p)&&!!powerTarget(p)&&settledPower(p),'Reasoning options not ready.');
      const target=powerTarget(p), previous=p.picker.selectedPowerSelection;
      if(!uiMatches(p)){
        if(p.picker.powerSelectionDisabled)fail('Reasoning selection is disabled.');
        if(!str(previous.id)||!p.picker.powerSelections.some(x=>x.id===previous.id))
          fail('Previous reasoning option is unknown.');
        const t=now();
        await invoke(p.picker.onSelectPower,target);
        p=await waitFor(uiMatches,'Reasoning selection not confirmed.');
        timings.reasoningMs=now()-t;
        stage='commit reasoning';
        const newPower=powerTarget(p);
        const oldPower=p.picker.powerSelections.filter(x=>x.id===previous.id);
        if(!newPower||oldPower.length!==1)fail('Reasoning options changed before commit.');
        const c=now();
        await invoke(p.picker.onCommitPower,newPower,oldPower[0]);
        p=await waitFor(uiMatches,'Reasoning commit not confirmed.');
        timings.commitMs=now()-c;
      }
      timings.visibleMs=now();
      stage='complete selection';
      const c=now();
      // This step commits the preview into the actual selectedModel.
      await invoke(p.picker.onSelectComplete);
      stage='verify committed selection';
      await waitFor(committed,'Committed model or reasoning did not match.');
      timings.completeMs=now()-c;
      return {ok:true,alreadySelected:false,stage:'complete',changed,timings,state:last,lookup,trace,observations:observations.map(({atMs,state})=>({atMs,state})),durationMs:now()};
    }catch(error){
      return {ok:false,stage,changed,error:String(error.message||error).slice(0,250),state:last,timings,lookup,trace,observations:observations.map(({atMs,state})=>({atMs,state})),durationMs:now()};
    }
  }
  api.runtime.onMessage.addListener((message,sender,sendResponse)=>{
    if(!['model-switcher-save-scan','model-switcher-read-react','model-switcher-switch-react'].includes(message?.type))return;
    if(sender?.id && sender.id!==api.runtime.id)return;
    if(sender?.url && !sender.url.startsWith('https://chatgpt.com/'))return;
    if(message.type==='model-switcher-read-react'||message.type==='model-switcher-switch-react'){
      if(!sender?.url?.startsWith('https://chatgpt.com/') || !Number.isInteger(sender?.tab?.id) || (sender.frameId!=null&&sender.frameId!==0))return;
      const switching=message.type==='model-switcher-switch-react';
      const request=message.request;
      if(switching){
        const str=x=>typeof x==='string'&&x.length>0&&x.length<=200;
        if(!request||!str(request.versionId)||!str(request.slug)||
          (request.thinkingEffort!==null&&!str(request.thinkingEffort))||
          typeof request.href!=='string'||!request.href.startsWith('https://chatgpt.com/')||
          request.href.length>=4096||!Number.isFinite(request.expiresAt)||
          request.expiresAt>Date.now()+8000||request.expiresAt<=Date.now()){
          sendResponse({ok:false,stage:'invalid selection request',error:'Invalid or expired model selection request.'});return;
        }
      }
      // Use the browser API, not an inline script or a DOM message bridge.
      const options={target:{tabId:sender.tab.id,frameIds:[0]},world:'MAIN',
        func:switching?switchReactPicker:readReactPicker};
      if(switching)options.args=[{versionId:request.versionId,slug:request.slug,thinkingEffort:request.thinkingEffort,
        href:request.href,expiresAt:request.expiresAt}];
      Promise.resolve().then(()=>api.scripting.executeScript(options)).then(results=>{
        const result=results?.find(x=>x.frameId===0)?.result;
        if(!result || store.size(result)>100000)throw Error('Missing or oversized page-world result.');
        sendResponse(result);
      }).catch(e=>sendResponse({ok:false,stage:'page world error',error:String(e.message||e).slice(0,300)}));
      return true;
    }
    const data=message.data||{};
    const payload={};
    if(data.catalog && typeof data.catalog==='object')payload.catalog=data.catalog;
    if(typeof data.scanStatus==='string')payload.scanStatus=data.scanStatus.slice(0,500);
    if(data.scanDiagnostic && typeof data.scanDiagnostic==='object')payload.scanDiagnostic=store.compactDiagnostic(data.scanDiagnostic);
    if(store.size(payload)>250000){sendResponse({ok:false,error:'Scan result unexpectedly large.'});return;}
    store.persist(api.storage.local,payload).then(result=>sendResponse({ok:true,...result}),
      error=>sendResponse({ok:false,error:error.message}));
    return true;
  });
})();
