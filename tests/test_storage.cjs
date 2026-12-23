const assert=require('node:assert/strict');
require('../GPT-HotKeys Extension/Resources/scan-storage.js');
const S=global.ModelSwitcherStorage;
(async()=>{
 const data={catalog:{models:[{name:'Sol',available:true,levels:[{effort:'medium'}]}]},scanStatus:'Scan complete.',scanDiagnostic:{version:'0.1.5',stage:'complete',levels:[{model:'Sol',levels:Array.from({length:50},(_,i)=>({value:i,effort:'medium',label:'X'.repeat(500)}))}]}};
 const compact=S.compactDiagnostic(data.scanDiagnostic);
 assert(S.size(compact)<=3000);assert(compact.truncated);assert.equal(compact.version,'0.1.5');
 const state={bindings:[{key:'one',model:'Sol'}],scanDiagnostic:{old:true}};
 let calls=0;
 const local={set:async value=>{
   calls++;
   if(value.catalog&&state.scanDiagnostic?.old)throw Error('quota');
   if(value.scanDiagnostic)throw Error('diagnostic quota');
   Object.assign(state,value);
 },remove:async key=>{assert.equal(key,'scanDiagnostic');delete state[key];}};
 const result=await S.persist(local,data);
 assert(result.catalogSaved);assert(result.statusSaved);assert(!result.diagnosticSaved);
 assert.deepEqual(state.bindings,[{key:'one',model:'Sol'}]);assert.deepEqual(state.catalog,data.catalog);
 let handler,installed;
 global.browser={runtime:{id:'local',onMessage:{addListener:fn=>handler=fn},onInstalled:{addListener:fn=>installed=fn}},
   storage:{local:{get:async()=>({...state}),set:async values=>Object.assign(state,values),remove:async k=>delete state[k]}}};
 require('../GPT-HotKeys Extension/Resources/background.js');
 await installed({reason:'install'});
 assert.deepEqual(state.bindings,[{key:'one',model:'Sol'}]);
 delete state.bindings;
 await installed({reason:'update'});
 assert.equal(state.bindings,undefined);
 await installed({reason:'install'});
 assert.deepEqual(state.bindings,[
   {key:':S:A::Digit1',model:'',effort:''},
   {key:':S:A::Digit2',model:'',effort:''}
 ]);
 state.bindings=[];
 await installed({reason:'install'});
 assert.deepEqual(state.bindings,[]);
 assert.equal(handler({type:'model-switcher-save-scan',data},{id:'other',url:'https://chatgpt.com/'},()=>{}),undefined);
 const response=await new Promise(resolve=>assert.equal(handler({type:'model-switcher-save-scan',data},{id:'local',url:'https://chatgpt.com/c/test'},resolve),true));
 assert(response.ok&&response.catalogSaved&&response.diagnosticSaved);
 assert(calls>=3);
 console.log('PASS: diagnostic size cap, quota separation, preservation of bindings, background messaging.');
})().catch(err=>{console.error(err);process.exitCode=1;});
