(() => {
  const api=globalThis.browser||globalThis.chrome;
  const $=id=>document.getElementById(id);
  const levels=globalThis.ModelSwitcherLevels;
  let entries=[],catalog=null, writing=Promise.resolve();
  let currentStatus='Waiting for catalog…', statusSuffix='';
  function setStatus(message,suffix=''){
    currentStatus=message;statusSuffix=suffix;
    let text=message;
    if(message==='Scan complete.'||message==='Scan complete. Catalog recovered.'){
      const date=Number.isFinite(catalog?.scannedAt)?new Date(catalog.scannedAt):null;
      text='Scan completed.'+(date&&!Number.isNaN(date.getTime())?
        ' Last scan: '+date.toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})+'.':'');
      if(message.endsWith('Catalog recovered.'))text+=' Catalog recovered.';
    }
    $('status').textContent=text+suffix;
  }
  const keyId=e=>[e.ctrlKey?'C':'',e.shiftKey?'S':'',e.altKey?'A':'',e.metaKey?'M':'',e.code].join(':');
  function label(key) {
    if(!key)return 'Record shortcut…';
    const [c,s,a,m,code]=key.split(':');
    return [c?'⌃':'',s?'⇧':'',a?'⌥':'',m?'⌘':'',code.replace(/^Digit|^Key/,'')].join(' ').trim().replace(/ +/g,' ');
  }
  function persist(){
    const snapshot=entries.map(e=>({...e}));
    writing=writing.catch(()=>{}).then(()=>api.storage.local.set({bindings:snapshot})).catch(e=>{setStatus(e.message);});
  }
  function option(value,title,disabled=false) {
    const o=document.createElement('option');o.value=value;o.textContent=title;o.disabled=disabled;return o;
  }
  function showDiagnostic(value){ $('diagnostics').hidden=!value; $('diagnostic-text').value=value?JSON.stringify(value,null,2):''; }
  // English presentation only: retain the original catalog labels in storage
  // because the DOM fallback uses them to verify a live selection.
  const effortNames={none:'Instant',instant:'Instant',low:'Light',light:'Light',min:'Light',
    medium:'Medium',standard:'Medium',high:'High',extended:'High',xhigh:'Very high',
    extra_high:'Very high',max:'Max'};
  const modelName=m=>m?.id==='latest'?'Default':m?.name||'';
  function effortName(level){
    return Object.hasOwn(effortNames,level.effort)?effortNames[level.effort]:
      String(level.effort).replace(/[_-]/g,' ').replace(/^./,c=>c.toUpperCase());
  }
  function reasoningName(model,level,models){
    const name=effortName(level);
    if(model.id!=='latest'&&levels.uniqueEffort(model,level))return name;
    // The Default model can contain multiple model/effort pairs with the same
    // effort. Resolve the name by slug rather than translating ChatGPT's text.
    const candidates=models.filter(m=>m!==model&&m.id!=='latest'&&level.slug&&
      m.levels.some(l=>l.slug===level.slug&&l.thinkingEffort===level.thinkingEffort));
    const prefix=candidates.length===1?modelName(candidates[0]).replace(/^GPT-?/,''):'';
    const position=!levels.uniqueEffort(model,level)?' · '+(model.levels.indexOf(level)+1):'';
    return (prefix?prefix+' · ':'')+name+position;
  }
  function hasLevels(m){return m.available&&m.levels.some(l=>l.available!==false);}
  function field(title,control){
    const wrapper=document.createElement('label');wrapper.className='field';
    const caption=document.createElement('span');caption.className='field-label';caption.textContent=title;
    wrapper.append(caption,control);return wrapper;
  }
  // Phosphor Icons — Trash (regular), MIT License. Copyright (c) 2023 Phosphor Icons.
  // Full third-party notice is included in popup.html.
  const trashIcon='<svg viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path fill="currentColor" d="M216 48h-40v-8a24 24 0 0 0-24-24h-48a24 24 0 0 0-24 24v8H40a8 8 0 0 0 0 16h8v144a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16V64h8a8 8 0 0 0 0-16M96 40a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8H96Zm96 168H64V64h128Zm-80-104v64a8 8 0 0 1-16 0v-64a8 8 0 0 1 16 0m48 0v64a8 8 0 0 1-16 0v-64a8 8 0 0 1 16 0"/></svg>';
  function refresh() {
    const models=catalog?.models||[];
    let upgraded=false;
    if(catalog?.source==='react')for(const entry of entries){
      if(entry.modelId&&entry.modelSlug)continue;
      const model=levels.findModel(models,entry), level=levels.resolve(model,entry);
      if(model?.id&&level?.slug){levels.assign(entry,level,model);upgraded=true;}
    }
    if(upgraded)persist();
    $('add').disabled=!models.some(hasLevels);
    $('bindings').replaceChildren();
    entries.forEach((entry,index)=>{
      const section=document.createElement('section');section.className='entry';
      const key=document.createElement('input');key.readOnly=true;key.value=label(entry.key);key.setAttribute('aria-label','Record shortcut');
      key.addEventListener('keydown',e=>{
        if(e.key==='Tab') return;
        e.preventDefault();e.stopPropagation();
        if(e.code==='Escape'){key.blur();return;}
        if(!e.ctrlKey&&!e.metaKey&&!e.altKey){setStatus('Use Control, Command or Option with a key.');return;}
        if(!/^(Digit[0-9]|Key[A-Z]|F(?:[1-9]|1[0-2]))$/.test(e.code))return;
        const id=keyId(e);
        if(entries.some((x,i)=>i!==index&&x.key===id)){setStatus('Shortcut already assigned.');return;}
        entry.key=id;key.value=label(id);persist();key.blur();setStatus('Shortcut saved.');
      });
      key.type='text';key.className='shortcut-input';
      const remove=document.createElement('button');remove.type='button';remove.className='remove';
      remove.innerHTML=trashIcon;remove.title='Remove shortcut';remove.setAttribute('aria-label','Remove shortcut');
      remove.onclick=()=>{entries.splice(index,1);persist();refresh();};
      const shortcutField=field('Shortcut',key);shortcutField.classList.add('shortcut-field');

      const model=document.createElement('select');model.setAttribute('aria-label','Model');
      const current=levels.findModel(models,entry);
      const modelKey=m=>m.id||m.name;
      const chosen=current?modelKey(current):(entry.modelId||entry.model||'');
      model.append(option('','Choose model…'));
      if(chosen&&!models.some(m=>modelKey(m)===chosen))
        model.append(option(chosen,(entry.modelId==='latest'?'Default':entry.model)+' (unavailable)',true));
      for(const m of models)model.append(option(modelKey(m),modelName(m)+(m.group?' (older)':'')+
        (hasLevels(m)?'':' (unavailable)'),!hasLevels(m)));
      model.value=chosen;

      // Positions follow catalog order, but unavailable configurations are not
      // selectable. Persist the original option, never the filtered index.
      const options=(current?.levels||[]).filter(l=>l.available!==false);
      let selected=levels.resolve(current,entry);
      const range=document.createElement('input');range.type='range';range.className='reasoning-slider';
      range.setAttribute('aria-label','Reasoning');
      range.min='0';range.max=String(Math.max(0,options.length-1));range.step='1';
      range.value=String(Math.max(0,options.indexOf(selected)));
      range.disabled=!options.length;
      const sliderBox=document.createElement('div');sliderBox.className='slider-box';
      const ticks=document.createElement('div');ticks.className='slider-ticks';ticks.setAttribute('aria-hidden','true');
      for(const _ of options)ticks.append(document.createElement('span'));
      const readout=document.createElement('output');readout.className='reasoning-value';
      const warning=document.createElement('div');warning.className='invalid';
      function updateWarning(){
        const message=!entry.key?'Record a key combination.':!chosen?'Choose a model.':
          !selected?'Unavailable — rescan or choose a reasoning level.':
          current?.group?'Older model: direct switching is not yet verified in Safari.':'';
        warning.textContent=message;warning.hidden=!message;
      }
      function renderRange(level){
        const title=level?reasoningName(current,level,models):options.length?'Choose level':'Not available';
        readout.textContent=title;readout.title=title;range.setAttribute('aria-valuetext',title);
        range.style.setProperty('--progress',level?(options.length===1?100:100*Number(range.value)/(options.length-1))+'%':'0%');
      }
      renderRange(selected);updateWarning();
      sliderBox.append(range,ticks,readout);
      const settings=document.createElement('div');settings.className='settings-row';
      settings.append(field('Model',model),field('Reasoning',sliderBox));

      model.onchange=()=>{
        const next=models.find(m=>modelKey(m)===model.value&&hasLevels(m));
        entry.model=next?.name||'';
        levels.assign(entry,next?.levels.find(l=>l.available!==false),next);
        persist();refresh();
        $('bindings').children[index]?.querySelector('select')?.focus();
      };
      range.oninput=()=>renderRange(options[Number(range.value)]);
      function commitLevel(){
        const next=options[Number(range.value)];
        if(!next||next===selected)return;
        levels.assign(entry,next,current);selected=next;
        persist();renderRange(selected);updateWarning();
      }
      range.onchange=commitLevel;
      // Clicking an already-positioned thumb can select the first option of
      // an unresolved binding without waiting for a change event.
      range.onclick=()=>{if(!selected)commitLevel();};
      range.onkeydown=e=>{
        if(!selected&&['Enter',' ','Home','End'].includes(e.key)){
          if(e.key==='Home')range.value=range.min;
          if(e.key==='End')range.value=range.max;
          e.preventDefault();commitLevel();
        }
      };
      key.addEventListener('keydown',()=>updateWarning());
      section.append(shortcutField,remove,settings,warning);
      $('bindings').append(section);
    });
  }
  $('add').onclick=()=>{
    if(!catalog?.models.some(hasLevels))return;
    entries.push({key:'',model:'',effort:''});persist();refresh();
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
    setStatus(live.scanStatus,live.persisted===false?' (tab memory)':'');
    const diagnostic=live.scanDiagnostic;
    $('scan').disabled=!!(diagnostic?.running||live.saving);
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
            if(epoch===monitorEpoch&&result.catalogSaved)setStatus('Scan complete. Catalog recovered.');
          }
          return;
        }
      }
      if(Date.now()>=deadline)throw Error('Scan did not report completion. Rescan or reload ChatGPT.');
      monitorTimer=setTimeout(()=>void monitor(tabId,epoch,expectedId,deadline),400);
    }catch(e){
      if(epoch!==monitorEpoch)return;
      liveConnected=false;$('scan').disabled=false;
      setStatus(e.message);
      showDiagnostic({version:'1.0.0',source:'react',stage:'panel connection error',error:e.message,running:false});
    }
  }
  $('scan').onclick=async()=>{
    if($('scan').disabled)return;
    const epoch=stopMonitor();
    liveConnected=true;
    $('scan').disabled=true;
    setStatus('Reading models…');
    showDiagnostic({version:'1.0.0',source:'react',stage:'requesting scan',running:true});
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
      setStatus(e.message);
      showDiagnostic({version:'1.0.0',source:'react',stage:'panel connection error',error:e.message,running:false});
    }
  };
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(liveConnected)return; // do not replace active-tab status with another tab's result
    if(changes.catalog){catalog=changes.catalog.newValue||null;refresh();}
    if(changes.scanStatus)setStatus(changes.scanStatus.newValue||'');
    else if(changes.catalog)setStatus(currentStatus,statusSuffix);
    if(changes.scanDiagnostic)showDiagnostic(changes.scanDiagnostic.newValue);
  });
  async function load() {
    const epoch=stopMonitor();
    $('scan').disabled=true;
    try{
      const saved=await api.storage.local.get(['catalog','bindings','scanStatus','scanDiagnostic']);
      catalog=saved.catalog?.models?.some(m=>m.available&&m.levels.length)?saved.catalog:null;
      entries=saved.bindings??globalThis.ModelSwitcherStorage.defaultBindings();showDiagnostic(saved.scanDiagnostic);
      setStatus(saved.scanStatus||'Waiting for catalog…');
    }catch(e){setStatus('Storage read failed: '+e.message);}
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
      setStatus(e.message);
    }
  }
  void load();
})();
