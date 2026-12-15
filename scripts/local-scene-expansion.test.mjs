import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,openSync,readSync,closeSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const json=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const index=json('local/scene-archive.json'),exhibits=json('local/scene-exhibits.json'),venues=json('local/ballroom-venues.json');
test('every locally archived scene received a real independent-prop conversion attempt',()=>{
 const present=index.rows.filter(r=>r.present);
 assert.equal(present.length,exhibits.stats.attempted);
 for(const row of present){const attempt=exhibits.attempts[row.path];assert.ok(attempt,row.path);if(attempt.status==='ready'){const room=exhibits.exhibits[attempt.id];assert.equal(room.source,row.path);assert.ok(room.props.length);assert.equal(room.props.length,attempt.props)}else assert.ok(attempt.reason,row.path)}
 assert.equal(Object.keys(exhibits.exhibits).length,exhibits.stats.ready);
 assert.equal(present.filter(r=>r.ids.length&&exhibits.attempts[r.path].status==='ready').length,exhibits.stats.primaryReady);
});
test('new pavilions and exhibit objects use actual local, textured self-contained GLBs',()=>{
 const curated=venues.filter(r=>r.layout==='decorated-pavilion');assert.ok(curated.length>=12);
 const props=new Map();for(const room of [...curated,...Object.values(exhibits.exhibits)])for(const prop of room.props){assert.ok(prop.size.every(n=>Number.isFinite(n)&&n>=0));assert.ok(prop.textureCoverage>=.45);props.set(prop.url,prop)}
 for(const [url,prop] of props){assert.ok(existsSync(new URL('originals/'+prop.source,root)),prop.source);const fd=openSync(new URL(url,root),'r');try{const h=Buffer.alloc(20);readSync(fd,h,0,20,0);assert.equal(h.toString('ascii',0,4),'glTF');const meta=Buffer.alloc(h.readUInt32LE(12));readSync(fd,meta,0,meta.length,20);const gltf=JSON.parse(meta.toString());assert.equal(gltf.extras.source,prop.source);assert.equal(gltf.extras.originalLayout,false);assert.ok(gltf.images.length);assert.ok(gltf.images.every(image=>image.bufferView!==undefined&&!image.uri));}finally{closeSync(fd)}}
});
