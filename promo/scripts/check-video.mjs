import {spawnSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

const file=path.resolve(process.argv[2]||'out/HPM-霍格沃茨纪念册-抖音竖屏.mp4');
const probe=spawnSync('ffprobe',['-v','error','-count_frames','-show_format','-show_streams','-of','json',file],{encoding:'utf8'});
if(probe.status)throw Error(probe.stderr);
const metadata=JSON.parse(probe.stdout),video=metadata.streams.find(s=>s.codec_type==='video'),audio=metadata.streams.find(s=>s.codec_type==='audio');
const decode=spawnSync('ffmpeg',['-v','error','-i',file,'-f','null','-'],{encoding:'utf8'});
const luma=spawnSync('ffmpeg',['-v','error','-i',file,'-an','-vf','scale=108:192,format=gray','-f','rawvideo','pipe:1'],{maxBuffer:60*1024*1024});
const pixels=108*192,means=[];for(let i=0;i<luma.stdout.length;i+=pixels){let sum=0;for(let j=i;j<i+pixels;j++)sum+=luma.stdout[j];means.push(sum/pixels)}
const black=means.flatMap((mean,i)=>mean<3?[i]:[]),white=means.flatMap((mean,i)=>mean>250?[i]:[]);
const sound=spawnSync('ffmpeg',['-hide_banner','-nostats','-i',file,'-vn','-af','ebur128=peak=true','-f','null','-'],{encoding:'utf8'});
const summary=sound.stderr.slice(sound.stderr.lastIndexOf('Summary:'));
const result={file,width:video.width,height:video.height,fps:video.avg_frame_rate,frames:Number(video.nb_read_frames),duration:Number(metadata.format.duration),videoCodec:video.codec_name,pixelFormat:video.pix_fmt,audioCodec:audio?.codec_name,audioDuration:Number(audio?.duration),audioChannels:audio?.channels,decodeErrors:decode.stderr.trim(),blackFrames:black,whiteFrames:white,audioSummary:summary,bytes:Number(metadata.format.size)};
result.passed=video.width===1080&&video.height===1920&&video.avg_frame_rate==='30/1'&&result.frames===2040&&Math.abs(result.duration-68)<.1&&audio?.codec_name==='aac'&&!decode.status&&!decode.stderr.trim()&&!black.length&&!white.length;
await writeFile(file.replace(/\.mp4$/,'.quality.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;
