/* Shared catalog/binding helpers. Legacy bindings used only the effort string. */
(() => {
  function findModel(models,binding) {
    return (models||[]).find(m=>m.available && (binding.modelId ? m.id===binding.modelId : m.name===binding.model))||null;
  }
  function resolve(model,binding) {
    if (!model || !binding) return null;
    const available=(model.levels||[]).filter(l=>l.available!==false);
    if(binding.modelSlug){
      const exact=available.filter(l=>l.slug===binding.modelSlug && l.thinkingEffort===binding.thinkingEffort);
      return exact.length===1?exact[0]:null;
    }
    const matches=available.filter(l=>l.effort===binding.effort);
    if(matches.length===1 && !binding.levelDuplicate)return matches[0];
    if(matches.length===0 || !Number.isInteger(binding.levelValue))return null;
    const exact=matches.filter(l=>l.value===binding.levelValue &&
      (l.slug || l.label===binding.levelLabel) && (l.display||'')===(binding.levelDisplay||'') &&
      l.min===binding.levelMin && l.max===binding.levelMax);
    return exact.length===1?exact[0]:null;
  }
  function assign(binding,level,model) {
    binding.effort=level?.effort||'';
    if(model?.id){binding.modelId=model.id;binding.model=model.name;}else delete binding.modelId;
    if(level?.slug){binding.modelSlug=level.slug;binding.thinkingEffort=level.thinkingEffort;}
    else{delete binding.modelSlug;delete binding.thinkingEffort;}
    binding.levelDuplicate=!!(level && model && !uniqueEffort(model,level));
    for (const [field,key] of [['levelValue','value'],['levelLabel','label'],['levelDisplay','display'],['levelMin','min'],['levelMax','max']]) {
      if(level && level[key]!==undefined)binding[field]=level[key];
      else delete binding[field];
    }
    return binding;
  }
  function uniqueEffort(model,level) {
    return model.levels.filter(l=>l.effort===level.effort).length===1;
  }
  function matchesState(model,level,state,requirePosition=false) {
    if (!state || state.model!==model.name || state.effort!==level.effort)return false;
    if (!requirePosition && uniqueEffort(model,level)) return true;
    return Number.isInteger(level.value) && state.value===level.value &&
      state.min===level.min && state.max===level.max &&
      (level.slug ? (uniqueEffort(model,level) || (state.display||'')===(level.display||'')) :
        (state.label===level.label && (state.display||'')===(level.display||'')));
  }
  globalThis.ModelSwitcherLevels={findModel,resolve,assign,uniqueEffort,matchesState};
})();
