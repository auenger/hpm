const T = THREE;
export function nativeClip(name, [frames, fps, channels]) {
  const tracks = channels.map(([bone, property, raw, keys]) => {
    const Track = property === 'quaternion' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    return new Track(bone + '.' + property, keys ? decodeMotionValues('time', keys) : [0],
      decodeMotionValues(property, raw));
  });
  return new T.AnimationClip(name, (frames - 1) / fps, tracks);
}
