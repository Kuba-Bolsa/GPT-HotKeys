const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'../GPT-HotKeys Extension/Resources');
function element(tag='div'){
  return {
    tag,children:[],attributes:{},hidden:false,disabled:false,value:'',textContent:'',style:{setProperty(){}},
    events:{},classList:{add(){}},
    setAttribute(k,v){this.attributes[k]=v;},
    append(...children){this.children.push(...children);},
    replaceChildren(){this.children=[];},
    addEventListener(name,handler){(this.events[name]??=[]).push(handler);},
    querySelector(tag){return this.children.find(x=>x.tag===tag)||this.children.map(x=>x.querySelector(tag)).find(Boolean);},
    get lastElementChild(){return this.children.at(-1);},
    focus(){},blur(){},
    dispatch(name,e={}){for(const handler of this.events[name]||[])handler(e);}
  };
}
(async()=>{
  const elements=new Map();
  const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},createElement:element};
  const get=id=>document.getElementById(id);
  const sol={id:'6.2',name:'GPT-6.2 Sol',available:true,levels:[
    {slug:'sol-fast',thinkingEffort:null,effort:'none',label:'Szybki'},
    {slug:'sol',thinkingEffort:'standard',effort:'medium',label:'Średni'},
    {slug:'sol',thinkingEffort:'extended',effort:'high',available:false},
    {slug:'sol',thinkingEffort:'xhigh',effort:'xhigh',label:'Bardzo wysoki'}]};
  const astra={id:'6.3',name:'GPT-6.3 Astra',available:true,levels:[
    {slug:'astra',thinkingEffort:'standard',effort:'medium',label:'Średni'},
    {slug:'astra',thinkingEffort:'extended',effort:'high',label:'Wysoki'}]};
  const latest={id:'latest',name:'Domyślny',available:true,levels:[sol.levels[1],astra.levels[0]]};
  for(const m of [sol,astra,latest])m.levels=m.levels.map((l,i)=>({...l,value:i,min:0,max:m.levels.length-1,display:m.name+' '+l.label}));
  const catalog={models:[latest,sol,astra],source:'react',scannedAt:1000};
  const db={catalog,bindings:[{key:'C:S:::Digit1',model:'Domyślny',modelId:'latest',
    modelSlug:'astra',thinkingEffort:'standard',effort:'medium'}]};
  const live={catalog,updatedAt:1000,scanStatus:'Scan complete.',persisted:true};
  const browser={storage:{local:{get:async()=>structuredClone(db),set:async values=>Object.assign(db,structuredClone(values))},
    onChanged:{addListener(){}}},tabs:{query:async()=>[{id:1}],sendMessage:async()=>live}};
  const ctx=vm.createContext({browser,document,setTimeout,clearTimeout});
  for(const file of ['levels.js','popup.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
  await flush();
  const row=()=>get('bindings').lastElementChild;
  const model=()=>row().querySelector('select');
  const range=()=>row().children[2].children[1].children[1].children[0];
  const output=()=>row().querySelector('output').textContent;
  assert.equal(model().value,'latest');
  assert.equal(model().children.find(o=>o.value==='latest').textContent,'Default');
  assert.equal(range().value,'1');assert.match(output(),/Astra.*Medium/);
  range().value='0';range().oninput();range().onchange();await flush();
  assert.equal(db.bindings[0].modelSlug,'sol');assert.equal(db.bindings[0].levelDuplicate,true);
  assert.equal(db.bindings[0].levelLabel,'Średni');

  get('add').onclick();await flush();
  assert.equal(model().value,'');assert.equal(range().disabled,true);
  assert.equal(db.bindings[1].model,'');
  const key=row().querySelector('input');
  key.dispatch('keydown',{code:'Digit2',key:'2',ctrlKey:true,shiftKey:true,preventDefault(){},stopPropagation(){}});
  await flush();assert.equal(db.bindings[1].key,'C:S:::Digit2');
  model().value='6.2';model().onchange();await flush();
  assert.equal(range().disabled,false);assert.equal(range().max,'2');assert.equal(output(),'Instant');
  range().value='2';range().oninput();assert.equal(output(),'Very high');
  assert.equal(db.bindings[1].effort,'none'); // preview does not save before commit
  range().onchange();await flush();
  assert.equal(db.bindings[1].levelValue,3);assert.equal(db.bindings[1].thinkingEffort,'xhigh');
  model().value='6.3';model().onchange();await flush();
  assert.equal(range().max,'1');assert.equal(output(),'Medium');
  range().value='1';range().onchange();await flush();assert.equal(output(),'High');
  assert.equal(db.bindings[1].modelSlug,'astra');assert.equal(db.bindings[1].thinkingEffort,'extended');
  model().value='';model().onchange();await flush();
  assert.equal(range().disabled,true);assert.equal(db.bindings[1].model,'');assert.equal(db.bindings[1].modelSlug,undefined);
  assert.match(row().children[1].innerHTML,/<svg/);
  assert.equal(row().children[1].attributes['aria-label'],'Remove shortcut');
  row().children[1].onclick();await flush();assert.equal(db.bindings.length,1);
  delete db.catalog;
  delete db.bindings;
  browser.tabs.query=async()=>[];
  async function reopen(){
    elements.clear();
    const context=vm.createContext({browser,document,setTimeout,clearTimeout});
    for(const file of ['scan-storage.js','levels.js','popup.js'])
      vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context);
    await flush();
  }
  await reopen();
  assert.equal(get('bindings').children.length,2);
  for(const [index,entry] of get('bindings').children.entries()){
    assert.equal(entry.querySelector('input').value,'⇧ ⌥ '+(index+1));
    const select=entry.querySelector('select');
    assert.equal(select.value,'');
    assert.equal(select.children[0].textContent,'Choose model…');
    assert(entry.children[2].children[1].children[1].children[0].disabled);
  }
  row().children[1].onclick();await flush();
  row().children[1].onclick();await flush();
  assert.deepEqual(db.bindings,[]);
  await reopen();
  assert.equal(get('bindings').children.length,0);
  console.log('PASS: English labels, available detents, stable identities, preview/commit, recording, initial shortcuts, removal and empty configuration persistence.');
})().catch(err=>{console.error(err);process.exitCode=1;});
