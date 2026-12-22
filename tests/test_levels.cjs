const assert=require('node:assert/strict');
require('../GPT-HotKeys Extension/Resources/levels.js');
const L=global.ModelSwitcherLevels;
const model={name:'Default',levels:[
 {effort:'medium',value:0,min:0,max:2,label:'Medium (Sol)',display:'Sol Medium'},
 {effort:'medium',value:1,min:0,max:2,label:'Medium (Astra)',display:'Astra Medium'},
 {effort:'high',value:2,min:0,max:2,label:'High',display:'Astra High'}
]};
assert.equal(L.resolve(model,{effort:'medium'}),null);
const binding=L.assign({model:'Default'},model.levels[1],model);
assert.equal(L.resolve(model,binding),model.levels[1]);
assert.equal(binding.levelDuplicate,true);
assert(L.matchesState(model,model.levels[1],{...model.levels[1],model:'Default'},true));
assert(!L.matchesState(model,model.levels[1],{...model.levels[0],model:'Default'},true));
assert.equal(L.resolve({...model,levels:[model.levels[0]]},binding),null);
assert.equal(L.resolve(model,{effort:'high'}),model.levels[2]);
assert.equal(L.resolve({...model,levels:model.levels.map(l=>({...l,display:'different'}))},binding),null);
L.assign(binding,model.levels[2],model);assert.equal(binding.levelDuplicate,false);
assert.equal(L.resolve(model,binding),model.levels[2]);
console.log('PASS: duplicate effort mapping, legacy compatibility, stale duplicate rejection.');
