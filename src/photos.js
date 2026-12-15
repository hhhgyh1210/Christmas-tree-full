const noelPhotoFrames = (() => {
  const data = document.getElementById('tree-photos');
  const photos = data ? JSON.parse(data.textContent) : [];

  const frames = [];
  function photoFactory() {
    const loader = new THREE.TextureLoader();
    const face = new THREE.PlaneGeometry(1, 1);
    const edge = new THREE.MeshStandardMaterial({ color: 0xc39b63, metalness: 0.36, roughness: 0.48 });
    return photo => {
      const group = new THREE.Group();
      group.name = 'photo-frame';
      frames.push({group,photo});
      const width = 0.53 * Math.min(1, Math.max(0.70, photo.aspect));
      const height = 0.53 * Math.min(1, Math.max(0.70, 1 / photo.aspect));
      const centerY = -height / 2;
      const surround = new THREE.Mesh(new THREE.BoxGeometry(width + 0.042, height + 0.042, 0.035), edge);
      surround.position.y = centerY;
      group.add(surround);
      const mount = new THREE.Mesh(new THREE.BoxGeometry(width + 0.008, height + 0.008, 0.038),
        new THREE.MeshBasicMaterial({ color: 0xfff2dd }));
      mount.position.y = centerY;
      group.add(mount);
      const imageWidth = Math.min(width - 0.038, (height - 0.04) * photo.aspect);
      const imageHeight = imageWidth / photo.aspect;
      const texture = loader.load(photo.src);
      texture.colorSpace = THREE.SRGBColorSpace;
      const print = new THREE.MeshBasicMaterial({ map: texture });
      for (const side of [-1, 1]) {
        const image = new THREE.Mesh(face, print);
        image.name = 'photo-print';
        image.position.set(0, centerY + 0.003, side * 0.020);
        image.scale.set(imageWidth, imageHeight, 1);
        image.rotation.y = side === 1 ? 0 : Math.PI;
        group.add(image);
      }
      return group;
    };
  }

  const makeFrame = photos.length ? photoFactory() : null;
  const thread = photos.length ? new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.085, 0)
  ]) : null;
  const threadMaterial = photos.length ? new THREE.LineBasicMaterial({ color: 0xc6a46b }) : null;

  function hang(photo, scene) {
    const holder = new THREE.Group();
    holder.add(makeFrame(photo), new THREE.LineSegments(thread, threadMaterial));
    holder.visible = false;
    scene.add(holder);
    return holder;
  }

  // Use the hanging frames as the starting points for the full-resolution
  // prints. In the orbit they face the viewer and stay clear of particle bloom.
  let orbit;
  const projected = new THREE.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function setup(open) {
    if (!photos.length) return;
    orbit=document.createElement('div');
    orbit.className='memory-orbit';
    orbit.hidden=true;
    document.body.append(orbit);
    for (const frame of frames) {
      const {photo}=frame, index=photos.indexOf(photo);
      const print=frame.print=document.createElement('button');
      print.className='orbit-print';
      print.setAttribute('aria-label','放大照片 '+(index+1)+(photo.caption?'，'+photo.caption:''));
      const img=new Image();
      img.src=photo.src;
      img.alt='';
      img.draggable=false;
      const aspect=THREE.MathUtils.clamp(photo.aspect,.72,1.65);
      img.width=Math.round(184*Math.min(1,aspect));
      img.height=Math.round(184*Math.min(1,1/aspect));
      print.append(img);
      if(photo.date) {
        const date=document.createElement('time');
        date.textContent=photo.date.replaceAll('-',' . ');
        print.append(date);
      }
      let start;
      print.onpointerdown=e=>{
        start={x:e.clientX,y:e.clientY};
        print.setPointerCapture(e.pointerId);
      };
      print.onpointermove=e=>{
        if(start && Math.hypot(start.x-e.clientX,start.y-e.clientY)>7) start=null;
      };
      print.onclick=e=>{
        if(!e.detail || start) open(index,print);
        start=null;
      };
      orbit.append(print);
    }
  }

  function update(camera) {
    if(!orbit) return;
    const spread=noelInput.handSpread.value;
    const t=reduced.matches ? Number(noelInput.browsing) : THREE.MathUtils.smoothstep(spread,0,.98);
    if(orbit.hidden !== (t===0)) {
      orbit.hidden=!t;
      document.body.classList.toggle('show-memories',!!t);
    }
    if(!t) return;
    const w=innerWidth, h=innerHeight;
    const size=Math.min(230, w*(frames.length>4 ? .275 : .35), h*(frames.length>4 ? .219 : .25));
    const rx=Math.min(w*.5-size*.61,h*.61);
    const ry=Math.max(0,Math.min(h*.5-size*.62-59,w*.54,h*.30));
    const rect=t<1 ? document.getElementById('scene').getBoundingClientRect() : null;
    for(const [i,{group,print}] of frames.entries()) {
      // The three templates update their own holder pose before each render.
      group.parent.visible=false;
      const angle=i*Math.PI*2/frames.length+noelInput.memoryYaw.value;
      const depth=Math.cos(angle), side=Math.sin(angle);
      let x=w*.5+side*rx, y=h*.5+depth*ry;
      let scale=size/200*(.93+.13*depth);
      if(rect) {
        group.children[0].getWorldPosition(projected).project(camera);
        x=THREE.MathUtils.lerp(rect.left+rect.width*(1+projected.x)/2,x,t);
        y=THREE.MathUtils.lerp(rect.top+rect.height*(1-projected.y)/2,y,t);
        scale=THREE.MathUtils.lerp(Math.min(w,h)*.062/200,scale,t);
      }
      print.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) rotate('+(side*6*t)+'deg) scale('+scale+')';
      print.style.zIndex=String(Math.round((depth+1)*50));
    }
  }

  return { photos, frames, makeFrame, hang, setup, update };
})();
