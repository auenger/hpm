import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Composition, Img, Sequence, continueRender, delayRender, interpolate, registerRoot, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio, Video} from '@remotion/media';

const FPS=30;
const GOLD='#e4c47e', CREAM='#f6ecd5', INK='#0b121c';
const serif='HPMTitle, "Songti SC", serif';
const sans='"PingFang SC", "Helvetica Neue", Arial, sans-serif';
const clamp={extrapolateLeft:'clamp',extrapolateRight:'clamp'} as const;

function Fonts(){
  const [handle]=useState(()=>delayRender('Loading original title font'));
  useEffect(()=>{
    const font=new FontFace('HPMTitle',`url(${staticFile('fonts/hpm-title.ttf')})`);
    font.load().then(f=>{document.fonts.add(f);continueRender(handle)}).catch(()=>continueRender(handle));
  },[handle]);
  return null;
}

function Backdrop(){
  const f=useCurrentFrame();
  return <AbsoluteFill style={{background:'radial-gradient(ellipse at 48% 34%, #233041 0%, #101a27 42%, #080e16 90%)'}}>
    {Array.from({length:40},(_,i)=><div key={i} style={{position:'absolute',left:((i*137+57)%1040)+20,top:((i*263+71)%1800)+40,
      width:i%4===0?3:2,height:i%4===0?3:2,borderRadius:'50%',background:GOLD,
      opacity:.13+.1*Math.sin(f/40+i*1.7),transform:`translateY(${-f*.015*(i%3+1)}px)`}}/>)}
    <div style={{position:'absolute',left:64,right:144,top:156,height:1,background:'linear-gradient(90deg, #ddbc7370, #ddbc7310)'}}/>
  </AbsoluteFill>;
}

function Brand(){return <div style={{position:'absolute',top:88,left:64,right:150,display:'flex',alignItems:'center',justifyContent:'space-between',color:GOLD}}>
  <span style={{fontFamily:serif,fontSize:30,letterSpacing:2}}>✧ 霍格沃茨纪念册</span>
  <span style={{fontFamily:sans,fontSize:36,fontWeight:600,letterSpacing:1}}>hpm.pub</span>
</div>}

function Opening(){
  const f=useCurrentFrame(),{fps}=useVideoConfig();
  const enter=spring({fps,frame:f,config:{damping:22,stiffness:115}});
  const push=interpolate(f,[0,120],[1,1.035],clamp);
  return <AbsoluteFill style={{color:CREAM,fontFamily:sans}}>
    <Video src={staticFile('clips/14-ending-portrait.mp4')} trimBefore={15} muted objectFit="cover"
      style={{position:'absolute',left:-108,top:90,width:1296,height:1728,transform:`scale(${push})`,transformOrigin:'50% 40%'}}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,#08101be8 0%,#08101b99 18%,#08101b00 28%,#08101b00 60%,#08101bba 76%,#08101b 92%)'}}/>
    <div style={{position:'absolute',left:72,top:98,fontSize:28,letterSpacing:5,color:GOLD}}>HPM · 玩家纪念计划</div>
    <div style={{position:'absolute',left:72,top:185,fontFamily:serif,fontSize:112,lineHeight:1.14,
      transform:`translateY(${(1-enter)*18}px)`,textShadow:'0 4px 24px #0006'}}>回到<br/>霍格沃茨</div>
    <div style={{position:'absolute',left:72,top:1435,width:840}}>
      <div style={{fontFamily:serif,fontSize:44,lineHeight:1.5}}>还记得，你在这里的模样吗？</div>
      <div style={{fontSize:100,fontWeight:650,color:GOLD,letterSpacing:-1,marginTop:24}}>hpm.pub</div>
      <div style={{fontSize:27,letterSpacing:2,color:'#d2c5ac',marginTop:18}}>真实角色 · 自由换装 · 熟悉的寝室</div>
    </div>
  </AbsoluteFill>;
}

