/* Keep progress in tab memory; persist only the finished scan in extension context. */
(() => {
  const size = value=>new TextEncoder().encode(JSON.stringify(value)).length;
  function compactDiagnostic(report,maxBytes=3000) {
    if(!report)return null;
    const copy=JSON.parse(JSON.stringify(report));
    if(size(copy)<=maxBytes)return copy;
    // Keep the most useful failure location and all detected row names.
    const short={
      version:copy.version,page:copy.page,stage:copy.stage,attempt:copy.attempt,
      error:copy.error?.slice(0,350),currentModel:copy.currentModel,
      currentPosition:copy.currentPosition,view:copy.view, truncated:true,
      rows:(copy.rows||[]).map(r=>({name:r.name?.slice(0,90),available:r.available,blocked:r.blocked})),
      levels:(copy.levels||[]).map(m=>({model:m.model?.slice(0,90),min:m.min,max:m.max,
        levels:(m.levels||[]).map(l=>({value:l.value,effort:l.effort,label:l.label?.slice(0,60)}))}))
    };
    if(size(short)<=maxBytes)return short;
    return {version:copy.version,page:copy.page,stage:copy.stage,attempt:copy.attempt,
      error:copy.error?.slice(0,250),currentModel:copy.currentModel?.slice(0,90),
      currentPosition:copy.currentPosition,truncated:true,
      note:'Full diagnostics available from the active ChatGPT tab.'};
  }
  function defaultBindings() {
    return ['Digit1','Digit2'].map(code=>({key:':S:A::'+code,model:'',effort:''}));
  }
  async function initializeBindings(local) {
    const {bindings}=await local.get('bindings');
    if(bindings===undefined)await local.set({bindings:defaultBindings()});
  }
  async function persist(local,data) {
    // Diagnostic failure must never prevent a usable catalog from being saved.
    const result={catalogSaved:!data.catalog,statusSaved:false,diagnosticSaved:false,errors:[]};
    if(data.catalog){
      try{await local.set({catalog:data.catalog});result.catalogSaved=true;}
      catch(e){
        // Only discard generated old diagnostic data, never user shortcuts.
        try{await local.remove('scanDiagnostic');await local.set({catalog:data.catalog});result.catalogSaved=true;}
        catch(err){result.errors.push('catalog: '+err.message);}
      }
    }
    const status=result.catalogSaved?data.scanStatus:'Scan completed in tab; catalog could not be saved.';
    if(status!==undefined){
      try{await local.set({scanStatus:status});result.statusSaved=true;}
      catch(e){result.errors.push('status: '+e.message);}
    }
    if(data.scanDiagnostic){
      try{await local.set({scanDiagnostic:compactDiagnostic(data.scanDiagnostic)});result.diagnosticSaved=true;}
      catch(e){result.errors.push('diagnostics: '+e.message);}
    }
    return result;
  }
  globalThis.ModelSwitcherStorage={size,compactDiagnostic,persist,defaultBindings,initializeBindings};
})();
