const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),cp=require('child_process');
const {chromium}=require('playwright');
const root=process.cwd(),dir='originals/animation/spine/biaoqingbao';
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(f=>f.isDirectory()?walk(path.join(p,f.name)):[path.join(p,f.name)]);
const index=new Map();for(const p of ['gallery.js',...walk('downloads').filter(p=>p.endsWith('/gallery.js'))]){let ctx={window:{}};vm.runInNewContext(fs.readFileSync(p,'utf8'),ctx);for(const v of ctx.window.collection)index.set(v[0],v[1])}
const dest='animated';fs.mkdirSync(dest,{recursive:true});
(async()=>{let b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});let pg=await b.newPage();
await pg.setContent('<canvas></canvas>');for(const p of ['pixi','spine'])await pg.addScriptTag({path:path.resolve(root,'vendor/spine',p+'.js')});
await pg.evaluate(()=>{window.app=new PIXI.Application({width:224,height:224,antialias:true,backgroundAlpha:0,preserveDrawingBuffer:true,autoStart:false});});
let records=[],errors=[]; const shard=Number(process.env.HPM_SHARD||0),total=Number(process.env.HPM_SHARDS||1);let seqNo=0;
for(const p of walk(dir).filter(n=>n.endsWith('.json'))){
if(seqNo++%total!==shard)continue; const base=p.slice(0,-5), ap=base+'.atlas';if(!fs.existsSync(ap))continue;
try{const json=JSON.parse(fs.readFileSync(p));const atlas=fs.readFileSync(ap,'utf8').replace(/^\s*([^\s]+\.png)\s*$/gm,'\n$1');const pages=[...atlas.matchAll(/(?:^|\n)([^\r\n]+\.png)\r?\nsize:/g)].map(m=>m[1]);let imgs={};
for(const filename of pages){const src=path.join(path.dirname(p),filename.replace(/\.png$/,'.astc')).replace(/^originals\//,'');const peers=fs.readdirSync(path.dirname(p)).filter(n=>n.endsWith('.astc'));const only=pages.length===1&&peers.length===1?path.join(path.dirname(src),peers[0]):'';const im=index.get(src)||index.get(src.replace(/\.astc$/,'.png'))||index.get(only);if(!im)throw Error('texture absent '+src);imgs[filename]='data:image/webp;base64,'+fs.readFileSync(im).toString('base64')}
for(const anim of Object.keys(json.animations||{})){
 const id=crypto.createHash('sha1').update(p+anim).digest('hex').slice(0,14);const out=dest+'/'+id+'.gif';
 if(!fs.existsSync(out)){
 const frames=await pg.evaluate(async({json,atlas,imgs,anim})=>{
 const textures={};for(const [name,url] of Object.entries(imgs)){const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width+4;canvas.height=img.height+4;canvas.getContext('2d').drawImage(img,0,0);textures[name]=PIXI.BaseTexture.from(canvas)}
 const ta=await new Promise((ok,no)=>{let timer=setTimeout(()=>no(Error('atlas timeout')),3000);new PIXI.spine.TextureAtlas(atlas,(name,cb)=>{if(textures[name])cb(textures[name]);else no(Error('missing atlas page '+name))},v=>{clearTimeout(timer);ok(v)})});
 const parser=new PIXI.spine.SpineParser();const data=parser.createJsonParser().readSkeletonData(ta,json);const unit=new PIXI.spine.Spine(data);unit.autoUpdate=false;app.stage.addChild(unit);unit.state.setAnimation(0,anim,true);unit.update(0);const duration=data.findAnimation(anim).duration;const n=Math.max(2,Math.min(170,Math.ceil(duration*12)));const dt=duration/n;
 let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
 for(let i=0;i<n;i++){const br=unit.getLocalBounds();x=Math.min(x,br.x);y=Math.min(y,br.y);right=Math.max(right,br.right);bottom=Math.max(bottom,br.bottom);unit.update(dt)}
 const scale=Math.min(216/Math.max(right-x,1),216/Math.max(bottom-y,1));unit.scale.set(scale);unit.position.set(112-(right+x)*scale/2,112-(bottom+y)*scale/2);
 unit.state.setAnimation(0,anim,true);unit.update(0);const frames=[];
 for(let i=0;i<n;i++){app.renderer.render(app.stage);frames.push(app.view.toDataURL('image/png').split(',')[1]);unit.update(dt)}
 app.stage.removeChild(unit);unit.destroy({children:true});ta.dispose();return {frames,fps:duration?n/duration:12}
 },{json,atlas,imgs,anim});
 const bytes=Buffer.concat(frames.frames.map(s=>Buffer.from(s,'base64')));const seq=path.join(require('os').tmpdir(),'hpm-'+process.pid+'-frames.mpng');fs.writeFileSync(seq,bytes);let r=cp.spawnSync('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(frames.fps),'-i',seq,'-vf','split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=100','-loop','0',out+'.tmp.gif'],{timeout:30000});if(r.status)throw Error(r.stderr.toString());fs.renameSync(out+'.tmp.gif',out);
 }
 records.push([base.replace('originals/','')+'/'+anim+'.gif',out,p,224,224]);
}
}catch(e){errors.push([p,e.message.split('\n')[0]])}
}
fs.writeFileSync('animated-'+shard+'.js','window.animated='+JSON.stringify(records)+';');fs.writeFileSync('animation-unavailable-'+shard+'.json',JSON.stringify(errors));console.log(records.length,errors.length,errors.slice(0,4));await b.close();
})().catch(e=>{console.error(e);process.exit(1)})
