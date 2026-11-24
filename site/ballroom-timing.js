// Audio is the sole clock. Pausing, seeking and buffering cannot desynchronise the pair.
(function(scope){
 function motionTime(audioTime,offset,duration){return Math.max(0,Math.min(Math.max(0,duration-1e-4),audioTime+offset))}
 function applyPairTime(actors,audioTime,offset){for(const actor of actors)if(actor.clip)actor.mixer.setTime(motionTime(audioTime,offset,actor.clip.duration))}
 scope.BallroomTiming={motionTime,applyPairTime}
})(globalThis);
