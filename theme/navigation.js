const navCenters=floorPolygons.map(poly=>poly.reduce((a,v)=>[a[0]+v[0]/poly.length,a[1]+v[1]/poly.length],[0,0]));
function floorIndex(x,z){
 return floorPolygons.findIndex(p=>{
   const cross=p.map(([a,b],i)=>{const [c,d]=p[(i+1)%p.length];return (c-a)*(z-b)-(d-b)*(x-a)});
   return Math.min(...cross)>=-.001||Math.max(...cross)<=.001
 })
}
// Adjacent tiles may split a long edge into multiple shorter edges.
function portal(a,b,c,d){
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(!length)return;
 if([c,d].some(p=>Math.abs(dx*(p[1]-a[1])-dz*(p[0]-a[0]))>.01))return;
 const project=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(length*length);
 const lo=Math.max(0,Math.min(project(c),project(d))),hi=Math.min(1,Math.max(project(c),project(d)));
 if((hi-lo)*length>.1)return [a[0]+dx*(lo+hi)/2,a[1]+dz*(lo+hi)/2]
}
const navLinks=floorPolygons.map(()=>[]);
for(const [i,p] of floorPolygons.entries())for(let j=i+1;j<floorPolygons.length;j++){
 const q=floorPolygons[j];let gate;
 for(let a=0;a<p.length&&!gate;a++)for(let b=0;b<q.length&&!gate;b++)gate=portal(p[a],p[(a+1)%p.length],q[b],q[(b+1)%q.length]);
 if(gate){navLinks[i].push([j,gate]);navLinks[j].push([i,gate])}
}
function floorRoute(start,end){
 const src=floorIndex(start.x,start.z),dst=floorIndex(end.x,end.z);if(src<0||dst<0)return [];
 const queue=[src],parents=new Map([[src,null]]);
 for(let i=0;i<queue.length&&!parents.has(dst);i++)for(const [n,gate] of navLinks[queue[i]])if(!parents.has(n)){parents.set(n,[queue[i],gate]);queue.push(n)}
 if(!parents.has(dst))return [];
 const route=[end];for(let n=dst;n!==src;){const [p,gate]=parents.get(n);route.unshift(new THREE.Vector3(gate[0],0,gate[1]));n=p}
 return route
}
