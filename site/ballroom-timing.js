// Audio is the sole clock. Pausing, seeking and buffering cannot desynchronise the pair.
(function(scope){
 function motionTime(audioTime,offset,duration){return Math.max(0,Math.min(Math.max(0,duration-1e-4),audioTime+offset))}
 function applyPairTime(actors,audioTime,offset){for(const actor of actors)if(actor.clip)actor.mixer.setTime(motionTime(audioTime,offset,actor.clip.duration))}
 // Phrase markers follow the recording. Each spans sixteen beats of the
 // 120 BPM jazz choreography. Both roles use the same loop and blend.
 function arrangedTime(time,arrangement){
  const {phraseStarts,phraseSeconds,loopStart,loopEnd,blendSeconds}=arrangement;
  let i=0;while(i<phraseStarts.length-2&&time>=phraseStarts[i+1])i++;
  const phrase=i+(time-phraseStarts[i])/(phraseStarts[i+1]-phraseStarts[i]);
  const elapsed=Math.max(0,phrase*phraseSeconds);
  if(elapsed<loopEnd)return {time:elapsed,previous:elapsed,blend:0};
  const past=(elapsed-loopEnd)%(loopEnd-loopStart);
  const f=Math.min(1,past/blendSeconds);
  return {time:loopStart+past,previous:loopEnd+Math.min(past,blendSeconds),blend:1-f*f*(3-2*f)}
 }
 scope.BallroomTiming={motionTime,applyPairTime,arrangedTime}
})(globalThis);
