(() => {
  const api=globalThis.browser||globalThis.chrome;
  const $=id=>document.getElementById(id);
  const levels=globalThis.ModelSwitcherLevels;
  let entries=[],catalog=null, writing=Promise.resolve();
  const keyId=e=>[e.ctrlKey?'C':'',e.shiftKey?'S':'',e.altKey?'A':'',e.metaKey?'M':'',e.code].join(':');
  function label(key) {
    if(!key)return 'Record shortcut…';
    const [c,s,a,m,code]=key.split(':');
    return [c?'⌃':'',s?'⇧':'',a?'⌥':'',m?'⌘':'',code.replace(/^Digit|^Key/,'')].join(' ').trim().replace(/ +/g,' ');
  }
  function persist(){
    const snapshot=entries.map(e=>({...e}));
    writing=writing.catch(()=>{}).then(()=>api.storage.local.set({bindings:snapshot})).catch(e=>{$('status').textContent=e.message;});
  }
  function option(value,title,disabled=false) {
    const o=document.createElement('option');o.value=value;o.textContent=title;o.disabled=disabled;return o;
  }
  function showDiagnostic(value){ $('diagnostics').hidden=!value; $('diagnostic-text').value=value?JSON.stringify(value,null,2):''; }
  function refresh() {
    const models=catalog?.models||[];
    let upgraded=false;
    if(catalog?.source==='react')for(const entry of entries){
      if(entry.modelId&&entry.modelSlug)continue;
      const model=levels.findModel(models,entry), level=levels.resolve(model,entry);
      if(model?.id&&level?.slug){levels.assign(entry,level,model);upgraded=true;}
    }
    if(upgraded)persist();
    $('catalog-info').textContent=catalog?models.filter(m=>m.available).length+' available models · '+models.reduce((n,m)=>n+(m.available?m.levels.filter(l=>l.available!==false).length:0),0)+' configurations · '+(catalog.source==='react'?'React':'DOM (cached)')+' · '+new Date(catalog.scannedAt).toLocaleString():'Open ChatGPT and wait for the first scan.';
    $('add').disabled=!models.some(m=>m.available&&m.levels.length);
    $('bindings').replaceChildren();
    entries.forEach((entry,index)=>{
      const section=document.createElement('section');section.className='entry';
      const row=document.createElement('div');row.className='row';
      const key=document.createElement('input');key.readOnly=true;key.value=label(entry.key);key.setAttribute('aria-label','Record shortcut');
      key.addEventListener('keydown',e=>{
        if(e.key==='Tab') return;
        e.preventDefault();e.stopPropagation();
        if(e.code==='Escape'){key.blur();return;}
        if(!e.ctrlKey&&!e.metaKey&&!e.altKey){$('status').textContent='Use Control, Command or Option with a key.';return;}
        if(!/^(Digit[0-9]|Key[A-Z]|F(?:[1-9]|1[0-2]))$/.test(e.code))return;
        const id=keyId(e);
        if(entries.some((x,i)=>i!==index&&x.key===id)){$('status').textContent='Shortcut already assigned.';return;}
        entry.key=id;key.value=label(id);persist();key.blur();$('status').textContent='Shortcut saved.';
      });
      const remove=document.createElement('button');remove.textContent='Remove';remove.className='remove';
      remove.onclick=()=>{entries.splice(index,1);persist();refresh();};
      row.append(key,remove);
      const model=document.createElement('select');model.setAttribute('aria-label','Model');
      const current=levels.findModel(models,entry);
      const modelKey=m=>m.id||m.name;
      const chosen=current?modelKey(current):(entry.modelId||entry.model);
      if(!models.some(m=>modelKey(m)===chosen))model.append(option(chosen,entry.model+' (unavailable)',true));
      for(const m of models)model.append(option(modelKey(m),m.name+(m.group?' (older)':'')+(m.available?'':' (unavailable)'),!m.available));
      model.value=chosen;
      const level=document.createElement('select');level.setAttribute('aria-label','Reasoning');
      const selected=levels.resolve(current,entry);
      if(!selected)level.append(option('',entry.effort+' (unavailable or ambiguous)',true));
      (current?.levels||[]).forEach((l,i)=>{
        const duplicate=!levels.uniqueEffort(current,l);
        const base=(l.display||l.label||l.effort);
        level.append(option(String(i),base+' · '+l.effort+(duplicate?' · '+(l.value+1):''),l.available===false));
      });
      level.value=selected?String(current.levels.indexOf(selected)):'';
      level.disabled=!current||!current.levels.length;
      model.onchange=()=>{const next=models.find(m=>modelKey(m)===model.value);if(!next)return;entry.model=next.name;levels.assign(entry,next.levels.find(l=>l.available!==false),next);persist();refresh();};
      level.onchange=()=>{levels.assign(entry,current.levels[Number(level.value)],current);persist();refresh();};
      section.append(row,model,level);
      if(!entry.key||!selected||current?.group){
        const warning=document.createElement('div');warning.className='invalid';warning.textContent=!entry.key?'Record a key combination.':!selected?'Unavailable — rescan or choose another model.':'Older model: direct switching is not yet verified in Safari.';section.append(warning);
      }
      $('bindings').append(section);
    });
  }
  $('add').onclick=()=>{
    const m=catalog?.models.find(m=>m.available&&m.levels.length);
    if(!m)return;
    entries.push(levels.assign({key:'',model:m.name},m.levels.find(l=>l.available!==false),m));persist();refresh();
    $('bindings').lastElementChild?.querySelector('input')?.focus();
  };
  // The active tab is the source of progress. storage.onChanged alone cannot
  // report in-memory retries, or a repeated "Scan complete." value.
  let monitorEpoch=0, monitorTimer, liveConnected=false;
  function stopMonitor(){
    clearTimeout(monitorTimer);return ++monitorEpoch;
  }
  async function bounded(promise,ms=4000){
    let timer;
    try{return await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('ChatGPT tab did not respond.')),ms);
    })]);}finally{clearTimeout(timer);}
  }
  function showLive(live){
    liveConnected=true;
    const next=live.catalog;
    if(next?.models?.some(m=>m.available&&m.levels.length)&&
      (catalog?.scannedAt!==next.scannedAt||catalog?.page!==next.page)){
      catalog=next;refresh();
    }
    $('status').textContent=live.scanStatus+(live.persisted===false?' (tab memory)':'');
    const diagnostic=live.scanDiagnostic;
    showDiagnostic(diagnostic||live.lastShortcut?{...diagnostic,...(live.storageError?{storageError:live.storageError}:{}),
      ...(live.lastShortcut?{lastShortcut:live.lastShortcut}:{})}:null);
  }
  async function monitor(tabId,epoch,expectedId=null,deadline=Date.now()+32000){
    try{
      const live=await bounded(api.tabs.sendMessage(tabId,{type:'model-switcher-current-scan'}));
      if(epoch!==monitorEpoch)return;
      if(!live?.updatedAt)throw Error('ChatGPT page not connected.');
      const diag=live.scanDiagnostic;
      // Do not display a completed previous scan while awaiting the new one.
      // A newer automatic scan may supersede a manual scan on navigation.
      if(!expectedId || diag?.scanId===expectedId || (diag?.startedAt??0)>=Number(expectedId.split('-')[0])){
        showLive(live);
        if(!diag?.running&&!live.saving){
          $('scan').disabled=false;
          if(live.persisted===false&&diag?.stage==='complete'&&live.catalog){
            const result=await globalThis.ModelSwitcherStorage.persist(api.storage.local,live);
            if(epoch===monitorEpoch&&result.catalogSaved)$('status').textContent='Scan complete. Catalog recovered.';
          }
          return;
        }
      }
      if(Date.now()>=deadline)throw Error('Scan did not report completion. Rescan or reload ChatGPT.');
      monitorTimer=setTimeout(()=>void monitor(tabId,epoch,expectedId,deadline),400);
    }catch(e){
      if(epoch!==monitorEpoch)return;
      liveConnected=false;$('scan').disabled=false;
      $('status').textContent=e.message;
      showDiagnostic({version:'0.3.3',source:'react',stage:'panel connection error',error:e.message,running:false});
    }
  }
  $('scan').onclick=async()=>{
    const epoch=stopMonitor();
    liveConnected=true;
    $('scan').disabled=true;
    $('status').textContent='Reading models…';
    showDiagnostic({version:'0.3.3',source:'react',stage:'requesting scan',running:true});
    try{
      const [tab]=await bounded(api.tabs.query({active:true,currentWindow:true}));
      if(!tab?.id)throw Error('Open chatgpt.com and retry.');
      const response=await bounded(api.tabs.sendMessage(tab.id,{type:'scan'}));
      if(epoch!==monitorEpoch)return;
      if(!response?.queued||!response.scanId)throw Error('Reload chatgpt.com after updating the extension.');
      await monitor(tab.id,epoch,response.scanId);
    }catch(e){
      if(epoch!==monitorEpoch)return;
      liveConnected=false;$('scan').disabled=false;
      $('status').textContent=e.message;
      showDiagnostic({version:'0.3.3',source:'react',stage:'panel connection error',error:e.message,running:false});
    }
  };
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(liveConnected)return; // do not replace active-tab status with another tab's result
    if(changes.scanStatus)$('status').textContent=changes.scanStatus.newValue||'';
    if(changes.scanDiagnostic)showDiagnostic(changes.scanDiagnostic.newValue);
    if(changes.catalog){catalog=changes.catalog.newValue||null;refresh();}
  });
  async function load() {
    const epoch=stopMonitor();
    $('scan').disabled=true;
    try{
      const saved=await api.storage.local.get(['catalog','bindings','scanStatus','scanDiagnostic']);
      catalog=saved.catalog?.models?.some(m=>m.available&&m.levels.length)?saved.catalog:null;
      entries=saved.bindings||[];showDiagnostic(saved.scanDiagnostic);
      $('status').textContent=saved.scanStatus||'Waiting for catalog…';
    }catch(e){$('status').textContent='Storage read failed: '+e.message;}
    refresh();
    try{
      const [tab]=await bounded(api.tabs.query({active:true,currentWindow:true}));
      if(epoch!==monitorEpoch)return;
      if(!tab?.id)throw Error('Open chatgpt.com and retry.');
      $('scan').disabled=false;
      await monitor(tab.id,epoch);
    }catch(e){
      if(epoch!==monitorEpoch)return;
      $('scan').disabled=false;
      $('status').textContent=e.message;
    }
  }
  void load();
})();
