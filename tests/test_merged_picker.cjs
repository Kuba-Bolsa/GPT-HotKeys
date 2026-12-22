/* Reproduces the two mounted, mutually inert views observed in Safari logs. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const models={'Default':['instant','medium','medium','high','medium'],'GPT-6.2 Sol':['instant','medium','high','max'],'GPT-6.3 Astra':['light','medium','high','extra_high','max']};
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
 r.click=()=>{if(mode!=='advanced'){unsafeClicks++;throw Error('Inactive row');}selected=name;value=1;mode='simple';};return r;});}
const list=el({},'',()=>mode!=='advanced');list.querySelectorAll=s=>s.includes('menuitemradio')?radios():[];
function slider(){const s=el({'aria-valuemin':'0','aria-valuemax':String(models[selected].length-1),'aria-valuenow':String(value)},'',()=>mode!=='simple');
 s.dispatchEvent=e=>{
  if(e.key==='Escape'){opened=false;return;}
  if(mode!=='simple'){unsafeClicks++;throw Error('Inactive slider');}
  value=Math.max(0,Math.min(models[selected].length-1,value+(e.key==='ArrowRight'?1:-1)));
 };return s;}
const menu=el();menu.matches=s=>s==='[role="menu"]';menu.contains=x=>x!==b;
menu.querySelectorAll=s=>s==='[data-model-picker-view]'?[group]:s==='[data-model-picker-view-toggle]'?[toggle]:s==='[data-model-picker-list]'?[list]:s.includes('menuitemradio')?radios():s.includes('slider')?[slider()]:s.includes('status')?[el({},models[selected][value]+' level '+value)]:[];
menu.querySelector=s=>menu.querySelectorAll(s)[0]||null;
global.document={querySelectorAll:s=>s.includes('data-composer')?[b]:opened?[menu]:[],getElementById:()=>opened?menu:null,activeElement:b};
global.KeyboardEvent=class {constructor(type,opts){Object.assign(this,opts);}};
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','adapter.js'),'utf8'));
(async()=>{
 const A=ModelPicker,guard=()=>{};
 const original=A.info(await A.simple(guard));
 assert.equal(original.model,'Default');
 assert(A.rows(A.menu()).every(A.disabled),'simple view list should be inert');
 const listMenu=await A.advanced(guard);
 assert.equal(A.view(listMenu),'advanced');
 assert(A.rows(listMenu).every(r=>!A.disabled(r)));
 assert(A.disabled(listMenu.querySelector('[role="slider"]')));
 for(const model of Object.keys(models)){
  const state=await A.choose(model,guard);
  assert.equal(state.model,model);assert.equal(mode,'simple');
  const found=[];for(let i=state.min;i<=state.max;i++)found.push((await A.move(i,guard)).effort);
  assert.deepEqual(found,models[model]);
 }
 await A.restore(original,guard);await A.close();
 assert.equal(selected,'Default');assert.equal(value,1);assert.equal(opened,false);
 assert(toggles>=3);assert.equal(unsafeClicks,0);
 console.log('PASS: merged picker with inert views, enumerate models/levels, restore and close; including adjacent and non-adjacent duplicate effort IDs; no interaction with inert controls.');
})().catch(err=>{console.error(err);process.exitCode=1;});
