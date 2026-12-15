// Times follow the spoken keywords, including their repetitions in the final line.
const beats = [
  [3.9,7.36,'clock'], [7.68,9.48,'sun'], [9.69,11.23,'spider'],
  [11.35,12.87,'claw'], [13,14.26,'cup'], [14.38,16.04,'web'],
  [16.22,17.63,'puzzled'], [22.79,23.82,'sun'], [24.48,25.46,'spider'], [25.78,26.35,'claw'],
  [26.56,27.76,'web'], [29.05,29.95,'sun'], [30.62,31.62,'spider'],
  [31.98,32.5,'claw'], [33.06,33.87,'web']
];
const art = {
  clock:'sprites/aef105aa64142e/5.webp', sun:'pictures/image/61655611.webp',
  spider:'sprites/d86e0eacc854c7/6.webp', claw:'sprites/a4822d34105d07/7.webp',
  cup:'sprites/b9a9f992fc31d5/0.webp', web:'pictures/image/2d52d12d.webp',
  puzzled:'pictures/image/f5399e13.webp'
};

// Render into the same canvas as the actors so a canvas recording includes
// the stickers. Animation takes its time from the dialogue even after a seek.
export async function wordStickers(renderer, timeline = beats, images = art) {
  const T=THREE, loader=new T.ImageLoader(), layer=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,5);
  camera.position.z=2;
  const sprites=new Map(await Promise.all(Object.entries(images).map(async ([word,file])=>{
    const image=await loader.loadAsync('/'+file);
    const stamp=document.createElement('canvas');
    stamp.width=image.width+12;stamp.height=image.height+12;
    const ctx=stamp.getContext('2d');
    ctx.shadowColor='#ffedcd';ctx.shadowBlur=2;
    ctx.drawImage(image,6,6);ctx.drawImage(image,6,6);
    const map=new T.CanvasTexture(stamp);map.encoding=T.sRGBEncoding;
    const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
    sprite.visible=false;layer.add(sprite);
    return [word,sprite];
  })));
  let previous;
  return function draw(time,aspect) {
    const beat=timeline.find(([start,end])=>time>=start&&time<end);
    if(previous)previous.visible=false;
    if(!beat)return;
    const [start,end,word]=beat, sprite=sprites.get(word);
    const age=time-start;
    const entrance=T.MathUtils.smoothstep(age,0,.11);
    const alpha=entrance*(1-T.MathUtils.smoothstep(time,end-.1,end));
    const baseSize=word==='clock' ? .50 : .40;
    const size=baseSize*(.8+.2*entrance+.07*Math.sin(Math.min(1,age/.23)*Math.PI));
    const image=sprite.material.map.image;
    sprite.scale.set(size/aspect,size*image.height/image.width,1);
    sprite.position.set(.72,.56+.025*entrance,0);
    sprite.material.rotation=.07*Math.cos(age*7)*Math.exp(-age*3);
    sprite.material.opacity=alpha;sprite.visible=true;previous=sprite;
    renderer.autoClear=false;
    renderer.render(layer,camera);
    renderer.autoClear=true;
  };
}
