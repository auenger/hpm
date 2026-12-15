import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../captures');

// Records the live WebGL canvas of the real website. No re-created animation.
export async function recordCanvas(page,name,seconds,events=[]) {
  await mkdir(root+'/'+name,{recursive:true});
  const metadata=await page.evaluate(()=>{
    const canvas=renderer.domElement;
    const stream=canvas.captureStream(30);
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8'].find(t=>MediaRecorder.isTypeSupported(t));
    const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:18000000});
    const chunks=[];
    const ready=new Promise(resolve=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      recorder.onstop=async()=>{
        const buffer=await new Blob(chunks,{type:mime}).arrayBuffer();
        const bytes=new Uint8Array(buffer);let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        stream.getTracks().forEach(track=>track.stop());resolve(btoa(binary));
      };
    });
    window.__hpmPromoRecording={recorder,ready};recorder.start(250);
    return {width:canvas.width,height:canvas.height,mime};
  });
  const started=performance.now(),log=[];
  for(const event of events){
    await new Promise(r=>setTimeout(r,Math.max(0,event.at*1000-(performance.now()-started))));
    await event.run(page);log.push({action:event.name,at:(performance.now()-started)/1000});
  }
  await new Promise(r=>setTimeout(r,Math.max(0,seconds*1000-(performance.now()-started))));
  const data=await page.evaluate(async()=>{
    const state=window.__hpmPromoRecording;state.recorder.stop();
    const encoded=await state.ready;delete window.__hpmPromoRecording;return encoded;
  });
  await writeFile(root+'/'+name+'/native.webm',Buffer.from(data,'base64'));
  await writeFile(root+'/'+name+'/capture.json',JSON.stringify({name,duration:seconds,method:'live-webgl-mediarecorder',...metadata,log},null,2));
  console.log({shot:name,seconds,...metadata,actions:log});
}
