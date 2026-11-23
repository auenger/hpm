(() => {
  const book = id('studentBook');
  const portrait = id('studentPortrait');
  const fields = [
    ['number','编号','text'],['name','姓名','text'],['server','服务器','text'],
    ['admission','入学日','date'],['club','社团','text'],['rank','最强巫师','text'],
    ['partner','最佳拍档','text']
  ];
  let saved, portraitRenderer;
  const lens = new THREE.PerspectiveCamera(37,1,.1,160);
  const target = new THREE.Vector3();
  function show(editing) {
    const list = id('studentFields');
    list.replaceChildren();
    for (const [key,label,type] of fields) {
      const row = document.createElement('label');
      const caption = document.createElement('span');
      caption.textContent = label;
      row.append(caption);
      const value = typeof saved?.[key] === 'string' ? saved[key] : '';
      if (editing) {
        const input = document.createElement('input');
        Object.assign(input,{type,name:key,value,maxLength:key === 'number' ? 18 : 48});
        if (key === 'number') { input.inputMode='numeric'; input.pattern='[0-9]*'; }
        row.append(input);
      } else {
        const text = document.createElement('strong');
        text.textContent = (key === 'admission' ? value.replaceAll('-','/') : value) || '未填写';
        if (key === 'number' && value) text.className='studentNumber';
        row.append(text);
      }
      list.append(row);
    }
    id('editStudent').hidden = editing;
    id('saveStudent').hidden = id('cancelStudent').hidden = !editing;
    id('studentHouse').textContent='学院　'+houses[id('house').value];
  }
  id('openStudent').onclick = () => {
    saved = store.get('studentProfile',{});
    show(false);
    id('studentNotice').textContent='';
    pressed.clear(); walkingGoal=null; route=[];
    if (avatarSex) playMovement('idle');
    book.showModal();
    if (!portraitRenderer && renderer) {
      try {
        portraitRenderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
        portraitRenderer.outputEncoding=renderer.outputEncoding;
        portraitRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
        portrait.append(portraitRenderer.domElement);
      } catch { portrait.textContent='当前设备无法显示角色肖像'; }
    }
  };
  id('closeStudent').onclick=()=>book.close();
  id('editStudent').onclick=()=>{show(true);id('studentFields').querySelector('input').focus();};
  id('cancelStudent').onclick=()=>show(false);
  id('studentForm').onsubmit=e=>{
    e.preventDefault();
    saved=Object.fromEntries(new FormData(e.target));
    try {
      localStorage.setItem('hpm.studentProfile',JSON.stringify(saved));
      id('studentNotice').textContent='已保存到此浏览器';
    } catch { id('studentNotice').textContent='浏览器未允许保存，资料仅在本次打开时可见'; }
    show(false);
  };
  window.renderStudentPortrait=()=>{
    if (!book.open || !model || !portraitRenderer) return;
    const width=portrait.clientWidth, height=portrait.clientHeight;
    if (!width || !height) return;
    if (lens.aspect !== width/height || portraitRenderer.domElement.clientWidth !== width || portraitRenderer.domElement.clientHeight !== height) {
      portraitRenderer.setSize(width,height); lens.aspect=width/height; lens.updateProjectionMatrix();
    }
    target.copy(model.position); target.y+=9;
    const distance=Math.max(33,16/lens.aspect);
    lens.position.set(target.x+Math.sin(model.rotation.y)*distance,target.y+1,target.z+Math.cos(model.rotation.y)*distance);
    lens.lookAt(target);
    const background=scene.background, roomVisible=activeRoom?.visible, bonesVisible=helper?.visible;
    try {
      scene.background=null;
      if (activeRoom) activeRoom.visible=false;
      if (helper) helper.visible=false;
      portraitRenderer.render(scene,lens);
    } finally {
      scene.background=background;
      if (activeRoom) activeRoom.visible=roomVisible;
      if (helper) helper.visible=bonesVisible;
    }
  };
})();
