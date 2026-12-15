import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const context={window:{}};
runInNewContext(read('local/outfit-fx-catalog.js'),context);
const {items,effects,stats}=context.window.outfitFxCatalog;
const dresses=JSON.parse(read('configs/role_dress.json'));
const nativeItems=JSON.parse(read('configs/item.json'));
const persistent=JSON.parse(read('configs/changzhu.json'));
test('outfit effect references match the item mini_type and native persistent/footstep configuration',()=>{
 assert.equal(stats.items,Object.keys(items).length);
 assert.equal(stats.effects,Object.keys(effects).length);
 for(const [id,entry] of Object.entries(items)){
  const dress=dresses[String(nativeItems[id].mini_type)];assert.equal(dress.id,entry.dressId);
  if(entry.idle){assert.equal(entry.idle,persistent[String(dress.persist_effect_id)].sfx_path);assert.ok(effects[entry.idle].layers.length>0)}
  if(entry.move){assert.equal(entry.move,dress.move_effect);assert.ok(effects[entry.move].layers.length>0)}
 }
});
test('all indexed effect models and texture atlases are available locally',()=>{
 const paths=new Set();let layers=0;
 for(const [source,effect] of Object.entries(effects)){
  assert.ok(existsSync(new URL('originals/'+source,root)),source);
  for(const layer of effect.layers){
   layers++;assert.ok(layer.pos.every(Number.isFinite));assert.ok(layer.life>0);
   if(layer.model)paths.add(layer.model);
   for(const texture of Object.values(layer.shaderTextures||{}))paths.add(texture.url);
   if(layer.texture){paths.add(layer.texture.url);for(const rect of layer.texture.frames){assert.equal(rect.length,4);assert.ok(rect.every(Number.isFinite));assert.ok(rect[2]>0&&rect[3]>0)}}
  }
 }
 assert.equal(layers,stats.layers);for(const path of paths)assert.ok(existsSync(new URL(path,root)),path);
});
