const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function element(attributes={}) {
  const values = new Map(Object.entries(attributes));
  const style = {
    setProperty(k,v){this[k]=v;},
    removeProperty(k){delete this[k];}
  };
  return {
    style,tabIndex:0,removed:false,
    get attributes(){return [...values].map(([name,value])=>({name,value}));},
    setAttribute(k,v){values.set(k,v);},removeAttribute(k){values.delete(k);},
    hasAttribute(k){return values.has(k);},
    querySelectorAll(){return [];},
    cloneNode(){return element(Object.fromEntries(values));},
    getBoundingClientRect(){return {left:20,top:50,width:120,height:32};},
    remove(){this.removed=true;}
  };
}
const root=element(),wrapper=element(),button=element({'id':'real','data-test':'real','aria-label':'Model'});
button.closest=()=>wrapper;
let preview,activeFrames=new Map(),seq=0;
global.document={documentElement:root,body:{append(el){preview=el;}}};
global.getComputedStyle=()=>({font:'14px sans-serif',color:'black',background:'white',border:'0px',borderRadius:'4px'});
global.requestAnimationFrame=fn=>{activeFrames.set(++seq,fn);return seq;};
global.cancelAnimationFrame=id=>activeFrames.delete(id);
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','presentation.js'),'utf8'));
const quiet=global.ModelSwitcherPresentation.start(()=>button);
assert(root.hasAttribute('data-model-switcher-quiet'));
assert(wrapper.hasAttribute('data-model-switcher-frozen'));
assert(preview.hasAttribute('inert'));
assert(!preview.hasAttribute('id')&&!preview.hasAttribute('data-test'));
assert(button.hasAttribute('id'));
assert(!button.hasAttribute('inert'));
quiet.stop();quiet.stop();
assert(!root.hasAttribute('data-model-switcher-quiet'));
assert(!wrapper.hasAttribute('data-model-switcher-frozen'));
assert.equal(wrapper.style['--model-switcher-frozen-width'],undefined);
assert(preview.removed);
assert.equal(activeFrames.size,0);
// Failure during setup must not leave the document masked or a snapshot stuck.
const warn=console.warn;console.warn=()=>{};
global.requestAnimationFrame=()=>{throw Error('test failure');};
global.ModelSwitcherPresentation.start(()=>button).stop();
console.warn=warn;
assert(!root.hasAttribute('data-model-switcher-quiet'));
assert(!wrapper.hasAttribute('data-model-switcher-frozen'));
assert(preview.removed);
console.log('PASS: visual masking, inert preview only, idempotent cleanup and setup failure.');
