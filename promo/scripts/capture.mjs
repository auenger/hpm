import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../captures');
export async function record(page,name,seconds,events=[]){
 const dir=root+'/'+name;await mkdir(dir,{recursive:true});const frames=[],log=[];let chain=Promise.resolve(),next=0;
 const start=performance.now();
 while(performance.now()-start<seconds*1000){
  const elapsed=(performance.now()-start)/1000;
  while(next<events.length&&events[next].at<=elapsed){const event=events[next++];chain=chain.then(async()=>{log.push({action:event.name,at:(performance.now()-start)/1000});await event.run(page)}).catch(error=>{log.push({action:event.name,error:String(error)});throw error})}
  const begin=performance.now();const screenshot=await page.cdp('Page.captureScreenshot',{format:'jpeg',quality:92,fromSurface:true});
  const time=(begin+performance.now())/2-start;const file=String(frames.length).padStart(5,'0')+'.jpg';
  await writeFile(dir+'/'+file,Buffer.from(screenshot.data,'base64'));frames.push({file,time:time/1000});
 }
 await chain;await writeFile(dir+'/capture.json',JSON.stringify({name,duration:seconds,frames,log},null,2));
 console.log({shot:name,seconds,frames:frames.length,fps:Math.round(frames.length/seconds),actions:log});return {name,frames:frames.length}
}
