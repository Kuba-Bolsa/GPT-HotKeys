(() => {
  'use strict';
  const api = globalThis.browser || globalThis.chrome;
  const picker = globalThis.ModelPicker;
  const levels = globalThis.ModelSwitcherLevels;
  let bindings = [], catalog = null, busy = false, scanPending = false, lastActivity = Date.now();
  let presentation = null, pendingRestore = null, interruptedScans=0, resumeScan=null;
  let toastTimer, toastHost, scanTimer, scanAttempts=0, nextScan=Date.now()+3500, lastURL=location.href, readySince=0, readyButton=null, pendingSince=Date.now(), pendingReported=false;
  const shortcutId = e => [e.ctrlKey?'C':'', e.shiftKey?'S':'', e.altKey?'A':'', e.metaKey?'M':'',e.code].join(':');
  function toast(message, error=false, modelSwitch=false) {
    clearTimeout(toastTimer);
    toastHost?.remove();
    toastHost = document.createElement('div');
    const root = toastHost.attachShadow({mode:'closed'});
    const box = document.createElement('div');
    box.textContent = message;
    box.setAttribute('role','status');
    Object.assign(box.style, {font:'14px system-ui',background:error?'#8f2929':'#252525',color:'#fff',padding:'12px 18px',borderRadius:'12px',boxShadow:'0 6px 24px #0004',maxWidth:'460px'});
    Object.assign(toastHost.style,{position:'fixed',bottom:'24px',left:'50%',transform:'translateX(-50%)',zIndex:'2147483647',pointerEvents:'none'});
    if(modelSwitch){
      const style=document.createElement('style');
      style.textContent=globalThis.GPTHotKeysBannerAssets.fontFace;
      root.append(style);
      const icon=document.createElement('span');
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML=globalThis.GPTHotKeysBannerAssets.icon;
      Object.assign(icon.style,{display:'inline-flex',width:'54px',height:'54px',flex:'0 0 54px'});
      const label=document.createElement('span');
      label.textContent=message;
      box.textContent='';
      box.append(icon,label);
      Object.assign(box.style,{
        display:'flex',alignItems:'center',justifyContent:'center',gap:'24px',
        font:'200 54.4px/1.2 GHKInter, Inter, system-ui',background:'rgba(80, 80, 80, .85)',
        padding:'47.6px 74.8px',borderRadius:'40.8px',textAlign:'center',
        maxWidth:'min(90vw, 1088px)',boxSizing:'border-box',overflowWrap:'anywhere',
        boxShadow:'0 10px 36px rgba(0,0,0,.2)'
      });
      Object.assign(toastHost.style,{top:'50%',bottom:'auto',width:'max-content',maxWidth:'90vw',transform:'translate(-50%, -50%)'});
    }
    root.append(box); document.documentElement.append(toastHost);
    toastTimer = setTimeout(()=>toastHost?.remove(),modelSwitch?1400:error?5000:1800);
  }
  // A content script cannot reliably write storage.local on every Safari
  // version. Keep progress locally and send the completed result to background.
  const scanMemory={scanStatus:'Waiting for catalog…',scanDiagnostic:null,catalog:null,updatedAt:0,persisted:true};
  function progress(data) {
    Object.assign(scanMemory,data,{updatedAt:Date.now()});
  }
  async function writeScan(data) {
    progress({...data,saving:true});
    const scanId=data.scanDiagnostic?.scanId;
    const stillCurrent=()=>!scanId||scanMemory.scanDiagnostic?.scanId===scanId;
    let timer;
    try{
      const answer=await Promise.race([
        api.runtime.sendMessage({type:'model-switcher-save-scan',data}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Background storage timed out.')),4000);})
      ]);
      if(!answer?.ok || !answer.catalogSaved || !answer.statusSaved || (data.scanDiagnostic && !answer.diagnosticSaved)){
        throw Error(answer?.errors?.join('; ') || answer?.error || 'Background could not save scan.');
      }
      if(stillCurrent()){scanMemory.persisted=true;delete scanMemory.storageError;}
    } catch(e) {
      if(stillCurrent()){scanMemory.persisted=false;scanMemory.storageError=e.message;}
      console.warn('GPT Hotkeys: scan storage unavailable',e.message);
    } finally {clearTimeout(timer);if(stillCurrent())scanMemory.saving=false;}
  }
  const saveStatus = message => writeScan({scanStatus:message});
  function pageKind() {
    const path=location.pathname;
    if(path==='/') return 'Home';
    if(path.includes('/project') || path.startsWith('/g/')) return 'Project / GPT';
    if(path.startsWith('/c/')) return 'Conversation';
    return 'Other ChatGPT page';
  }
  // Diagnostic scanner retained for manual testing; automatic discovery uses React.
  function queueDOMScan(delay=3500) {
    if(!pendingRestore){interruptedScans=0;resumeScan=null;}
    scanPending=true; scanAttempts=0; nextScan=Date.now()+delay;
    readySince=0; readyButton=null; pendingSince=Date.now(); pendingReported=false;
    scheduleDOMScan();
  }
  function snapshot(menu) {
    return picker.rows(menu).map(el=>({
      name:picker.text(el),available:!picker.disabled(el),
      checked:el.getAttribute('aria-checked'),
      ariaDisabled:el.getAttribute('aria-disabled'),
      dataDisabled:el.getAttribute('data-disabled'),
      blocked:picker.blockedReasons(el)
    }));
  }
  async function stableRows(guard, report) {
    let signature='', since=0;
    return picker.waitFor(()=>{
      const m=picker.menu();
      if(!m) {signature='';since=0;return null;}
      const rows=snapshot(m);
      report.rows=rows;
      const current=JSON.stringify(rows);
      if(signature!==current){signature=current;since=Date.now();return null;}
      return rows.some(r=>r.available) && Date.now()-since>=650 ? rows : null;
    },'Model list not ready or all models unavailable.',guard,6500);
  }
  const generating = () => !!document.querySelector('button[data-testid="stop-button"],button[data-testid="stop-generating-button"]');
  function contextReason(url) {
    if(location.href!==url)return 'navigation';
    if(document.visibilityState!=='visible')return 'hidden tab';
    if(!document.hasFocus())return 'focus lost';
    if(generating())return 'reply generating';
    return null;
  }
  function contextError(reason) {
    const error=Error('Scan interrupted: '+reason+'.');
    error.reason=reason;
    return error;
  }
  function begin(recovery=null) {
    if (busy) throw Error('Switcher busy.');
    const reason=contextReason(location.href);
    if(reason)throw contextError(reason);
    if (picker.button()?.getAttribute('aria-expanded') === 'true' &&
        (!recovery || !recovery.ownedMenu || picker.menu()!==recovery.ownedMenu))
      throw Error('Close the model picker first.');
    const url = location.href, focus = recovery?.focus || document.activeElement;
    const guard = () => {
      const current=contextReason(url);
      if(current)throw contextError(current);
    };
    busy = true;
    presentation = globalThis.ModelSwitcherPresentation?.start(picker.button);
    return {guard,focus,url};
  }
  async function finish(ctx) {
    try {
      if (!contextReason(ctx.url) && !ctx.cancelled?.()) await picker.close(ctx.timing,ctx.guard);
    } finally {
      presentation?.stop(); presentation=null;
      if(!ctx.keepBusy)busy = false;
      if (ctx.focus?.isConnected && !contextReason(ctx.url) && !ctx.cancelled?.())
        ctx.focus.focus({preventScroll:true});
    }
  }
  function checkpointRestore(ctx,original,diagnostic,result,reason,retry) {
    if(location.href!==ctx.url)return false;
    pendingRestore={url:ctx.url,focus:ctx.focus,original,diagnostic,result,ownedMenu:picker.menu(),
      retry};
    diagnostic.stage='restore deferred';
    diagnostic.interruption=reason;
    progress({scanStatus:'Scan paused. Return to ChatGPT to restore the previous model.',scanDiagnostic:diagnostic});
    scanPending=true;
    nextScan=Date.now()+1500;
    return true;
  }
  async function publish(result,diagnostic) {
    diagnostic.stage='complete';
    delete diagnostic.currentModel; delete diagnostic.currentPosition;
    delete diagnostic.error; delete diagnostic.interruption;
    catalog=result;resumeScan=null;interruptedScans=0;
    await writeScan({catalog:result,scanStatus:'Scan complete.',scanDiagnostic:diagnostic});
  }
  async function recover() {
    const pending=pendingRestore;
    if(!pending)return;
    if(location.href!==pending.url){
      pendingRestore=null;resumeScan=null;
      pending.diagnostic.stage='restore abandoned';
      pending.diagnostic.error='Conversation changed before restoration. Check your model.';
      await writeScan({scanStatus:pending.diagnostic.error,scanDiagnostic:pending.diagnostic});
      toast(pending.diagnostic.error,true);
      scanPending=false;
      return;
    }
    let ctx;
    try{
      ctx=begin(pending);
      progress({scanStatus:'Restoring previous model…',scanDiagnostic:pending.diagnostic});
      await picker.restore(pending.original,ctx.guard);
    } catch(e) {
      // Focus can be lost again while restoring. Retain the same checkpoint.
      if(contextReason(pending.url)){
        pending.ownedMenu=picker.menu();
        pending.diagnostic.stage='restore deferred';
        pending.diagnostic.interruption=contextReason(pending.url);
        progress({scanStatus:'Scan paused. Return to ChatGPT to restore the previous model.',scanDiagnostic:pending.diagnostic});
        scanPending=true;nextScan=Date.now()+1500;
        return;
      }
      pendingRestore=null;resumeScan=null;scanPending=false;
      pending.diagnostic.stage='restore failed';pending.diagnostic.error=e.message;
      await writeScan({scanStatus:'Could not restore previous model. Check your selection.',scanDiagnostic:pending.diagnostic});
      toast('Could not restore previous model. Check your selection.',true);
      return;
    } finally {
      if(ctx){
        try{await finish(ctx);}catch(e){
          pending.diagnostic.cleanupError=e.message;
        }
      }
    }
    pendingRestore=null;
    if(pending.result){
      await publish(pending.result,pending.diagnostic);
    }else if(pending.retry){
      interruptedScans++;
      scanPending=true;nextScan=Date.now()+3000;
      progress({scanStatus:'Previous model restored. Resuming scan…',scanDiagnostic:pending.diagnostic});
    }else{
      resumeScan=null;
      pending.diagnostic.stage='interrupted';
      await writeScan({scanStatus:'Scan interrupted. Previous model restored. Rescan when ready.',scanDiagnostic:pending.diagnostic});
      scanPending=false;
    }
  }
  async function scanDOM() {
    const ctx = begin();
    let original, result, failure, deferred=false;
    const diagnostic={page:pageKind(),version:'1.0.0',attempt:scanAttempts+1,rows:[],levels:[],stage:'open'};
    let retryable=false;
    const startedActivity=lastActivity;
    const scanGuard=()=>{ctx.guard(); if(lastActivity!==startedActivity) throw contextError('user activity');};
    try {
      progress({scanStatus:'Scanning models…',scanDiagnostic:diagnostic});
      await picker.simple(scanGuard);
      original = await picker.stableState(scanGuard);
      diagnostic.stage='opening advanced model list';
      retryable=true;
      await picker.advanced(scanGuard);
      diagnostic.stage='waiting for models';
      const names=await stableRows(scanGuard,diagnostic);
      diagnostic.view=picker.view(picker.menu());
      retryable=false;
      diagnostic.stage='enumerating levels';
      if (!names.length || new Set(names.map(x=>x.name)).size !== names.length)
        throw Error('Ambiguous model list.');
      const fingerprint=JSON.stringify(names.map(r=>[r.name,r.available]));
      const previous=resumeScan?.url===ctx.url && resumeScan.fingerprint===fingerprint?resumeScan:null;
      const models = [];
      const completed=previous?.completed||[];
      resumeScan={url:ctx.url,fingerprint,completed:[]};
      for (const entry of names) {
        scanGuard();
        const item = {name:entry.name,available:entry.available,levels:[]};
        models.push(item);
        if (!entry.available) continue;
        const saved=completed.find(m=>m.name===entry.name);
        if(saved){
          item.levels=saved.levels;
          resumeScan.completed.push(item);
          diagnostic.levels.push({model:item.name,levels:item.levels,resumed:true});
          continue;
        }
        diagnostic.currentModel=entry.name;
        progress({scanStatus:'Scanning '+entry.name+'…',scanDiagnostic:diagnostic});
        const state = await picker.choose(entry.name,scanGuard);
        const inspected={model:entry.name,min:state.min,max:state.max,levels:[]};
        diagnostic.levels.push(inspected);
        for (let i=state.min;i<=state.max;i++) {
          diagnostic.currentPosition=i;
          const s = await picker.move(i,scanGuard);
          if(s.model!==entry.name || s.min!==state.min || s.max!==state.max || s.value!==i)
            throw Error('Slider range or model changed during scan.');
          const level={effort:s.effort,label:s.label,display:s.display,value:s.value,min:s.min,max:s.max};
          item.levels.push(level);
          inspected.levels.push(level);
        }
        inspected.duplicateEfforts=item.levels.length-new Set(item.levels.map(l=>l.effort)).size;
        resumeScan.completed.push(item);
      }
      if(!models.some(m=>m.available&&m.levels.length)) throw Error('No usable models discovered.');
      result = {models,scannedAt:Date.now(),page:pageKind()};
    } catch (e) { failure = e; }
    finally {
      try {
        if(original && failure?.reason==='user activity'){
          deferred=checkpointRestore(ctx,original,diagnostic,result,'user activity',interruptedScans<2);
        } else if (original) await picker.restore(original,ctx.guard);
      } catch(e) {
        const reason=contextReason(ctx.url);
        if(original && reason && reason!=='navigation'){
          deferred=checkpointRestore(ctx,original,diagnostic,result,reason,interruptedScans<2);
        } else failure = Error('Original model/level could not be restored. Check your selection. ' + e.message);
      }
      try { await finish(ctx); } catch(e) { failure ||= e; }
    }
    if(deferred)return;
    if (failure) {
      diagnostic.error=failure.message;
      const transient=failure.reason && failure.reason!=='navigation' && failure.reason!=='user activity';
      const retry=(retryable || transient) && scanAttempts<2 && location.href===ctx.url &&
        (transient || (document.hasFocus() && lastActivity===startedActivity));
      await writeScan({scanStatus:retry?'Models not ready. Retrying…':'Scan failed: '+failure.message,scanDiagnostic:diagnostic});
      if(retry){scanAttempts++;nextScan=Date.now()+5000;scanPending=true;}
      if(failure.message.includes('Original model/level could not be restored')) toast(failure.message,true);
      return;
    }
    await publish(result,diagnostic);
  }
  function scheduleDOMScan() {
    clearTimeout(scanTimer);
    if (!scanPending) return;
    scanTimer = setTimeout(async () => {
      if (!scanPending) return;
      if(pendingRestore){
        if(!busy && document.hasFocus() && document.visibilityState==='visible' && !generating() &&
            Date.now()>=nextScan && Date.now()-lastActivity>=1200 &&
            (location.href!==pendingRestore.url || (picker.button() &&
              (picker.button().getAttribute('aria-expanded')!=='true' || picker.menu()===pendingRestore.ownedMenu)))) {
          scanPending=false;
          await recover();
        }
        if(scanPending)scheduleDOMScan();
        return;
      }
      const b=picker.button();
      if(b!==readyButton || !b || picker.disabled(b) || document.readyState!=='complete'){
        readyButton=b;readySince=Date.now();
      }
      if (!document.hasFocus() || document.visibilityState !== 'visible' ||
          generating() || document.querySelector('[role=dialog][aria-modal=true]') || !b || picker.disabled(b) || busy ||
          b.getAttribute('aria-expanded') === 'true' || document.readyState!=='complete' ||
          Date.now()-readySince<1800 || Date.now()<nextScan ||
          Date.now()-lastActivity < 1200) {
        if(!pendingReported && document.hasFocus() && !busy && Date.now()-pendingSince>10000 && !scanMemory.scanDiagnostic?.levels?.length && !scanMemory.scanDiagnostic?.error){
          pendingReported=true;
          progress({scanStatus:'Waiting for a ready model picker ('+pageKind()+').',scanDiagnostic:{version:'1.0.0',page:pageKind(),stage:'waiting for picker',documentReadyState:document.readyState,pickerFound:!!b,blocked:picker.blockedReasons(b)}});
        }
        scheduleDOMScan(); return;
      }
      scanPending = false;
      try {
        // Serialize automatic scans between tabs where Web Locks are supported.
        if (navigator.locks?.request) {
          await navigator.locks.request('model-switcher-scan', {ifAvailable:true}, async lock=>{
            if (!lock) {scanPending=true; return;}
            await scanDOM();
          });
        } else await scanDOM();
      } catch(e) { await saveStatus('Scan failed: '+e.message); }
      if (scanPending) scheduleDOMScan();
    },1500);
  }
  let reactTimer, reactGeneration=0;
  async function readReact(timeout=4000) {
    let timer;
    try {
      return await Promise.race([
        api.runtime.sendMessage({type:'model-switcher-read-react'}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Page world read timed out.')),timeout);})
      ]);
    } finally {clearTimeout(timer);}
  }
  function queueReactScan() {
    clearTimeout(reactTimer);
    const generation=++reactGeneration, url=location.href;
    lastURL=url;
    const started=Date.now(), scanId=started+'-'+generation;
    const base={version:'1.0.0',source:'react',page:pageKind(),scanId,startedAt:started};
    const current=()=>generation===reactGeneration && location.href===url;
    const report=(stage,attempt,extra={})=>({...base,stage,attempt,durationMs:Date.now()-started,...extra});
    function update(stage,attempt,status,extra={}){
      progress({scanStatus:status,scanDiagnostic:report(stage,attempt,{running:true,...extra})});
    }
    delete scanMemory.storageError;
    scanMemory.saving=false;scanMemory.persisted=true;
    update('queued',0,'Reading models…');
    async function fail(stage,attempt,error,extra={}){
      if(!current())return;
      await writeScan({scanStatus:'Scan failed: '+error,
        scanDiagnostic:report(stage,attempt,{running:false,error,...extra})});
    }
    async function run(attempt=1) {
      if(!current())return;
      if(Date.now()-started>=20000 || attempt>30){
        await fail('timeout',attempt,'Model data did not become ready within 20 seconds.');
        return;
      }
      if(busy||pendingRestore){
        update('waiting for shortcut',attempt,'Waiting for current shortcut to finish…');
        reactTimer=setTimeout(()=>run(attempt),500);return;
      }
      update('reading React',attempt,'Reading models… (attempt '+attempt+')');
      let result;
      try{result=await readReact();}
      catch(e){result={ok:false,stage:'page world error',error:e.message};}
      if(!current())return;
      if(result?.ok && result.route===location.pathname && Array.isArray(result.models) && result.models.some(m=>m.available&&m.levels?.some(l=>l.available))){
        const diagnostic=report('complete',attempt,{
          running:false,count:result.models.length,
          configurations:result.models.reduce((n,m)=>n+m.levels.filter(l=>l.available).length,0),
          selected:result.selected
        });
        const next={models:result.models,scannedAt:Date.now(),page:pageKind(),source:'react'};
        // Publish only a complete catalog; never replace the last usable one on failure.
        catalog=next;
        await writeScan({catalog:next,scanStatus:'Scan complete.',scanDiagnostic:diagnostic});
        return;
      }
      const stage=result?.stage||'waiting for model data';
      const error=result?.error||'No valid catalog returned.';
      const counts=result?.pickerCounts?{pickerCounts:result.pickerCounts}:{};
      if(Date.now()-started<19350 && attempt<30 && stage!=='page world error'){
        update(stage,attempt,'Waiting for model data… (attempt '+attempt+')',{error,...counts});
        reactTimer=setTimeout(()=>run(attempt+1),650);
      }else{
        await fail(stage,attempt,error,counts);
      }
    }
    reactTimer=setTimeout(()=>run(),0);
    return scanId;
  }
  let activityGeneration=0;
  async function fallbackDOM(model,target,metrics,guard,cancelled){
    const timing=picker.FAST, started=performance.now();
    const dom=metrics.fallback={stage:'preflight',running:true};
    const mark=(key,since)=>{dom[key]=Math.round(performance.now()-since);};
    const selectedMatches=s=>s?.versionId===model.id&&s?.slug===target.slug&&s?.thinkingEffort===target.thinkingEffort;
    const norm=s=>String(s||'').trim().replace(/\s+/g,' ');
    // The catalog's exact position and visible label must still agree if
    // React identity cannot be checked.
    const matches=s=>levels.matchesState(model,target,s,true);
    const matchesDOM=s=>matches(s)&&!!target.display&&norm(s.display)===norm(target.display);
    let ctx=null,original=null,changed=false,alreadySelected=false;
    const read=async()=>{
      try{return await readReact(800);}catch{return null;}
    };
    try{
      guard();
      const live=await read();guard();
      const current=live?.models?.find(m=>m.id===model.id&&m.available);
      const choice=current?.levels?.find(l=>l.slug===target.slug&&l.thinkingEffort===target.thinkingEffort&&l.available);
      const hasReact=live?.ok===true;
      dom.reactPreflight=hasReact;
      dom.previousSelection=hasReact?live.selected:null;
      if(hasReact&&(!choice||current.name!==model.name||choice.value!==target.value||
        choice.min!==target.min||choice.max!==target.max))
        throw Error('Model options changed. Rescan and retry.');
      const button=picker.button();
      if(!button||button.getAttribute('aria-expanded')!=='false'||picker.disabled(button))
        throw Error('Model picker is not ready for fallback.');
      // Inspect the native checked row even if a React read suggests success:
      // it can have the same visible label as a different model version.
      ctx={url:location.href,focus:document.activeElement,timing,keepBusy:true,cancelled,guard};
      presentation=globalThis.ModelSwitcherPresentation?.start(picker.button);
      dom.stage='opening';const opening=performance.now();
      await picker.simple(guard,timing);
      original=await picker.stableState(guard,()=>true,timing);
      mark('openMs',opening);
      if(!(hasReact?matches:matchesDOM)(original)){
        dom.stage='choosing';const choosing=performance.now();
          changed=true;
        const state=await picker.choose(model.name,guard,timing);
        mark('chooseMs',choosing);
        if(state.min!==target.min||state.max!==target.max)
          throw Error('Reasoning options changed. Rescan.');
        dom.stage='reasoning';const reasoning=performance.now();
        await picker.move(target.value,guard,timing,state);
        await picker.stableState(guard,hasReact?matches:matchesDOM,timing);
        mark('reasoningMs',reasoning);
      }else alreadySelected=true;
      dom.stage='closing';await picker.close(timing,guard);
      guard();
      if(picker.button()?.getAttribute('aria-expanded')!=='false')
        throw Error('Picker did not close.');
      dom.stage='verifying';const verifying=performance.now();
      // Prefer confirmation of the committed React identity. If the read
      // is unavailable, reopen the native picker and verify the full
      // visible state again after closing; never infer success from effort alone.
      let verified=false, sawReact=false;
      const deadline=Date.now()+1500;
      do{
        const result=await read();guard();
        if(result?.ok&&result.selected){
          sawReact=true;
          if(selectedMatches(result.selected)){verified=true;break;}
        }else if(!sawReact)break;
        if(Date.now()>=deadline)break;
        await new Promise(resolve=>setTimeout(resolve,65));
      }while(Date.now()<deadline);
      if(verified)dom.verification='committed React';
      else if(sawReact)throw Error('Committed model does not match after DOM fallback.');
      else{
        await picker.simple(guard,timing);
        await picker.stableState(guard,matchesDOM,timing);
        await picker.close(timing,guard);
        guard();
        const b=picker.button();
        if(b?.getAttribute('aria-expanded')!=='false'||b.getAttribute('data-selected-reasoning-effort')!==target.effort)
          throw Error('DOM selection could not be verified after closing.');
        dom.verification='reopened DOM';
      }
      dom.selectionChanged=dom.previousSelection?!selectedMatches(dom.previousSelection):!alreadySelected;
      mark('verifyMs',verifying);
    }catch(error){
      dom.error=error.message;
      if(changed&&original&&ctx&&!cancelled()&&['choosing','reasoning'].includes(dom.stage)){
        try{await picker.restore(original,guard);}
        catch{dom.restoreFailed=true;}
      }
      throw error;
    }finally{
      let closingError;
      if(ctx){
        try{await finish(ctx);}
        catch(error){dom.error||=error.message;closingError=error;}
      }
      dom.running=false;dom.stage=dom.error?'failed':alreadySelected?'already selected':'complete';
      mark('durationMs',started);
      if(closingError)throw closingError;
    }
  }
  async function apply(binding){
    if(busy||pendingRestore){toast('GPT Hotkeys is busy.');return;}
    const model=levels.findModel(catalog?.models,binding);
    const target=levels.resolve(model,binding);
    if(!model?.id||!target?.slug||target.thinkingEffort===undefined){
      toast('Model or reasoning identity unavailable. Rescan models.',true);return;
    }
    const url=location.href,activity=activityGeneration;
    const reason=contextReason(url);
    if(reason){toast(contextError(reason).message,true);return;}
    const cancelled=()=>!!contextReason(url)||activity!==activityGeneration;
    const guard=()=>{
      const reason=contextReason(url);
      if(reason)throw contextError(reason);
      if(activity!==activityGeneration)throw Error('User activity interrupted fallback.');
    };
    busy=true;
    const started=performance.now();
    const metrics={version:'1.0.0',mode:'direct React',stage:'requesting selection',running:true,
      model:model.name,effort:target.effort};
    scanMemory.lastShortcut=metrics;
    let timer,result,selectionChanged=false;
    const matchesSelection=s=>s?.versionId===model.id&&s?.slug===target.slug&&s?.thinkingEffort===target.thinkingEffort;
    const request={versionId:model.id,slug:target.slug,thinkingEffort:target.thinkingEffort,
      href:url,expiresAt:Date.now()+4500};
    try{
      result=await Promise.race([
        api.runtime.sendMessage({type:'model-switcher-switch-react',request}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Page world selection timed out. Check the current model.')),5500);})
      ]);
      if(location.href!==url)throw Error('ChatGPT page changed during selection.');
      metrics.pageMs=result?.durationMs;
      metrics.timings=result?.timings;
      metrics.state=result?.state;
      metrics.lookup=result?.lookup;
      metrics.trace=result?.trace;
      metrics.observations=result?.observations;
      metrics.changed=result?.changed;
      if(!result?.ok){
        metrics.failedAt=result?.stage||'page world';
        throw Error(result?.error||'Missing selection result.');
      }
      const state=result.state,selected=state?.selected;
      if(selected?.versionId!==model.id||selected?.slug!==target.slug||
          selected?.thinkingEffort!==target.thinkingEffort||state.rowId!==model.id||
          state.effort!==target.effort||state.menuOpen!==false)
        throw Error('Committed model or reasoning could not be verified.');
      metrics.stage=result.alreadySelected?'already selected':'complete';
      // A callback invocation alone is not evidence that the committed model
      // actually changed. Compare the verified result with its preflight state.
      selectionChanged=metrics.stage==='complete'&&result.changed===true&&
        !!result.previousSelection&&!matchesSelection(result.previousSelection);
    }catch(error){
      clearTimeout(timer);
      metrics.directError=error.message;
      metrics.directMs=Math.round(performance.now()-started);
      try{
        guard();
        if(result?.error==='Picker callback timed out.')
          throw Error('A React callback is still unresolved. Check your model.');
        // A missing response does not prove execution stopped. Allow its
        // deadline to expire before starting a second selection.
        if(typeof result?.ok!=='boolean'||result.stage==='page world error'){
          const remaining=request.expiresAt-Date.now();
          if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
          guard();
        }
        metrics.mode='DOM fallback';metrics.stage='fallback';
        await fallbackDOM(model,target,metrics,guard,cancelled);
        metrics.stage=metrics.fallback.stage;
        selectionChanged=result?.previousSelection?
          !matchesSelection(result.previousSelection)&&(result.changed===true||metrics.fallback.selectionChanged===true):
          metrics.fallback.selectionChanged===true;
      }catch(failure){
        metrics.stage='failed';metrics.error=failure.message;
        toast(failure.message+' Check the current model.',true);
      }
    }finally{
      clearTimeout(timer);
      busy=false;metrics.running=false;
      metrics.durationMs=Math.round(performance.now()-started);
    }
    // Never notify for a failed or unchanged selection, nor on a different
    // page. Reuse the catalog's actual display label (including reasoning).
    if(selectionChanged&&['complete','already selected'].includes(metrics.stage)&&
      location.href===url&&document.visibilityState==='visible'&&document.hasFocus()){
      toast(target.display||model.name,false,true);
    }
  }

  for(const name of ['keydown','pointerdown','input']) window.addEventListener(name,e=>{
    if(e.isTrusted) {
      lastActivity=Date.now(); activityGeneration++;presentation?.stop();
      if(pendingRestore && (e.target?.closest?.('[data-composer-model-picker]') ||
          picker.menu()?.contains(e.target))){
        const old=pendingRestore;pendingRestore=null;resumeScan=null;scanPending=false;
        old.diagnostic.stage='restore cancelled';
        old.diagnostic.error='Manual model interaction; automatic restoration cancelled.';
        void writeScan({scanStatus:old.diagnostic.error,scanDiagnostic:old.diagnostic});
      }
    }
  },true);
  window.addEventListener('blur',()=>{activityGeneration++;presentation?.stop();});
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState!=='visible'){activityGeneration++;presentation?.stop();}
  });
  window.addEventListener('keydown',e=>{
    if(!e.isTrusted || e.repeat || e.isComposing) return;
    const b=bindings.find(b=>b.key===shortcutId(e));
    if(!b || !(b.modelId||b.model) || !b.effort) return;
    e.preventDefault();e.stopImmediatePropagation();
    void apply(b);
  },true);
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local') return;
    if(changes.bindings) bindings=changes.bindings.newValue||[];
    if(changes.catalog) catalog=changes.catalog.newValue||null;
  });
  api.runtime.onMessage.addListener((msg)=>{
    if(msg?.type==='scan') {const scanId=queueReactScan();return Promise.resolve({queued:true,scanId});}
    if(msg?.type==='model-switcher-current-scan')return Promise.resolve(JSON.parse(JSON.stringify(scanMemory)));
  });
  api.storage.local.get(['catalog','bindings']).then(state=>{
    bindings=state.bindings||[];catalog=state.catalog?.models?.some(m=>m.available&&m.levels.length)?state.catalog:null;scanMemory.catalog=catalog;queueReactScan();
    setInterval(()=>{
      if(location.href!==lastURL){lastURL=location.href;queueReactScan();}
    },800);
  }).catch(console.error);
})();
