// The SCN stores a narrow-FOV perspective camera looking along +Z, with combat on X.
(function(scope){
 'use strict';
 const T=scope.THREE;
 scope.DuelCamera={frame(camera,controls,source,width,height,insets={}){
  const top=insets.top||0,bottom=insets.bottom||0,usable=Math.max(110,height-top-bottom),aspect=width/height;
  const forward=new T.Vector3(...source.forward).normalize();
  const target=new T.Vector3(...source.position).addScaledVector(forward,-source.position[1]/forward.y);
  const span=Math.max(238/aspect,108*height/usable),distance=span/(2*Math.tan(T.MathUtils.degToRad(source.fov/2)));
  camera.fov=source.fov;camera.near=source.near;camera.far=source.far;camera.aspect=aspect;camera.zoom=1;
  camera.position.copy(target).addScaledVector(forward,-distance);camera.lookAt(target);
  // Shift the optical center into the space between the header and the card hand.
  camera.setViewOffset(width,height,0,(bottom-top)/2,width,height);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  controls?.target.copy(target);controls?.update();return {target,span,distance}
 }};
})(window);
