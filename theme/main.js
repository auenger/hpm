// Start after the scene, input and wardrobe controllers have registered their hooks.
starter(store.get('playerSex','male')==='female'?'female':'male');
id('unequip').onclick=async()=>{
 if(!chosen)return;
 const slot=chosen.s,saved=outfit();delete saved[slot];store.set('outfit.'+avatarSex,saved);
 ++previewVersion;selectionReady=false;await setSlot(slot,null);chosen=null;
 id('equip').disabled=true;id('unequip').hidden=true;id('wearState').textContent='已恢复该部位的默认装扮';markCards()
};