type ShotProps={clip:string;title:string;caption:string;sub?:string;chapter:string;trim?:number;push?:boolean;domain?:boolean};
function Shot({clip,title,caption,sub,chapter,trim=0,push=false,domain=false}:ShotProps){
  const f=useCurrentFrame(), {fps}=useVideoConfig();
  const enter=spring({fps,frame:f,config:{damping:22,stiffness:110,mass:1}});
  const scale=push?interpolate(f,[0,240],[1,1.035],clamp):1;
  const domainPulse=interpolate(f,[0,12,27,50,90,110,132],[.9,1.12,1,1,1,1.06,1],clamp);
  return <AbsoluteFill style={{color:CREAM,fontFamily:sans}}>
    <Brand/>
    <div style={{position:'absolute',left:72,top:183,width:864,display:'flex',alignItems:'baseline',gap:20,transform:`translateY(${(1-enter)*18}px)`}}>
      <span style={{fontFamily:sans,fontSize:22,color:GOLD,letterSpacing:3}}>{chapter}</span>
      <span style={{fontFamily:serif,fontSize:49,letterSpacing:1}}>{title}</span>
    </div>
    <div style={{position:'absolute',left:72,top:272,width:936,height:1248,overflow:'hidden',border:'1px solid #bba46b66',borderRadius:10,boxShadow:'0 22px 70px #0008'}}>
      <Video src={staticFile('clips/'+clip+'.mp4')} muted trimBefore={Math.round(trim*FPS)} objectFit="cover" style={{width:'100%',height:'100%',transform:`scale(${scale})`}}/>
      <div style={{position:'absolute',left:0,right:0,bottom:0,height:54,background:'linear-gradient(transparent, #0b121c66)'}}/>
    </div>
    <div style={{position:'absolute',left:72,top:1573,width:830,transform:`translateY(${(1-enter)*15}px)`,opacity:enter}}>
      {domain?<div style={{fontFamily:sans,color:GOLD,fontSize:76,fontWeight:600,letterSpacing:2,transform:`scale(${domainPulse})`,transformOrigin:'left center'}}>hpm.pub <span style={{fontFamily:serif,fontSize:38,fontWeight:400,letterSpacing:0}}>在这里，再次相遇</span></div>:
      <div style={{fontFamily:serif,fontSize:48,lineHeight:1.3,letterSpacing:1}}>{caption}</div>}
      <div style={{fontSize:27,color:'#c3c0b7',marginTop:14,letterSpacing:1}}>{domain?'打开浏览器，就能回到寝室':sub}</div>
    </div>
    <div style={{position:'absolute',left:72,right:150,top:1742,height:1,background:'#9e885238'}}/>
    <div style={{position:'absolute',top:1770,left:72,fontSize:23,color:'#9d9a90',letterSpacing:2}}>HARRY POTTER: MAGIC AWAKENED · 玩家纪念</div>
  </AbsoluteFill>;
}

function Ending(){
  const f=useCurrentFrame(),{fps}=useVideoConfig();
  const enter=spring({fps,frame:f-9,config:{damping:18,stiffness:100}});
  const pulse=interpolate(f,[0,25,50,85,110,133,170],[.84,1.065,1,1,1.08,1,1],clamp);
  const git=interpolate(f,[45,66],[0,1],clamp);
  return <AbsoluteFill style={{color:CREAM,fontFamily:sans,opacity:interpolate(f,[0,10],[0,1],clamp)}}>
    <div style={{position:'absolute',inset:0,overflow:'hidden'}}>
      <Video src={staticFile('clips/14-ending-portrait.mp4')} trimBefore={15} muted objectFit="cover" style={{position:'absolute',top:180,width:1080,height:1440}}/>
      <AbsoluteFill style={{background:'linear-gradient(180deg,#08101bf2 0%,#08101bdb 13%,#08101b18 35%,#08101b00 47%,#08101bbd 64%,#08101bf5 75%,#08101b 90%)'}}/>
    </div>
    <div style={{position:'absolute',top:122,left:72,color:GOLD,fontFamily:serif,fontSize:38,letterSpacing:6}}>霍格沃茨纪念册</div>
    <div style={{position:'absolute',top:218,left:72,fontFamily:serif,fontSize:82,lineHeight:1.28,transform:`translateY(${(1-enter)*24}px)`,opacity:enter}}>愿魔法<br/>永不落幕</div>
    <div style={{position:'absolute',left:72,top:1100,width:830}}>
      <div style={{fontSize:28,letterSpacing:4,color:'#e0cda7'}}>把那段魔法校园时光，留在这里</div>
      <div style={{marginTop:24,transform:`scale(${pulse})`,transformOrigin:'left center',color:GOLD,fontSize:146,fontWeight:650,letterSpacing:-3,lineHeight:1.25,textShadow:'0 0 40px #dfbd711f'}}>hpm.pub</div>
      <div style={{height:2,marginTop:14,width:interpolate(f,[10,40],[0,700],clamp),background:`linear-gradient(90deg, ${GOLD}, #e4c47e33)`}}/>
      <div style={{fontSize:31,marginTop:24,color:CREAM}}>浏览器打开 · 换装 · 动作 · 回忆</div>
      <div style={{marginTop:46,opacity:git,transform:`translateY(${(1-git)*14}px)`}}>
        <div style={{color:'#aab2be',fontSize:24,letterSpacing:4}}>GITHUB · 一起留下更多回忆</div>
        <div style={{fontSize:47,fontWeight:500,marginTop:10,color:CREAM}}>☆ auenger/hpm</div>
      </div>
      <div style={{fontSize:26,marginTop:43,lineHeight:1.8,color:'#b8b7b2'}}>玩家自制 · 非官方 · 非商业纪念<br/><span style={{fontSize:22}}>游戏素材及音乐版权归原权利人所有</span></div>
    </div>
  </AbsoluteFill>;
}

