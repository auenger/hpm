// The private release is a build input. Only runtime files selected by the
// gallery and dance builders are copied to the public Pages directory.
import {createWriteStream} from 'node:fs';
import {access, mkdir, readFile, rename, rm} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';

export async function prepareHostedAssets(){
  const packs={...JSON.parse(await readFile('scripts/media-assets.json')),...JSON.parse(await readFile('scripts/runtime-assets.json'))};
  const ids=JSON.parse(await readFile(new URL('./release-asset-ids.json',import.meta.url)));
  const missing=[];
  for(const name of Object.keys(packs)){
    try{await access('release-build/runtime/'+name);continue}catch{}
    try{await access('.asset-cache/'+name);continue}catch{}
    missing.push(name);
  }
  if(!missing.length)return;
  const token=process.env.HPM_ASSETS_TOKEN;
  if(!token)throw Error('缺少本地素材包。请在构建环境配置 HPM_ASSETS_TOKEN（仅需 auenger/hpm 的 Contents: read）。');
  await mkdir('.asset-cache',{recursive:true});
  let index=0;
  async function worker(){
    while(index<missing.length){
      const name=missing[index++],id=ids[name];
      if(!Number.isSafeInteger(id))throw Error('缺少 Release 附件编号 '+name);
      const out='.asset-cache/'+name,temporary=out+'.part';
      try{
        const response=await fetch('https://api.github.com/repos/auenger/hpm/releases/assets/'+id,{
          headers:{Accept:'application/octet-stream',Authorization:'Bearer '+token,'User-Agent':'hpm-pages-build'}
        });
        if(!response.ok)throw Error('私有素材包读取失败 '+name+' (HTTP '+response.status+')');
        const hash=createHash('sha256');
        await pipeline(response.body,async function*(stream){for await(const chunk of stream){hash.update(chunk);yield chunk}},createWriteStream(temporary));
        if(hash.digest('hex')!==packs[name])throw Error('素材包校验失败 '+name);
        await rename(temporary,out);
      }finally{await rm(temporary,{force:true})}
    }
  }
  await Promise.all(Array.from({length:4},worker));
}
