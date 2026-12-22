const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..','GPT-HotKeys Extension','Resources');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

(async()=>{
  let handler, world, injected, saved={}, calls=0, noPicker=false;
  const native=['min','standard','extended','xhigh','max'];
  const labels=['Lekki','Średni','Wysoki','Bardzo wysoki','Maks.'];
  function version(id,label,slug,efforts=native){
    return {id,label,options:efforts.map((x,i)=>({slug,thinkingEffort:x,selectedLabel:labels[native.indexOf(x)],
      selectedDisplayVersion:label.replace('GPT-',''),isAvailable:true}))};
  }
  const astra=version('6.3 Astra','GPT-6.3 Astra','gpt-6.3-astra-wm');
  const sol=version('6.2','GPT-6.2 Sol','gpt-6-2-thinking-wm',['standard','extended','xhigh']);
  sol.options.unshift({slug:'gpt-6-2-instant',selectedLabel:'Szybki',selectedDisplayVersion:'6.2 Sol',isAvailable:true});
  const latest={id:'latest',label:'Domyślny',options:[
    {slug:'gpt-6-2',selectedLabel:'Szybki',versionLabel:'6.2 Sol',isAvailable:true},
    ...sol.options.slice(1,3),...astra.options.slice(0,2)]};
  const versions=[latest,astra,sol,version('6.1 Terra','GPT-6.1 Terra','gpt-6.1-terra-wm'),version('6 Luna','GPT-6 Luna','gpt-6-luna-wm')];
  for(let i=0;i<10;i++)versions.push(version('older'+i,'Older '+i,'legacy-'+i,i===5||i===7?native.slice(0,3):native));
  const rows=versions.map((v,i)=>({id:v.id,label:v.label,disabled:false,...(i>=5?{pickerGroupId:'older'}:{})}));
  const props={models:{versionOptions:versions},selectedModel:{versionId:'latest',slug:'gpt-6-2-thinking-wm',thinkingEffort:'standard'},isLoading:false};
  const fiber={memoizedProps:{modelListConfig:{options:rows}},return:{memoizedProps:props,return:null}};
  const button={isConnected:true,getClientRects:()=>[1],__reactFiber$test:fiber,click(){throw Error('scan clicked!');}};
  const browser={runtime:{id:'local',onMessage:{addListener:fn=>handler=fn}},
    scripting:{executeScript:async args=>{
      calls++;world=args.world;injected=args.func;
      assert.deepEqual(Array.from(args.target.frameIds),[0]);
      const page={document:{querySelectorAll:()=>noPicker?[]:[button]},location:{origin:'https://chatgpt.com',pathname:'/c/test'}};
      return [{frameId:0,result:vm.runInNewContext('('+args.func.toString()+')()',page)}];
    }},storage:{local:{set:async d=>Object.assign(saved,d)}}};
  const ctx=vm.createContext({browser,TextEncoder});
  vm.runInContext(read('scan-storage.js'),ctx);vm.runInContext(read('background.js'),ctx);
  const sender={id:'local',url:'https://chatgpt.com/c/test',tab:{id:5},frameId:0};
  const request=()=>new Promise(resolve=>assert.equal(handler({type:'model-switcher-read-react'},sender,resolve),true));
  const result=await request();
  assert.equal(world,'MAIN');assert(injected);assert(result.ok);
  assert.equal(result.models.length,15);assert.equal(result.models.reduce((n,m)=>n+m.levels.length,0),70);
  assert.equal(result.models[0].levels[1].effort,'medium');assert.equal(result.models[0].levels[4].effort,'medium');
  assert.equal(result.models[0].levels[1].slug,'gpt-6-2-thinking-wm');
  assert.equal(result.models[0].levels[4].slug,'gpt-6.3-astra-wm');
  assert.equal(result.models[5].group,'older');assert.equal(result.selected.versionId,'latest');
  assert.equal(handler({type:'model-switcher-read-react'},{...sender,url:'https://example.com/'},()=>{}),undefined);
  assert.equal(handler({type:'model-switcher-read-react'},{...sender,frameId:2},()=>{}),undefined);
  assert.equal(calls,1);
  noPicker=true;const absent=await request();assert.equal(absent.ok,false);
  assert.equal(absent.pickerCounts.visiblePrimary,0);assert.equal(absent.pickerCounts.containers,0);noPicker=false;
  props.isLoading=true;assert.equal((await request()).ok,false);props.isLoading=false;
  rows[1].disabled=true;assert.equal((await request()).models[1].available,false);rows[1].disabled=false;
  astra.options[2].isAvailable=false;assert.equal((await request()).models[1].levels[2].available,false);astra.options[2].isAvailable=true;
  const original=versions.pop();assert.equal((await request()).ok,false);versions.push(original);
  require('../GPT-HotKeys Extension/Resources/levels.js');const L=global.ModelSwitcherLevels;
  const model=result.models[0];
  const binding=L.assign({model:'Domyślny'},model.levels[4],model);
  assert.equal(binding.modelId,'latest');assert.equal(binding.modelSlug,'gpt-6.3-astra-wm');
  const translated={...model,name:'Default',levels:model.levels.map(l=>({...l,label:'Other',display:'Other'}))};
  assert.equal(L.findModel([translated],binding),translated);
  assert.equal(L.resolve(translated,binding),translated.levels[4]);
  assert.equal(L.resolve(model,{effort:'medium',levelValue:4,levelMin:0,levelMax:4,levelLabel:'Średni, 5 z 5.',levelDisplay:'6.3 Astra Średni',levelDuplicate:true}),model.levels[4]);
  console.log('PASS: 70 options, older groups, availability, stable IDs, existing bindings, page-world injection and origin checks.');
})().catch(err=>{console.error(err);process.exitCode=1;});
