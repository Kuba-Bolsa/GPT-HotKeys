/* DOM-only adapter. No network access, account data or message actions. */
(() => {
  const selector = '[data-composer-model-picker] button[data-composer-navigation-target="reasoning"]';
  const visible = el => el && el.isConnected && el.getClientRects().length > 0;
  const text = el => (el?.innerText || '').trim().replace(/\s+/g, ' ');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  // Keep the conservative profile for the dormant scanner / recovery.
  // Interactive shortcuts wait for observed state transitions, not fixed sleeps.
  const NORMAL=Object.freeze({poll:65,settle:220,afterClick:180});
  const FAST=Object.freeze({poll:16,settle:32,afterClick:0});
  function blockedReasons(el) {
    if (!el) return ['missing'];
    const reasons = [];
    if (el.matches(':disabled')) reasons.push(':disabled');
    if (el.getAttribute('aria-disabled') === 'true') reasons.push('aria-disabled=true');
    const dataDisabled = el.getAttribute('data-disabled');
    if (dataDisabled !== null && dataDisabled !== 'false') reasons.push('data-disabled=' + JSON.stringify(dataDisabled));
    const inert = el.closest('[inert]');
    if (inert) reasons.push('inert on ' + (inert.tagName || 'ancestor'));
    return reasons;
  }
  const disabled = el => blockedReasons(el).length > 0;
  const unique = list => list.length === 1 ? list[0] : null;
  const button = () => {
    const primary = [...document.querySelectorAll(selector)].filter(visible);
    if (primary.length) return unique(primary);
    return unique([...document.querySelectorAll('[data-composer-model-picker] button[aria-haspopup="menu"]')].filter(visible));
  };
  const menu = () => {
    const b = button();
    if (b?.getAttribute('aria-expanded') !== 'true') return null;
    const valid = el => visible(el) && el.querySelector('[role="slider"]') &&
      el.querySelector('[role="menuitemradio"]');
    const linked = document.getElementById(b.getAttribute('aria-controls') || '');
    if (linked?.matches('[role="menu"]') && valid(linked)) return linked;
    return unique([...document.querySelectorAll('[role="menu"]')].filter(valid));
  };
  const key = (el, value) => el.dispatchEvent(new KeyboardEvent('keydown', {
    key: value, code: value, bubbles: true, cancelable: true, composed: true
  }));
  async function waitFor(fn, error, guard = () => {}, ms = 2500, timing=NORMAL) {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      guard();
      const value = fn();
      if (value) return value;
      await sleep(timing.poll);
    }
    throw Error(error);
  }
  async function open(guard,timing=NORMAL) {
    guard();
    const b = button();
    if (!b) throw Error('Model picker unavailable.');
    if (b.getAttribute('aria-expanded') !== 'true') {
      if (disabled(b)) throw Error('Model picker unavailable: ' + blockedReasons(b).join(', '));
      b.focus({preventScroll:true});
      key(b, 'ArrowDown');
    }
    return waitFor(menu, 'Could not open model picker.', guard,2500,timing);
  }
  const view = m => m?.querySelector('[data-model-picker-view]')?.getAttribute('data-model-picker-view') || null;
  const rows = m => {
    const scope = m.querySelector('[data-model-picker-list]') || m;
    return [...scope.querySelectorAll('[role="menuitemradio"]')].filter(visible);
  };
  const slider = m => {
    if (!m || view(m) === 'advanced') return null;
    const s = unique([...m.querySelectorAll('[role="slider"]')].filter(visible));
    const control = s?.closest('[data-reasoning-slider]');
    return s && !disabled(s) && (!control || !disabled(control)) ? s : null;
  };
  // The merged picker keeps both views mounted. Inactive DOM may be readable,
  // but must never receive synthesized interaction.
  async function advanced(guard,timing=NORMAL) {
    const m = await open(guard,timing);
    if (view(m) !== 'advanced' && m.querySelector('[data-model-picker-view]')) {
      const toggle = unique([...m.querySelectorAll('[data-model-picker-view-toggle]')].filter(visible));
      if (disabled(toggle)) throw Error('Model picker view toggle unavailable.');
      guard();
      toggle.click();
    }
    return waitFor(() => {
      const current = menu();
      if (!current) return null;
      const list = current.querySelector('[data-model-picker-list]');
      if (view(current) && (view(current) !== 'advanced' || !list || disabled(list))) return null;
      return rows(current).some(r => !disabled(r)) ? current : null;
    }, 'Advanced model list did not become active.', guard, 4000,timing);
  }
  async function simple(guard,timing=NORMAL) {
    let m = await open(guard,timing);
    if (view(m) === 'advanced') {
      // Reopen the ordinary picker to return to the simple view. Escape may
      // itself return to simple first; close() handles either behavior.
      await close(timing,guard);
      m = await open(guard,timing);
    }
    return waitFor(() => {
      const current = menu();
      return slider(current) ? current : null;
    }, 'Simple reasoning view did not become active.', guard, 4000,timing);
  }
  const selected = m => unique(rows(m).filter(el => el.getAttribute('aria-checked') === 'true'));
  const info = m => {
    const s = unique([...m.querySelectorAll('[role="slider"]')].filter(visible));
    const model = selected(m);
    if (!s || !model || !text(model)) throw Error('Unknown picker state.');
    const values = ['aria-valuemin','aria-valuemax','aria-valuenow'].map(a => {
      const v = s.getAttribute(a);
      return v === null || v === '' ? NaN : Number(v);
    });
    const [min,max,value] = values;
    if (!values.every(Number.isInteger) || min > value || value > max || max-min > 20)
      throw Error('Unknown slider range.');
    const effort = button()?.getAttribute('data-selected-reasoning-effort');
    if (!effort) throw Error('Missing reasoning identifier.');
    const status = unique([...m.querySelectorAll('[role="status"]')].filter(el => text(el)));
    const header = unique([...m.querySelectorAll('[data-model-picker-view-toggle]')].filter(visible));
    return {model:text(model),min,max,value,effort,label:s.getAttribute('aria-valuetext') || text(status) || effort,display:text(header)};
  };
  async function stableState(guard, predicate=()=>true,timing=NORMAL) {
    let signature='', since=0;
    return waitFor(()=>{
      const m=menu();
      if(!slider(m)) {signature='';since=0;return null;}
      let state;
      try {state=info(m);} catch {signature='';since=0;return null;}
      if(!predicate(state)) {signature='';since=0;return null;}
      const next=JSON.stringify(state);
      if(next!==signature){signature=next;since=performance.now();return null;}
      return performance.now()-since>=timing.settle?state:null;
    },'Reasoning state did not settle.',guard,4000,timing);
  };
  async function choose(name, guard,timing=NORMAL) {
    await simple(guard,timing);
    let previous;
    try{previous=info(menu());}catch{previous=await stableState(guard,()=>true,timing);}
    if(previous.model===name)return stableState(guard,state=>state.model===name,timing);
    await advanced(guard,timing);
    const option = await waitFor(() => {
      const current = menu();
      const row = current && unique(rows(current).filter(el => text(el) === name));
      return row && !disabled(row) ? row : null;
    }, 'Model unavailable: ' + name, guard, 4000,timing);
    guard();
    option.click();
    if(timing.afterClick)await sleep(timing.afterClick);
    else {
      let advancedSince=null;
      await waitFor(()=>{
        // Wait for the normal close/simple transition. If the UI instead
        // keeps the advanced view open, require a settled checked row before
        // simple() closes it; don't race the initial render after selection.
        if(button()?.getAttribute('aria-expanded')==='false')return true;
        const current=menu();
        if(!current||text(selected(current))!==name){advancedSince=null;return false;}
        if(slider(current))return true;
        advancedSince??=performance.now();
        return performance.now()-advancedSince>=64;
      },'Model selection did not update.',guard,4000,timing);
    }
    await simple(guard,timing);
    return stableState(guard,state=>state.model===name,timing);
  }
  async function move(target, guard,timing=NORMAL,known=null) {
    await simple(guard,timing);
    let state;
    // The just-confirmed state can avoid a second identical settling wait.
    if(known&&timing===FAST){
      try{const current=info(menu());if(JSON.stringify(current)===JSON.stringify(known))state=current;}catch{}
    }
    if(!state)state = await stableState(guard,()=>true,timing);
    if (target < state.min || target > state.max) throw Error('Level unavailable.');
    while (state.value !== target) {
      guard();
      const prev = state;
      const control = slider(menu());
      if (!control) throw Error('Reasoning slider unavailable.');
      control.focus({preventScroll:true});
      key(control, prev.value < target ? 'ArrowRight' : 'ArrowLeft');
      // A new slider position can have the same effort identifier (e.g.
      // automatic model routing). Wait for the full state to settle.
      state = await stableState(guard,next=>{
        if(next.model!==prev.model)throw Error('Model changed during operation.');
        return next.value!==prev.value;
      },timing);
      if (state.value !== prev.value + (prev.value < target ? 1 : -1))
        throw Error('Unexpected slider step.');
    }
    return state;
  }
  async function close(timing=NORMAL,guard=()=>{}) {
    guard();
    const b = button();
    if (b?.getAttribute('aria-expanded') !== 'true') return;
    for (let attempt=0; attempt<2; attempt++) {
      const m = menu();
      if (!m) throw Error('Cannot safely close unknown menu.');
      const before = view(m);
      const active = document.activeElement;
      key(m.contains(active) && !disabled(active) ? active : m, 'Escape');
      const closed = await waitFor(() => {
        if (button()?.getAttribute('aria-expanded') === 'false') return 'closed';
        if (before === 'advanced' && view(menu()) === 'simple') return 'simple';
        return null;
      }, 'Could not close the picker.', guard, 1800,timing);
      if (closed === 'closed') return;
    }
    throw Error('Could not close the picker.');
  }
  async function restore(original, guard) {
    await choose(original.model, guard);
    const state = await move(original.value, guard);
    if (state.model!==original.model || state.value!==original.value || state.effort!==original.effort || state.label!==original.label || state.display!==original.display) throw Error('Original level could not be verified.');
  }
  globalThis.ModelPicker = {
    button, info, open, close, choose, move, restore, waitFor, rows, text, disabled, blockedReasons, menu, view, advanced, simple, stableState, FAST
  };
})();
