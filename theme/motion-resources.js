// Keep only a few downloaded bundles; the catalogue itself contains no animation frames.
const motionBundleCache=new Map();
function loadMotionResource(key){
 const url=window.playerMotionCatalog?.bundles[key];
 if(!url)return Promise.reject(Error('未找到这个动作的素材'));
 let pending=motionBundleCache.get(url);
 if(pending){motionBundleCache.delete(url);motionBundleCache.set(url,pending)}
 else{
  pending=fetch(url).then(response=>{if(!response.ok)throw Error('动作下载失败，请再试一次');return response.json()}).catch(error=>{if(motionBundleCache.get(url)===pending)motionBundleCache.delete(url);throw error});
  motionBundleCache.set(url,pending);
  while(motionBundleCache.size>3)motionBundleCache.delete(motionBundleCache.keys().next().value)
 }
 return pending.then(bundle=>{if(!bundle[key])throw Error('动作资源不完整');return bundle[key]})
}
function decodeMotionValues(property,raw,packing){
 const bytes=Uint8Array.from(atob(raw),char=>char.charCodeAt(0));
 if(!packing)return new Float32Array(bytes.buffer);
 const width=property==='quaternion'?4:3,delta=new Uint16Array(bytes.buffer),values=new Float32Array(delta.length),previous=new Uint32Array(width);
 for(let i=0;i<delta.length;i++){const component=i%width;previous[component]=(previous[component]+delta[i])&65535;values[i]=packing.min[component]+previous[component]*packing.step[component]}
 if(width===4)for(let i=0;i<values.length;i+=4){const length=Math.hypot(values[i],values[i+1],values[i+2],values[i+3]);if(length)for(let j=0;j<4;j++)values[i+j]/=length}
 return values
}