export function Film(){return <AbsoluteFill style={{background:INK}}>
  <Fonts/><Backdrop/>
  <Audio src={staticFile('audio/waltz-master.wav')} volume={f=>interpolate(f,[0,36,255,300,1950,2040],[0,.66,.66,1,1,0],clamp)}/>
  <Sequence name="寝室角色开场 · 立即展现实机建模" from={0} durationInFrames={120}><Opening/></Sequence>
  <Sequence name="寝室全身 · 网址强调" from={120} durationInFrames={60}><Shot clip="15-dorm-hero" trim={.5} chapter="01" title="再推开寝室的门" caption="" domain push/></Sequence>
  <Sequence name="实时换装 · 三套造型" from={180} durationInFrames={390}><Shot clip="12-outfits-hq" chapter="02" title="换上你喜欢的模样" caption="点选服饰，即时试穿" sub="火龙服 · 异界魅影 · 花园礼服"/></Sequence>
  <Sequence name="装扮全身展示" from={570} durationInFrames={150}><Shot clip="08-garden-portrait" chapter="02" title="留下此刻的你" caption="熟悉的装扮，熟悉的自己" sub="为回忆重新搭配一次" push/></Sequence>
  <Sequence name="右侧动作面板 · 打招呼" from={720} durationInFrames={180}><Shot clip="09-actions-ui" trim={1} chapter="03" title="让记忆动起来" caption="和过去的自己，打个招呼" sub="选择动作，角色即刻回应"/></Sequence>
  <Sequence name="原始骨骼 · 华尔兹舞步" from={900} durationInFrames={270}><Shot clip="16-waltz-wide" chapter="03" title="再跳一支华尔兹" caption="旋律响起，回忆也跟着转身" sub="游戏原始舞步 · 当前角色实机展示"/></Sequence>
  <Sequence name="四学院寝室切换" from={1170} durationInFrames={180}><Shot clip="13-houses" trim={.5} chapter="04" title="回到你的学院" caption="四个学院，同一份回忆" sub="寝室与装扮，都可以重新选择"/></Sequence>
  <Sequence name="魔咒卡册 · 实机浏览" from={1350} durationInFrames={75}><Shot clip="02-cards" chapter="05" title="翻开熟悉的魔咒" caption="每一张卡牌，都是一段回忆" sub="卡面 · 插画 · 动态素材"/></Sequence>
  <Sequence name="动态卡面" from={1425} durationInFrames={75}><Shot clip="03-card-animation" trim={.5} chapter="05" title="翻开熟悉的魔咒" caption="每一张卡牌，都是一段回忆" sub="卡面 · 插画 · 动态素材"/></Sequence>
  <Sequence name="动态表情 · 哈利和海德薇" from={1500} durationInFrames={120}><Shot clip="17-gif-memories" trim={.1} chapter="06" title="那些熟悉的小表情" caption="连聊天时的可爱，也留下了" sub="动态 GIF · 点开预览 · 随时收藏"/></Sequence>
  <Sequence name="舞会 · 飞翔天际" from={1620} durationInFrames={90}><Shot clip="04-ballroom" trim={2.5} chapter="07" title="当熟悉的旋律响起" caption="华尔兹 · 飞翔天际" sub="这支舞曲，你还记得吗？"/></Sequence>
  <Sequence name="首页 · 点燃纪念烟花" from={1710} durationInFrames={70}><Shot clip="01-home" trim={2} chapter="08" title="为回忆，放一束烟花" caption="愿魔法永不落幕" sub="为纪念与回忆而制作的玩家网站"/></Sequence>
  <Sequence name="hpm.pub · GitHub auenger/hpm" from={1770} durationInFrames={270}><Ending/></Sequence>
</AbsoluteFill>}

function Cover(){return <AbsoluteFill style={{background:INK,color:CREAM,fontFamily:sans}}>
  <Fonts/>
  <Img src={staticFile('cover-hero.jpg')} style={{position:'absolute',top:370,width:1080,height:1440,objectFit:'cover'}}/>
  <AbsoluteFill style={{background:'linear-gradient(#0b121c 1%,#0b121cbb 24%,transparent 39%,transparent 57%,#0b121ccb 74%,#0b121c 92%)'}}/>
  <div style={{position:'absolute',top:125,left:80,fontSize:31,color:GOLD,letterSpacing:5}}>HPM · 玩家纪念计划</div>
  <div style={{position:'absolute',top:215,left:74,fontFamily:serif,fontSize:128,lineHeight:1.14}}>回到<br/>霍格沃茨</div>
  <div style={{position:'absolute',top:1350,left:78,fontSize:43,fontFamily:serif}}>为那段魔法校园时光，留一扇门。</div>
  <div style={{position:'absolute',top:1435,left:72,fontSize:142,fontWeight:650,color:GOLD,letterSpacing:-3}}>hpm.pub</div>
  <div style={{position:'absolute',top:1625,left:80,fontSize:33}}>换装 · 动作 · 卡牌 · 舞会回忆</div>
  <div style={{position:'absolute',top:1704,left:80,fontSize:28,color:'#b8b7b2'}}>GitHub · auenger/hpm</div>
</AbsoluteFill>}

const Root=()=> <><Composition id="HPMMemorial" component={Film} durationInFrames={2040} fps={FPS} width={1080} height={1920}/><Composition id="HPMCover" component={Cover} durationInFrames={1} fps={FPS} width={1080} height={1920}/></>;
registerRoot(Root);
