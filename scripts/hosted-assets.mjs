// The private release is a build input. Only runtime files selected by the
// gallery and dance builders are copied to the public Pages directory.
import {createWriteStream} from 'node:fs';
import {access, mkdir, readFile, rename, rm} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';

async function assetDownloadError(response,name){
  const host=new URL(response.url).hostname;
  let reason='访问被拒绝';
  if(host==='api.github.com'){
    const data=await response.json().catch(()=>({}));
    const message=String(data.message||'');
    if(response.headers.get('x-ratelimit-remaining')==='0'||/rate limit/i.test(message))reason='GitHub API 请求限流';
    else if(/resource not accessible by personal access token/i.test(message)){
      reason='GitHub 令牌没有读取发布附件的权限';
    }
    else if(/bad credentials/i.test(message))reason='GitHub 凭据无效';
    else if(/not found/i.test(message))reason='GitHub 仓库或附件对此令牌不可见';
    else if(/saml|single sign.on/i.test(message))reason='组织要求 SSO 授权';
    else if(/blocked|restrict|policy/i.test(message))reason='GitHub 访问策略限制';
  }
  return Error('读取 '+name+' 失败 ('+host+', HTTP '+response.status+')：'+reason);
}

async function available(path){
  try{await access(path);return true}catch(error){if(error.code==='ENOENT')return false;throw error}
}

export async function prepareHostedAssets(){
  const gallery=JSON.parse(await readFile('scripts/media-assets.json'));
  const runtime=JSON.parse(await readFile('scripts/runtime-assets.json'));
  const original=await Promise.all(Object.keys({...gallery,...runtime}).map(async name=>
    await available('release-build/runtime/'+name)||await available('.asset-cache/'+name)));
  if(original.every(Boolean))return gallery;

  const packs=JSON.parse(await readFile(new URL('./pages-assets.json',import.meta.url)));
  const galleryPacks={},missing=[];
  for(const [name,pack] of Object.entries(packs)){
    if(pack.group==='gallery')galleryPacks[name]=pack.sha256;
    if(!await available('.asset-cache/'+name))missing.push(name);
  }
  if(!missing.length)return galleryPacks;
  const token=process.env.HPM_ASSETS_TOKEN;
  if(!token)throw Error('缺少本地素材包。请在构建环境配置 HPM_ASSETS_TOKEN（仅需 auenger/hpm 的 Contents: read）。');
  await mkdir('.asset-cache',{recursive:true});
  let index=0;
  async function worker(){
    while(index<missing.length){
      const name=missing[index++],id=packs[name].id;
      if(!Number.isSafeInteger(id))throw Error('缺少 Release 附件编号 '+name);
      const out='.asset-cache/'+name,temporary=out+'.part-'+process.pid;
      try{
        const response=await fetch('https://api.github.com/repos/auenger/hpm/releases/assets/'+id,{
          headers:{Accept:'application/octet-stream',Authorization:'Bearer '+token,'User-Agent':'hpm-pages-build'}
        });
        if(!response.ok)throw await assetDownloadError(response,name);
        const hash=createHash('sha256');
        await pipeline(response.body,async function*(stream){for await(const chunk of stream){hash.update(chunk);yield chunk}},createWriteStream(temporary));
        if(hash.digest('hex')!==packs[name].sha256)throw Error('素材包校验失败 '+name);
        await rename(temporary,out);
      }finally{await rm(temporary,{force:true})}
    }
  }
  await Promise.all(Array.from({length:4},worker));
  return galleryPacks;
}
