// Small overlays shared by standalone cards and the editor's scene frame.
const noelMoments = (() => {
  const options = document.documentElement.dataset;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = value => Math.max(0,Math.min(value,1));
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = t => t*t*(3-2*t);
  const random = Math.random;
  let projected, camera, closedGift, busy = false;
  function spark(size,color) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    const c = tile.getContext('2d');
    const r = size/2;
    const light = c.createRadialGradient(r,r,0,r,r,r);
    light.addColorStop(0,'white');
    light.addColorStop(.12,'#fffbe8');
    light.addColorStop(.24,color);
    light.addColorStop(.58,color+'33');
    light.addColorStop(1,color+'00');
    c.fillStyle=light;
    c.fillRect(0,0,size,size);
    return tile;
  }
  const gold = spark(32,'#ffc669'), pink = spark(32,'#ff8ac8');
  function animate(host,ms,draw,signal) {
    const layer = document.createElement('canvas');
    layer.className = 'star-effect';
    layer.setAttribute('aria-hidden','true');
    host.append(layer);
    const ratio = Math.min(1.6,devicePixelRatio);
    const ctx = layer.getContext('2d');
    const start = performance.now();
    return new Promise(resolve=>{
      function paint(now) {
        if(signal?.aborted) {layer.remove();resolve();return;}
        const t = clamp((now-start)/ms);
        if(layer.width!==Math.floor(innerWidth*ratio) || layer.height!==Math.floor(innerHeight*ratio)) {
          layer.width=innerWidth*ratio;
          layer.height=innerHeight*ratio;
          ctx.scale(ratio,ratio);
        }
        ctx.clearRect(0,0,layer.width,layer.height);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation='source-over';
        draw(ctx,t);
        if (t<1 && layer.isConnected) requestAnimationFrame(paint);
        else {layer.remove();resolve();}
      }
      requestAnimationFrame(paint);
    });
  }

  // Sample the visible faces of the very same box, ribbon and bow that Three.js
  // will open. Keep the samples in world space so the camera can resize mid-flight.
  function giftSurface(gift) {
    if(!gift) return null;
    const faces=[];
    let total=0;
    gift.updateMatrixWorld(true);
    gift.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const {index,attributes}=mesh.geometry;
      const vertex=i=>new THREE.Vector3().fromBufferAttribute(attributes.position,index.getX(i))
        .applyMatrix4(mesh.matrixWorld);
      for(let i=0;i<index.count;i+=3) {
        const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
        const ab=b.sub(a), ac=c.sub(a);
        const normal=new THREE.Vector3().crossVectors(ab,ac);
        const area=normal.dot(camera.position.clone().sub(a).normalize());
        if(area<=0) continue;
        total+=area;
        faces.push({a,ab,ac,ribbon:mesh.userData.ribbon,limit:total});
      }
    });
    if(!total) return null;
    let i=0;
    return fraction=>{
      while(faces[i].limit<fraction*total) i++;
      const {a,ab,ac,ribbon}=faces[i];
      const u=Math.sqrt(random()), v=random();
      const point=a.clone().addScaledVector(ab,u*(1-v)).addScaledVector(ac,u*v);
      return {point,ribbon};
    };
  }

  async function dissolve(dialog,book) {
    const sample=giftSurface(closedGift);
    const count=900;
    const dots=Array.from({length:count},(_,i)=>{
      const u=random(),v=random(), drift=random();
      const target=sample?.((i+random())/count);
      return {u,v,drift,target,angle:random()*Math.PI*2,size:2+random()*6,
        release:.03+.33*v, settle:.63+.12*v+.12*drift};
    });
    let rect, width, height;
    const point=new THREE.Vector3();
    const tint=options.treeTemplate==='silver' ? spark(32,'#abe0ff') : sample ? pink : gold;
    const night=getComputedStyle(dialog).backgroundColor;
    // The dark paper backdrop dissolves to reveal the prepared first frame.
    const fade=dialog.animate([{backgroundColor:night},{backgroundColor:'transparent'}],
      {duration:1200,delay:1090,easing:'ease-in-out',fill:'forwards'});
    try {
      await animate(dialog,2510,(c,t)=>{
        if(width!==innerWidth || height!==innerHeight) {
          width=innerWidth;
          height=innerHeight;
          rect=book.getBoundingClientRect();
          const screen=document.getElementById('scene').getBoundingClientRect();
          for(const d of dots) {
            if(d.target) {
              point.copy(d.target.point).project(camera);
              d.x=screen.left+(point.x+1)*screen.width/2;
              d.y=screen.top+(1-point.y)*screen.height/2;
            } else {
              // Templates without a box dissolve into their own night sky.
              d.x=width*(.5+Math.cos(d.angle)*d.drift*.5);
              d.y=height*(.52+Math.sin(d.angle)*d.drift*.48);
            }
          }
        }
        if(camera) noelInput.update(performance.now());
        c.globalCompositeOperation='lighter';
        for(const d of dots) {
          if(t<d.release) continue;
          const p=smooth(clamp((t-d.release)/(d.settle-d.release)));
          const wave=Math.sin(p*Math.PI);
          const x=mix(rect.left+d.u*rect.width,d.x,p)
            +wave*rect.width*((d.drift-.5)*1.18+.21*Math.sin(p*5+d.angle));
          const y=mix(rect.top+d.v*rect.height,d.y,p)
            -wave*rect.height*(.11+.26*d.u);
          const ribbon=d.target?.ribbon;
          const dim=smooth(clamp((t-.69-.07*d.drift-(ribbon ? .035:0))/.2));
          const size=d.size*(1+.21*Math.sin(t*21+d.angle))*(1-(ribbon ? .12:.3)*p);
          const alpha=clamp((t-d.release)*29)*(1-dim)*(.94-(ribbon ? .06:.32)*p);
          const color=smooth(clamp((p-.28)/.67))*(ribbon ? .48:1);
          c.globalAlpha=alpha*(1-color);
          c.drawImage(gold,x-size/2,y-size/2,size,size);
          c.globalAlpha=alpha*color;
          c.drawImage(tint,x-size/2,y-size/2,size,size);
        }
      });
    } finally {
      fade.finish();
    }
  }

  async function sendMeteor(caption) {
    // Sample the real line breaks so each character sheds light from its own
    // position, including multi-line wishes on a phone.
    const range=document.createRange(), dots=[];
    const text=caption.firstChild;
    let offset=0;
    for(const ch of text.data) {
      range.setStart(text,offset);
      offset+=ch.length;
      range.setEnd(text,offset);
      if(!ch.trim()) continue;
      const box=range.getBoundingClientRect();
      const count=Math.max(12,Math.min(55,580/text.length));
      for(let i=0;i<count;i++) dots.push({
        x:(box.x+box.width*random())/innerWidth, y:(box.y+box.height*(.23+.54*random()))/innerHeight,
        drift:random()-.5, delay:random()*.12, size:3+random()*6
      });
    }
    const dust=Array.from({length:190},()=>({age:random(),dy:random()-.5,size:2+random()*6}));
    const hold=1.65+Math.min(2.6,text.length*.05);
    const duration=hold+2.75;
    await animate(document.body,duration*1000,(c,t)=>{
      const w=innerWidth,h=innerHeight,s=Math.min(w,h);
      const time=t*duration, gather=time-hold;
      const fly=(gather-1.03)/1.45;
      const entrance=smooth(clamp(time*3.3));
      caption.style.opacity=entrance*(1-smooth(clamp(gather*2.3)));
      c.fillStyle='rgba(6,3,17,'+(.73*entrance*(1-smooth(clamp((gather-.75)/1.54))))+')';
      c.fillRect(0,0,w,h);
      if(gather<0) return;
      c.globalCompositeOperation='lighter';
      const x0=.5*w,y0=.49*h;
      if(fly<=0) for(const d of dots) {
        const k=smooth(clamp((gather-d.delay)/.91));
        const curl=Math.sin(Math.PI*k)*d.drift*s;
        const x=mix(d.x*w,x0,k)+curl*.065;
        const y=mix(d.y*h,y0,k)+curl*.22-.035*s*Math.sin(Math.PI*k);
        c.globalAlpha=clamp((gather-d.delay)*4)*(1-k)*.95;
        c.drawImage(d.drift<-.22?pink:gold,x-d.size/2,y-d.size/2,d.size,d.size);
      }
      // The head accelerates along a shallow arc. Draw the tail by sampling
      // earlier positions on that same path, even on a slow frame.
      const path=u=>{
        const q=Math.max(0,u)**1.56;
        return [x0+w*.61*q,y0-h*(.52*q-.13*q*q)];
      };
      const [x,y]=path(fly);
      const glow=smooth(clamp((gather-.56)/.45))*(1-smooth(clamp((fly-.89)/.29)));
      if(fly>0) {
        c.lineCap='round';
        for(const [width,color] of [[13,'#ff86ad'],[4,'#ffb876'],[1.5,'#fff9da']]) {
          c.strokeStyle=color;
          for(let i=0;i<52;i++) {
            const a=i/52;
            if(a*.36>fly) break;
            c.lineWidth=width*(1-a);
            c.globalAlpha=glow*(1-a)**2*(width>5?.17:.85);
            c.beginPath();
            c.moveTo(...path(fly-a*.36));
            c.lineTo(...path(fly-(i+1)*.36/52));
            c.stroke();
          }
        }
        for(const d of dust) {
          if(d.age*.47>fly) continue;
          const [px,py]=path(fly-d.age*.47);
          c.globalAlpha=glow*(1-d.age)*(.7+.3*Math.sin(d.age*80+time*13));
          c.drawImage(d.dy<0?gold:pink,px,py+d.dy*s*.09*d.age,d.size,d.size);
        }
      }
      const radius=Math.min(64,s*.088)*glow;
      c.globalAlpha=glow;
      c.drawImage(gold,x-radius,y-radius,2*radius,2*radius);
      c.fillStyle='#fffbe8';
      c.beginPath();
      for(let i=0;i<8;i++) {
        const r=radius*(i%2?.085:.71), a=i*Math.PI/4;
        c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
      }
      c.fill();
    });
  }

  async function celebrate(message,heart=true) {
    if (busy || !message || document.querySelector('dialog[open]')) return;
    busy = true;
    const caption = document.createElement('div');
    caption.className='star-caption';
    caption.setAttribute('role','status');
    caption.textContent=message;
    document.body.append(caption);
    if(!heart) {
      try {
        if(reduced.matches) {
          caption.style.boxShadow='0 0 0 100vmax #060311bb';
          caption.style.background='#060311bb';
          await new Promise(resolve=>setTimeout(resolve,4400));
        }
        else await sendMeteor(caption);
      } finally {caption.remove();busy=false;}
      return;
    }
    const effect=new AbortController();
    document.addEventListener('noel:ok',()=>effect.abort(),{signal:effect.signal});
    const w=innerWidth,h=innerHeight,r=Math.min(w,h)*.39;
    const points=Array.from({length:1100},()=>{
      const a=random()*Math.PI*2, s=1-(random()**3)*.21;
      return {x:Math.sin(a)**3*s,y:-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16*s,
        dx:random()*w,dy:random()*h,k:random(),size:4+random()*9};
    });
    try {
      await animate(document.body,4800,(c,t)=>{
        const fade=reduced.matches?1:clamp(Math.min(t*6,(1-t)*6));
        caption.style.opacity=String(reduced.matches?1:clamp(Math.min((t-.18)*8,(.85-t)*7)));
        c.fillStyle='rgba(6,3,17,'+(.76*fade)+')';
        c.fillRect(0,0,w,h);
        c.globalCompositeOperation='lighter';
        for(const d of points){
          const f=reduced.matches?1:smooth(clamp(Math.min(t*4-d.k*.35,(1-t)*5-d.k*.35)));
          const pulse=reduced.matches?1:1+.025*Math.sin(39*t);
          const x=mix(d.dx,w/2+r*d.x*pulse,f);
          const y=mix(d.dy,h*.45+r*d.y*pulse,f);
          c.globalAlpha=fade*(.35+.62*d.k);
          c.drawImage(d.k<.88?pink:gold,x,y,d.size,d.size);
        }
      },effect.signal);
    } finally {effect.abort();caption.remove();busy=false;}
  }

  function modal(label) {
    const pane=document.createElement('dialog');
    pane.className='memory';
    pane.setAttribute('aria-label',label);
    const close=document.createElement('button');
    close.className='close';
    close.textContent='×';
    close.setAttribute('aria-label','关闭');
    close.onclick=()=>pane.close();
    pane.append(close);
    for (const event of ['pointerdown','pointermove','wheel']) pane.addEventListener(event,e=>e.stopPropagation());
    pane.addEventListener('close',()=>pane.remove(),{once:true});
    document.body.append(pane);
    return pane;
  }

  function openPhoto(index,source) {
    const {photos}=noelPhotoFrames;
    if (!photos.length || document.querySelector('dialog[open]')) return;
    const pane=modal('照片回忆');
    pane.classList.add('photo-view');
    const img=new Image(), date=document.createElement('time'), caption=document.createElement('p');
    const footer=document.createElement('footer');
    footer.innerHTML='<button aria-label="上一张">‹</button><span></span><button aria-label="下一张">›</button>';
    pane.append(img,date,caption,footer);
    let closing=false, change;
    const show=async step=>{
      if(closing || (step && photos.length===1)) return;
      index=(index+step+photos.length)%photos.length;
      const item=photos[index];
      const token=change=Symbol();
      if(step && !reduced.matches) {
        const leave=img.animate([{opacity:1},{opacity:0,transform:'translateX('+(-step*24)+'px)'}],
          {duration:130,easing:'ease-in',fill:'forwards'});
        await leave.finished.catch(()=>{});
        leave.cancel();
        if(closing || token!==change) return;
      }
      img.src=item.src;
      img.alt=item.caption||'回忆 '+(index+1);
      img.style.aspectRatio=String(item.aspect);
      pane.style.setProperty('--print-width',(56*item.aspect)+'dvh');
      date.textContent=item.date?.replaceAll('-',' · ')||'';
      date.hidden=!item.date;
      caption.textContent=item.caption||'';
      caption.hidden=!item.caption;
      footer.querySelector('span').textContent=(index+1)+' / '+photos.length;
      pane.scrollTop=0;
      if(step && !reduced.matches) {
        img.animate([{opacity:0,transform:'translateX('+(step*30)+'px)'},{opacity:1,transform:'none'}],
          {duration:270,easing:'cubic-bezier(.2,.7,.2,1)'});
        for(const node of [date,caption]) node.animate([{opacity:0},{opacity:1}],{duration:290});
      }
    };
    footer.firstChild.onclick=()=>show(-1);
    footer.lastChild.onclick=()=>show(1);
    if (photos.length===1) footer.remove();
    pane.onkeydown=e=>{
      if (e.key==='ArrowLeft') show(-1);
      if (e.key==='ArrowRight') show(1);
    };
    show(0);
    pane.showModal();
    // Fly from a clicked print, its projected 3D position, or the toolbar.
    const origin=()=>{
      const print=noelPhotoFrames.frames.find(f=>f.photo===photos[index])?.print;
      const box=print?.getClientRects().length ? print.getBoundingClientRect() :
        source?.getBoundingClientRect?.() || source;
      const target=pane.getBoundingClientRect();
      if(!box) return 'translateY(24px) scale(.82)';
      const x=box.left+box.width/2-target.left-target.width/2;
      const y=box.top+box.height/2-target.top-target.height/2;
      return 'translate('+x+'px,'+y+'px) scale('+clamp(box.width/target.width,.07,.95)+')';
    };
    const enter=!reduced.matches && pane.animate([
      {transform:origin(),opacity:.4},{opacity:1,offset:.35},{transform:'none',opacity:1}
    ],{duration:460,easing:'cubic-bezier(.19,.8,.25,1)'});
    const dismiss=async()=>{
      if(closing) return;
      closing=true;
      pane.classList.add('leaving');
      if(!reduced.matches) {
        const current=getComputedStyle(pane).transform;
        if(enter) enter.cancel();
        await pane.animate([{transform:current,opacity:1},{transform:origin(),opacity:0}],
          {duration:300,easing:'cubic-bezier(.45,0,.65,1)',fill:'forwards'}).finished.catch(()=>{});
      }
      pane.close();
    };
    pane.querySelector('.close').onclick=dismiss;
    pane.oncancel=e=>{e.preventDefault();dismiss();};
    pane.onclick=e=>{
      const r=pane.getBoundingClientRect();
      if(e.target===pane && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dismiss();
    };
  }

  function wish() {
    if(busy) return;
    const pane=modal('流星许愿');
    const form=document.createElement('form');
    form.innerHTML='<h2>向流星许个愿</h2><input aria-label="心愿" maxlength="64" placeholder="愿……" required><footer><small>只在这片星空中短暂显示</small><button class="send">送往星空</button></footer>';
    pane.append(form);
    form.onsubmit=e=>{
      e.preventDefault();
      const words=form.querySelector('input').value.trim();
      if(!words)return;
      pane.close();
      celebrate(words,false);
    };
    pane.showModal();
    form.querySelector('input').focus();
  }

  function bind(canvas,sceneCamera,top,gift) {
    camera=sceneCamera;
    closedGift=gift;
    const point=new THREE.Vector3();
    function screen(v) {
      const rect=canvas.getBoundingClientRect();
      v.project(camera);
      return {x:rect.left+rect.width*(v.x+1)/2,y:rect.top+rect.height*(1-v.y)/2};
    }
    projected=(x,y,z)=>screen(point.set(x,y,z));
    document.addEventListener('noel:tree-ready',()=>{
      noelPhotoFrames.setup(openPhoto);
      let down, lastTap=-Infinity;
      canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};});
      canvas.addEventListener('click',e=>{
        const distance=p=>Math.hypot(e.clientX-p.x,e.clientY-p.y);
        if (!down || distance(down)>8) return;
        down=null;
        const hit=noelPhotoFrames.frames.map(({group,photo})=>{
          let node=group;
          while(node){
            if (!node.visible || node.scale.x<.05) return null;
            node=node.parent;
          }
          const mesh=group.children[0];
          const center=screen(mesh.getWorldPosition(point));
          const edge=screen(mesh.localToWorld(point.set(.29,.29,0)));
          const reach=Math.hypot(center.x-edge.x,center.y-edge.y);
          return {distance:distance(center),reach:Math.max(19,reach),center,photo};
        }).filter(item=>item && item.distance<item.reach).sort((a,b)=>a.distance-b.distance)[0];
        if(hit) return openPhoto(noelPhotoFrames.photos.indexOf(hit.photo),{
          left:hit.center.x-hit.reach/2,top:hit.center.y-hit.reach/2,width:hit.reach,height:hit.reach
        });
        if (distance(projected(0,top,0))<Math.max(37,innerHeight*.072)) {
          const now=performance.now();
          if(now-lastTap<650) celebrate(options.secret);
          lastTap=now;
        }
      });
      document.addEventListener('noel:heart',()=>celebrate(options.secret));
      const actions=document.createElement('nav');
      actions.className='moment-tools';
      actions.setAttribute('aria-label','圣诞回忆');
      function action(name,path,fn) {
        const button=document.createElement('button');
        button.title=name;
        button.setAttribute('aria-label',name);
        button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
        button.onclick=fn;
        actions.append(button);
        return button;
      }
      action('重新读信','M3 5h18v14H3z M3 6l9 7 9-7',()=>document.dispatchEvent(new Event('noel:reread')));
      if(noelPhotoFrames.photos.length) {
        action('照片回忆','M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8a1 1 0 1 0 2 0a1 1 0 1 0-2 0',e=>openPhoto(0,e.currentTarget));
        const toggle=action('展开回忆','M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',()=>noelInput.browse(!noelInput.browsing));
        const label=document.createElement('span');
        label.textContent=toggle.title;
        toggle.append(label);
        toggle.className='browse-toggle';
        document.addEventListener('noel:browse',e=>{
          label.textContent=toggle.title=e.detail?'收起回忆':'展开回忆';
          toggle.setAttribute('aria-label',toggle.title);
          toggle.querySelector('path').setAttribute('d',e.detail?'M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5':'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5');
        });
      }
      if(options.wishStar==='true') action('流星许愿','M16 2l1.6 4.5L22 8l-4.4 1.5L16 14l-1.6-4.5L10 8l4.4-1.5z M10 12l-7 7 M12 15l-6 6 M8 10l-5 5',wish);
      if(options.eventDate) {
        const date=document.createElement('time');
        date.dateTime=options.eventDate;
        const update=()=>{
          const now=new Date();
          const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
          const days=Math.round((Date.parse(options.eventDate)-today)/86400000);
          const name=options.eventName||'纪念日';
          date.textContent=days===0?'今天是'+name:days>0?'距'+name+'还有 '+days+' 天':name+'已过 '+(-days)+' 天';
        };
        update();
        setInterval(update,60000);
        actions.append(date);
      }
      document.body.append(actions);
    },{once:true});
  }
  return {bind,dissolve};
})();

