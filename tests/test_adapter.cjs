const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const models={'GPT-6.2 Sol':['instant','medium','high','max'],'GPT-6.3 Astra':['light','medium','high','extra_high','max']};
let selected='GPT-6.2 Sol',value=1,opened=false;
const el=(attrs={},innerText='')=>({
  isConnected:true, innerText, getClientRects:()=>[{}],getAttribute:k=>attrs[k]??null,
  matches:()=>false,closest:()=>null,focus(){document.activeElement=this;},
  dispatchEvent(e){if(e.key==='Escape') opened=false;}
});
const b=el();b.getAttribute=k=>({'aria-expanded':String(opened),'aria-controls':'menu','data-selected-reasoning-effort':models[selected][value]}[k]??null);
b.dispatchEvent=e=>{if(e.key==='ArrowDown')opened=true;};
function radios(){return Object.keys(models).map(name=>{const r=el({'aria-checked':String(selected===name)},name);
  r.click=()=>{selected=name;value=1;opened=false;};return r;});}
function slider(){const s=el({'aria-valuemin':'0','aria-valuemax':String(models[selected].length-1),'aria-valuenow':String(value)});
  s.dispatchEvent=e=>{if(e.key==='ArrowRight')value=Math.min(value+1,models[selected].length-1);if(e.key==='ArrowLeft')value=Math.max(value-1,0);if(e.key==='Escape')opened=false;};return s;}
const menu=el();menu.matches=s=>s==='[role="menu"]';menu.contains=el=>el!==b;
menu.querySelectorAll=s=>s.includes('menuitemradio')?radios():s.includes('slider')?[slider()]:s.includes('status')?[el({},models[selected][value])]:[];
menu.querySelector=s=>menu.querySelectorAll(s)[0]||null;
global.document={querySelectorAll:s=>s.includes('data-composer')?[b]:opened?[menu]:[],getElementById:()=>opened?menu:null,activeElement:b};
global.KeyboardEvent=class {constructor(type,opts){Object.assign(this,opts);}};
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','GPT-HotKeys Extension','Resources','adapter.js'),'utf8'));
(async()=>{
 const A=global.ModelPicker,guard=()=>{};
 assert.equal(A.disabled(el({'data-disabled':'false'})),false);
 assert.equal(A.disabled(el({'data-disabled':''})),true);
 assert.deepEqual(A.blockedReasons(el({'aria-disabled':'true'})),['aria-disabled=true']);
 const inertRow=el(); inertRow.closest=()=>({tagName:'DIV'});
 assert.deepEqual(A.blockedReasons(inertRow),['inert on DIV']);
 const original=A.info(await A.open(guard));assert.equal(original.effort,'medium');
 await A.choose('GPT-6.3 Astra',guard);
 assert.equal((await A.move(2,guard)).effort,'high');
 const levels=[];
 for(let i=0;i<5;i++)levels.push((await A.move(i,guard)).effort);
 assert.deepEqual(levels,models['GPT-6.3 Astra']);
 await A.restore(original,guard);await A.close();
 assert.equal(selected,'GPT-6.2 Sol');assert.equal(value,1);assert.equal(opened,false);
 console.log('PASS: model selection, slider enumeration, restoration, closing, disabled attribute checks (mock DOM).');
})().catch(e=>{console.error(e);process.exitCode=1;});
