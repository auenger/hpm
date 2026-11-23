const id=n=>document.getElementById(n),stage=id('stage'),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.01,10000);
let renderer,controls,model,helper,mixer,playing=true,showBones=false,request=0;
try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.outputEncoding=THREE.sRGBEncoding;renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;stage.append(renderer.domElement);controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new THREE.HemisphereLight(0xfff6e8,0xad8f77,1.08));const sun=new THREE.DirectionalLight(0xffefd6,.9);sun.position.set(-3,7,5);scene.add(sun);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:1,far:100});sun.shadow.bias=-.0006;scene.add(sun.target);window.followSun=()=>{if(model){sun.target.position.copy(model.position);sun.position.copy(model.position).add(new THREE.Vector3(-15,38,12))}};
new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix()}).observe(stage)
}catch{ id('status').textContent='当前浏览器无法启动 WebGL，仍可下载和编辑下方文件。'}
function display(gltf,label,token,sex){
 if(token!==request)return;
 if(model){scene.remove(model);model.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material||[])){m.map?.dispose();m.dispose()}})}
 if(helper){scene.remove(helper);helper.geometry.dispose();helper.material.dispose()}
 model=gltf.scene;scene.add(model);helper=new THREE.SkeletonHelper(model);scene.add(helper);helper.visible=showBones;
 mixer=new THREE.AnimationMixer(model);if(gltf.animations.length)mixer.clipAction(gltf.animations[0]).play();
 id('play').hidden=!gltf.animations.length;id('bones').hidden=helper.bones.length===0;
 const box=new THREE.Box3().setFromObject(model),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),extent=Math.max(size.x,size.y,size.z,.04);
 controls.target.copy(center);camera.near=extent/1000;camera.far=extent*120;camera.updateProjectionMatrix();camera.position.copy(center).add(new THREE.Vector3(0,extent*.03,extent*1.9));controls.update();
 window.avatarReady?.(gltf,sex);id('current').textContent=label;id('status').textContent='';if(document.getElementById('panel')?.open)document.getElementById('panel').close();
}
const loader=new THREE.GLTFLoader(), clock=new THREE.Clock();
function fail(e){id('status').textContent='预览未能载入。可从下方打开对应模型文件。';console.warn(e)}
function starter(sex){
 if(!renderer)return;const token=++request;id('status').textContent='正在读取角色…';
 const loaded=g=>display(g,sex==='female'?'女玩家 · 原始待机动作':'男玩家 · 原始待机动作',token,sex);
 if(location.protocol!=='file:'){loader.load('editable/'+sex+'-player.glb',loaded,undefined,fail);return}
 const script=document.createElement('script');const consume=raw=>{const data=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));loader.parse(data.buffer,'',g=>display(g,sex==='female'?'女玩家 · 原始待机动作':'男玩家 · 原始待机动作',token,sex),fail)};
 script._consume=consume;window.loadStarter=raw=>document.currentScript?._consume?.(raw);script.onload=()=>script.remove();script.src='editable/'+sex+'-player.js';script.onerror=fail;document.head.append(script);
}
id('girl').onclick=()=>starter('female');id('boy').onclick=()=>starter('male');
id('play').onclick=()=>{playing=!playing;id('play').textContent=playing?'暂停动作':'播放动作'};
id('bones').onclick=()=>{showBones=!showBones;if(helper)helper.visible=showBones;id('bones').querySelector('span').textContent=showBones?'隐藏骨骼':'骨骼';id('bones').setAttribute('aria-pressed',showBones)};
function animate(){requestAnimationFrame(animate);const dt=clock.getDelta();window.moveAvatar?.(Math.min(dt,.1));if(playing)mixer?.update(Math.min(dt,.1));if(renderer){window.followSun?.();controls.update();window.updateRoomView?.();window.stepCompanion?.(playing?Math.min(dt,.1):0);renderer.render(scene,camera);window.renderStudentPortrait?.()}}animate();
const sections={boy:/\/(boy|male)\//,girl:/\/(girl|female)\//,wand:/mozhang|wand/,pet:/maotouying|shenqidongwu|xiuxiu|yuechishou|chongwu/,partner:/model\/(partner|canon|original)\//};
const words={'clothes':'服装 长袍 衣服','hair':'头发 发型','hat':'帽子','face':'妆容 脸型','body':'身体','scarf':'围巾','earring':'耳饰','brooch':'胸针','bag':'背包','glasses':'眼镜','mozhang':'魔杖','maotouying':'猫头鹰','shenqidongwu':'神奇动物 宠物'};
let results=[],offset=0;
function paths(p,kind){return kind==='mesh'?'editable/models/'+p.replace(/\.mesh$/,'.glb'):kind==='texture'?'editable/textures/'+p.replace(/\.astc$/,'.png'):kind==='skeleton'?'editable/skeletons/'+p.replace(/\.skeleton$/,'.json'):'originals/'+p}
function more(){const kind=id('kind').value;for(const p of results.slice(offset,offset+32)){
 const url=paths(p,kind),row=document.createElement('div');row.className='row';const head=document.createElement('div'),b=document.createElement('b'),sm=document.createElement('small');
 b.textContent=window.partLabels?.[p]||p.split('/').pop();sm.textContent=p;head.append(b,sm);row.append(head);
 if(kind==='mesh'&&location.protocol!=='file:'){const btn=document.createElement('button');btn.textContent='3D 预览';btn.onclick=()=>{const token=++request;id('status').textContent='正在读取部件…';loader.load(url,g=>display(g,b.textContent,token),undefined,fail)};row.append(btn)}
 const a=document.createElement('a');a.href=url;a.download=url.split('/').pop();a.textContent=kind==='motion'?'保存动作':kind==='mesh'?'GLB ↓':kind==='texture'?'PNG ↓':'JSON ↓';row.append(a);id('rows').append(row)
}offset+=32;id('more').hidden=offset>=results.length}
function filter(){const kind=id('kind').value,g=sections[id('group').value],s=id('find').value.toLowerCase().trim();results=window.editableFiles[kind].filter(p=>(!g||g.test(p))&&(!s||p.includes(s)||(window.partLabels?.[p]||'').includes(s)||Object.entries(words).some(([a,b])=>p.includes(a)&&b.includes(s))));offset=0;id('rows').replaceChildren();id('count').textContent=results.length.toLocaleString()+' 件';more()}
id('kind').onchange=filter;id('group').onchange=filter;id('find').oninput=filter;id('more').onclick=more;id('find').value=new URLSearchParams(location.search).get('asset')||'';
