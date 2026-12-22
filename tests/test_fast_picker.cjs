/* Reproduces the two mounted, mutually inert views observed in Safari logs. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const models={'Default':['instant','medium','medium','high','medium'],'GPT-6.2 Sol':['instant','medium','high','max'],'GPT-6.3 Astra':['light','medium','high','extra_high','max']};
let actions=0;
let selected='Default',value=1,opened=false,mode='simple',toggles=0,unsafeClicks=0;
const inert={tagName:'DIV'};
const el=(attr={},innerText='',blocked=()=>false)=>({
 isConnected:true, innerText, getClientRects:()=>[{}],getAttribute:k=>attr[k]??null,
 matches:()=>false,closest:s=>s==='[inert]'&&blocked()?inert:null,
 focus(){document.activeElement=this;},
 dispatchEvent(e){if(e.key==='Escape'){if(mode==='advanced')mode='simple';else opened=false;}}
});
const b=el();b.getAttribute=k=>({'aria-expanded':String(opened),'aria-controls':'menu','data-selected-reasoning-effort':models[selected][value]}[k]??null);
b.dispatchEvent=e=>{if(e.key==='ArrowDown'){opened=true;mode='simple';}};
const group=el();group.getAttribute=k=>k==='data-model-picker-view'?mode:null;
const toggle=el({},'',()=>mode==='advanced');toggle.click=()=>{
 if(mode!=='simple'){unsafeClicks++;throw Error('Inactive toggle');}mode='advanced';toggles++;
};
function radios(){return Object.keys(models).map(name=>{const r=el({'aria-checked':String(selected===name)},name,()=>mode!=='advanced');
 r.click=()=>{if(mode!=='advanced'){unsafeClicks++;throw Error('Inactive row');}actions++;setTimeout(()=>{selected=name;value=1;mode='simple';},75);};return r;});}
const list=el({},'',()=>mode!=='advanced');list.querySelectorAll=s=>s.includes('menuitemradio')?radios():[];
function slider(){const s=el({'aria-valuemin':'0','aria-valuemax':String(models[selected].length-1),'aria-valuenow':String(value)},'',()=>mode!=='simple');
 s.dispatchEvent=e=>{
  if(e.key==='Escape'){opened=false;return;}
  if(mode!=='simple'){unsafeClicks++;throw Error('Inactive slider');}
  actions++;setTimeout(()=>{value=Math.max(0,Math.min(models[selected].length-1,value+(e.key==='ArrowRight'?1:-1)));},45);
 };return s;}
const menu=el();menu.matches=s=>s==='[role="menu"]';menu.contains=x=>x!==b;
menu.querySelectorAll=s=>s==='[data-model-picker-view]'?[group]:s==='[data-model-picker-view-toggle]'?[toggle]:s==='[data-model-picker-list]'?[list]:s.includes('menuitemradio')?radios():s.includes('slider')?[slider()]:s.includes('status')?[el({},models[selected][value]+' level '+value)]:[];
menu.querySelector=s=>menu.querySelectorAll(s)[0]||null;
global.document={querySelectorAll:s=>s.includes('data-composer')?[b]:opened?[menu]:[],getElementById:()=>opened?menu:null,activeElement:b};
global.KeyboardEvent=class {constructor(type,opts){Object.assign(this,opts);}};
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','adapter.js'),'utf8'));
(async()=>{
 const A=ModelPicker,guard=()=>{};
 const run=async timing=>{
   const begin=performance.now();
   await A.simple(guard,timing);
   const original=await A.stableState(guard,()=>true,timing);
   const picked=await A.choose('GPT-6.3 Astra',guard,timing);
   const moved=await A.move(4,guard,timing,picked);
   const verified=await A.stableState(guard,s=>s.value===4&&s.effort==='max'&&s.model==='GPT-6.3 Astra',timing);
   assert.equal(moved.value,4);assert.equal(verified.effort,'max');
   await A.close(timing);
   assert.equal(opened,false);assert.equal(selected,'GPT-6.3 Astra');assert.equal(value,4);
   const elapsed=performance.now()-begin;
   await A.restore(original,guard);await A.close();
   assert.equal(selected,'Default');assert.equal(value,1);assert.equal(opened,false);
   return elapsed;
 };
 const normal=await run(undefined), fast=await run(A.FAST);
 assert.equal(unsafeClicks,0);assert(actions>0);
 assert(fast<normal*0.75,'Fast path should be substantially faster');
 console.log('PASS: asynchronous model selection and slider steps; old='+Math.round(normal)+'ms, fast='+Math.round(fast)+'ms (mock only).');
})().catch(e=>{console.error(e);process.exitCode=1;});
