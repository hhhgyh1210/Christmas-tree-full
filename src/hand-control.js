// Gesture bridge for the editor, its scene frame and exported standalone cards.
// Classification adapted from christmas-tree-main/app.js (see LICENSE-gestures.txt).
const noelHands = (() => {
  const frame = () => document.getElementById('preview');
  const embedded = window.parent !== window;
  let ready = false, sample = null, sampleTime = 0, cameraActive = false;
  // Translation/rotation is an increment, unlike a held pose. A later camera
  // sample must not erase motion that hasn't reached the next render yet.
  const trackingGap = 650;
  let pendingTurn = 0, turnTime = -Infinity;
  function receive(value, active) {
    cameraActive = active === true;
    const now = performance.now();
    if (ready && value?.wish === true) document.dispatchEvent(new Event('noel:ok'));
    if (ready && value?.heart === true) document.dispatchEvent(new Event('noel:heart'));
    if (ready && value?.turn) {
      if (now - turnTime > trackingGap) pendingTurn = 0;
      pendingTurn += value.turn;
      turnTime = now;
    }
    sample = value;
    sampleTime = now;
  }
  const api = {
    get cameraActive() { return cameraActive; },
    get sample() { return ready && performance.now() - sampleTime < trackingGap ? sample : null; },
    takeTurn() {
      const turn = pendingTurn;
      pendingTurn = 0;
      return ready && performance.now() - turnTime <= trackingGap ? turn : 0;
    }
  };
  if (embedded) {
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'noel:hand') return;
      if (/^https?:$/.test(location.protocol) && event.origin !== location.origin) return;
      const v=event.data.value;
      if (v && (![v.turn,v.spread,v.zoom].every(Number.isFinite) ||
          (v.point && (!Array.isArray(v.point) || v.point.length!==2 || !v.point.every(Number.isFinite))))) return;
      receive(v,event.data.active);
    });
    document.addEventListener('noel:tree-ready', () => {
      ready = true;
      parent.postMessage({type:'noel:ready'}, '*');
    }, {once:true});
    return api;
  }
  function deliver(value) {
    const preview = frame();
    const active=!!session?.stream?.active;
    if (!preview) return receive(value,active);
    // Only send motion controls to our own scene. No images or landmarks.
    if (!preview.hasAttribute('srcdoc') && !/^scene\.html(?:\?v=[\w-]+)?(?:#letter)?$/.test(preview.getAttribute('src'))) return;
    preview.contentWindow.postMessage({type:'noel:hand',value,active}, location.protocol === 'file:' ? '*' : location.origin);
  }
  window.addEventListener('message', event => {
    if (frame() && event.source === frame().contentWindow && event.data?.type === 'noel:ready') ready = true;
  });
  document.addEventListener('noel:tree-ready', () => {ready = true;});
  document.addEventListener('noel:preview-start', () => {ready = false; clearWish();});

  let loading;
  api.loadFiles = () => {
    const inline = document.getElementById('hand-files');
    if (inline) return Promise.resolve(window.noelHandFiles ??= JSON.parse(inline.textContent));
    if (!loading) loading = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'generated/gesture-assets.js';
      script.onload = () => window.noelHandFiles ? resolve(window.noelHandFiles) : reject(new Error('资源包格式错误'));
      script.onerror = () => reject(new Error('缺少 gesture-assets.js'));
      document.head.append(script);
    }).catch(error => {loading = undefined; throw error;});
    return loading;
  };

  const host = document.createElement('div');
  host.id = 'noel-hand';
  document.body.append(host);
  const ui = host.attachShadow({mode:'open'});
  ui.innerHTML = `
    <style>
      :host {font:14px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#fff1f9}
      * {box-sizing:border-box} [hidden]{display:none!important}
      .dock {position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));z-index:3;display:flex;align-items:center;gap:7px}
      button {display:flex;align-items:center;justify-content:center;gap:8px;min-height:42px;background:#17131ee8;color:#ffdeed;border:1px solid #c68da77d;border-radius:10px;font:inherit;padding:0 13px;cursor:pointer}
      button:hover,button:focus-visible {border-color:#ffd2e8;color:white}
      svg {width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
      #panel {position:fixed;z-index:3;left:max(14px,env(safe-area-inset-left));bottom:calc(67px + env(safe-area-inset-bottom));width:min(302px,calc(100vw - 28px));max-height:calc(100dvh - 88px);overflow:auto;padding:17px 18px;background:linear-gradient(145deg,#261c2afa,#12111bfa);border:1px solid #74586e;border-radius:17px;box-shadow:0 10px 36px #0006}
      header {display:flex;align-items:center;justify-content:space-between;font-size:17px}
      #collapse {border:0;padding:0 5px;background:none;min-height:30px;font-size:22px}
      dl {display:grid;grid-template-columns:auto 1fr;gap:7px 22px;margin:13px 0}
      dd {margin:0;color:#d6c3d1} dt {color:#ffd6ea}
      p {font-size:12px;color:#d8c7d5;margin:12px 0}
      #enable {width:100%;background:#f4bad8;color:#2e1426;font-weight:600}
      #status {color:#ffdbb2;margin:10px 0 0}
      #stop {color:#ffc9cd}
      #wish {position:fixed;inset:0;pointer-events:none;z-index:2;display:grid;place-content:center;text-align:center;background:radial-gradient(ellipse 40% 18%,#0a0614e8,transparent);text-shadow:0 1px 10px #000;font:clamp(20px,2.3vw,38px)/1.8 "Songti SC",SimSun,serif;letter-spacing:.1em}
      #wish small {font:italic 17px Georgia,serif;color:#ffc5df;letter-spacing:.03em}
      @media(max-width:560px){.dock{gap:4px}button{font-size:13px;padding:0 9px}#wish{background:radial-gradient(ellipse 65% 15%,#0a0614e8,transparent)}}
    </style>
    <div id="wish" hidden role="status"><span></span><small></small></div>
    <section id="panel" hidden aria-label="手势控制">
      <header>手势控制<button id="collapse" aria-label="收起手势说明">×</button></header>
      <dl>
        <dt>单手左右移或转腕</dt><dd>展开回忆，随手旋转</dd>
        <dt>摊掌 / 握拳</dt><dd>散开星光 / 聚拢成树</dd>
        <dt>双手靠近 / 拉开</dt><dd>缩小 / 放大</dd>
        <dt>伸出食指</dt><dd>拨动星光</dd>
        <dt>捏合指尖</dt><dd>保持散开</dd>
        <dt>单手比心</dt><dd>拇指和食指交叉<br>其余三指收拢</dd>
        <dt>OK 手势</dt><dd>烟花与祝福</dd>
      </dl>
      <p>开场后即可互动，尽量让手腕和指尖都入镜。摄像头画面只在本机识别，不保存、不上传。</p>
      <button id="enable">开启摄像头</button>
      <p id="status" role="status" hidden></p>
    </section>
    <div class="dock">
      <button id="toggle" aria-expanded="false" aria-controls="panel">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V4a1.6 1.6 0 0 1 3.2 0v6-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v8a7.7 7.7 0 0 1-8 7q-4 0-6.5-4L2 11c-1-2 1.4-3.5 3-2l3 4z"/></svg>
        <span id="mode">手势控制</span>
      </button>
      <button id="stop" hidden>关闭手势</button>
    </div>`;
  const $ = id => ui.getElementById(id);
  function panel(open) {
    $('panel').hidden = !open;
    $('toggle').setAttribute('aria-expanded',String(open));
  }
  $('toggle').onclick = () => panel($('panel').hidden);
  $('collapse').onclick = () => {panel(false);$('toggle').focus();};
  window.addEventListener('keydown', event => {if(event.key==='Escape') panel(false);});
  document.getElementById('show-panel')?.addEventListener('click',()=>panel(false));
  // Keep pointer clicks on the control panel out of the scene's drag handler.
  host.addEventListener('pointerdown', event => event.stopPropagation());

  let lastWish=-1, wishTimer, burstFrame;
  function clearWish() {
    clearTimeout(wishTimer);
    cancelAnimationFrame(burstFrame);
    $('wish').hidden=true;
    $('wish').getAnimations().forEach(effect=>effect.cancel());
    $('wish').querySelector('canvas')?.remove();
  }
  function fireworks(box) {
    // One short-lived canvas for both shells, with a bright core and falling trails.
    const canvas=document.createElement('canvas');
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:-1';
    canvas.setAttribute('aria-hidden','true');
    box.append(canvas);
    const c=canvas.getContext('2d');
    const light=document.createElement('canvas');
    light.width=light.height=32;
    const glow=light.getContext('2d'),gradient=glow.createRadialGradient(16,16,0,16,16,16);
    gradient.addColorStop(0,'#fffcec');
    gradient.addColorStop(.22,'#ffdf9fab');
    gradient.addColorStop(1,'#ff84b700');
    glow.fillStyle=gradient;
    glow.fillRect(0,0,32,32);
    const sparks=Array.from({length:192},(_,i)=>{
      const a=i*2.4, reach=i%4===0?.35+Math.random()*.28:.72+Math.random()*.28;
      return {side:i%2,x:Math.cos(a)*reach,y:Math.sin(a)*reach,
        color:['#ffd5a3','#ff9dcb','#ffeed9','#ffe1b1','#ffa6bd'][i%5],
        life:1.45+Math.random()*.62, size:1+Math.random()*1.55};
    });
    const start=performance.now();
    function paint(now) {
      const time=(now-start)/1000;
      const w=innerWidth,h=innerHeight,r=Math.min(w*.29,h*.315),dpr=Math.min(devicePixelRatio,1.5);
      if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)) {
        canvas.width=w*dpr;canvas.height=h*dpr;c.scale(dpr,dpr);
      }
      c.clearRect(0,0,w,h);
      c.lineCap='round';
      c.globalCompositeOperation='lighter';
      for(const s of sparks) {
        const age=time-s.side*.44, u=age/s.life;
        if(u<0||u>=1) continue;
        const x=w*(s.side?.71:.29), y=h*(s.side?.335:.285);
        const t=Math.max(0,u-.17);
        const reach=v=>r*(1-Math.exp(-4.2*v));
        const px=x+reach(u)*s.x, py=y+reach(u)*s.y+r*.43*u*u;
        c.globalAlpha=(1-u*u)*.8;
        c.lineWidth=s.size*.83;
        c.strokeStyle=s.color;
        c.beginPath();
        c.moveTo(x+reach(t)*s.x,y+reach(t)*s.y+r*.43*t*t);
        c.lineTo(px,py);
        c.stroke();
        c.globalAlpha=(1-u*u)*(.72+.28*Math.sin(41*u+s.x*9));
        c.fillStyle=s.color;
        const size=s.size*7;
        c.drawImage(light,px-size/2,py-size/2,size,size);
        c.beginPath();
        c.arc(px,py,s.size*(1-.6*u),0,Math.PI*2);
        c.fill();
      }
      if(time<2.55) burstFrame=requestAnimationFrame(paint);
    }
    burstFrame=requestAnimationFrame(paint);
  }
  function showWish() {
    clearWish();
    lastWish=(lastWish+1+Math.floor(Math.random()*(WISHES.length-1)))%WISHES.length;
    const [zh,en]=WISHES[lastWish];
    const box=$('wish');
    box.querySelector('span').textContent=zh;
    box.querySelector('small').textContent=en;
    box.hidden=false;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fireworks(box);
      box.animate([{opacity:0},{opacity:1,offset:.14},{opacity:1,offset:.8},{opacity:0}],{duration:3000});
    }
    wishTimer=setTimeout(clearWish,3000);
  }
const WISHES = [
  ["愿你所念，皆有回响", "may it echo back"],
  ["山高水长，后会有期", "until we meet again"],
  ["愿你被这世界温柔以待", "be gentle with you"],
  ["所爱隔山海，山海皆可平", "love can move mountains"],
  ["万物皆有裂痕，那是光照进来的地方", "the light gets in"],
  ["且将新火试新茶，诗酒趁年华", "while we still can"],
  ["愿你的孤独，都有星光作伴", "stars keep you company"],
  ["慢慢来，好戏都在烟火里", "good things take time"],
  ["你奔赴山海，我守着星光", "i keep the lights"],
  ["人间值得，你也值得", "you are worth it too"],
  ["愿风雪之后，皆是坦途", "smooth roads ahead"],
  ["把日子过成诗，把心事酿成酒", "live it like a poem"],
  ["星河滚烫，你是人间理想", "you are the ideal"],
  ["愿你历尽千帆，归来仍是少年", "stay young at heart"],
  ["所有相遇，都是久别重逢", "a long awaited reunion"],
  ["心有猛虎，细嗅蔷薇", "in the quiet, strength"],
  ["愿你手中有光，眼里有海", "light in hand, sea in eyes"],
  ["岁月悠长，星光为伴", "spanned by starlight"],
  ["若你决定灿烂，山无遮海无拦", "go, and be brilliant"],
  ["此去经年，愿你平安喜乐", "peace be with you"],
];
  function tracker(aspect = 1) {
    const dist2=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
    const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
    let previous, rotationUntil=0, openSince=null;
    let travel=0, twist=0, lastTime=-Infinity, lastControl=null;
    function resetTurn() {
      previous=null;
      travel=twist=rotationUntil=0;
    }

    const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
    function rotatePalm(hand,now) {
      let turn=0;
      if (previous) {
        const dx=previous.palm.x-hand.palm.x;
        const da=angleDelta(previous.palmAngle,hand.palmAngle);
        if (Math.abs(dx)>.34 || Math.abs(da)>1.4) resetTurn();
        else {
          travel+=dx;
          twist+=da;
          // A wrist arc also moves the palm sideways. Use the dominant signal
          // instead of subtracting one from the other or doubling the motion.
          const shift=travel*8, roll=twist*2.65;
          // Keep the whole first movement until it exceeds camera jitter.
          // Once moving, follow smaller changes without another start delay.
          const active=now<rotationUntil;
          if (Math.abs(travel)>(active ? .006 : .019) ||
              Math.abs(twist)>(active ? .025 : .07)) {
            turn=Math.abs(roll)>=Math.abs(shift) ? roll : shift;
            travel=twist=0;
            rotationUntil=now+215;
          }
        }
      }
      previous=hand;
      return clamp(turn,-2,2);
    }
    function angleAt(a, b, c) {
      const v1x = (a.x - b.x)*aspect, v1y = a.y - b.y;
      const v2x = (c.x - b.x)*aspect, v2y = c.y - b.y;
      const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1e-6;
      return Math.acos(clamp((v1x * v2x + v1y * v2y) / m, -1, 1)) * 180 / Math.PI;
    }

    const lastCircle=[-Infinity,-Infinity];
    function pointSegmentDistance(p,a,b) {
      const dx=(b.x-a.x)*aspect, dy=b.y-a.y;
      const t=clamp(((p.x-a.x)*aspect*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1e-6));
      return Math.hypot((p.x-a.x)*aspect-t*dx,p.y-a.y-t*dy);
    }

    function classifyHand(lm, handIdx, now) {
      const wrist = lm[0];
      const scale = Math.max(dist2(wrist, lm[9]), 0.02);
      const fingers = [[5,6,8], [9,10,12], [13,14,16], [17,18,20]];
      let total = 0;
      const exts = [];
      for (const [mcp, pip, tip] of fingers) {
        // ① 角度法：mcp-pip-tip 夹角，越接近 180° 越直
        const deg = angleAt(lm[mcp], lm[pip], lm[tip]);
        const angleExt = clamp((deg - 60) / 82);            // 60°→0, 142°→1
        // ② 距离法：指尖到手腕 / 指根到手腕。伸直时比值明显 >1，弯曲时接近 1
        const mcpD = dist2(lm[mcp], wrist);
        const tipD = dist2(lm[tip], wrist);
        const distExt = clamp((tipD / (mcpD + 1e-6) - 1.08) / 0.55); // 1.08→0, 1.63→1
        // 融合：角度为主、距离为辅，互补两种失效姿态（侧对镜头 / 指向镜头）
        const e = clamp(angleExt * 0.7 + distExt * 0.3);
        exts.push(e);
        total += e;
      }
      const openness = total / 4;

      const idx = exts[0];
      const othersMax = Math.max(exts[1], exts[2], exts[3]);
      const othersAvg = (exts[1] + exts[2] + exts[3]) / 3;

      // 食指在 PIP 关节处的弯曲角：伸直约 165°
      const indexBend = angleAt(lm[5], lm[6], lm[8]);
      // 食指指尖相对其余三指尖的「伸出距离」——比 2D 角度更抗手掌侧转
      const tipD = [8, 12, 16, 20].map((i) => dist2(lm[i], wrist));
      const indexReach = tipD[0] / ((tipD[1] + tipD[2] + tipD[3]) / 3 + 1e-6);

      const pinchRatio = dist2(lm[4],lm[8])/scale;
      const thumbReach = dist2(lm[4],wrist)/scale;
      const curled = othersAvg<.43 || Math.max(...tipD.slice(1))<scale*1.16;
      // In a tight fist the other fingertips can be almost at the wrist.
      // Their short reach makes even a curled index look relatively long.
      const fist = curled && tipD[0]<scale*1.19 &&
        (tipD[0]<scale*1.05 || indexBend<130 || indexReach<1.85);
      // Single-hand finger heart: thumb crosses the distal index segment,
      // two raised tips above the other three folded fingers. A pointing
      // finger has no crossing, and a fist has no raised index fingertip.
      const crossing=pointSegmentDistance(lm[4],lm[6],lm[8])<scale*.40 ||
        pointSegmentDistance(lm[8],lm[3],lm[4])<scale*.37;
      const fingerHeart=curled && !fist && crossing && pinchRatio<.76 &&
        thumbReach>.96 && tipD[0]>scale*1.16 && indexReach>1.18 &&
        dist2(lm[8],lm[5])>scale*.32;

      // Allow one slightly bent finger in an OK sign. Check reach as well
      // as joint angles so a fist cannot count as a ring.
      const raised=exts.slice(1).filter(e=>e>.54).length;
      const circle=pinchRatio<.52 && raised>=2 && othersAvg>.61 &&
        Math.min(...exts.slice(1))>.27 && (tipD[1]+tipD[2]+tipD[3])>scale*3.8;
      const ok=!curled && (circle ||
        (now-lastCircle[handIdx]<125 && pinchRatio<.63 && othersAvg>.5));
      if(circle) lastCircle[handIdx]=now;
      const pinch=!ok && !curled && pinchRatio<.41;
      const point=!ok && !pinch && !fist && !fingerHeart &&
        indexBend>136 && indexReach>1.2 && idx>othersMax+.04;
      const open=!curled && openness>.68 && raised>=2 && !ok && !pinch && !point;
      const wide=open && openness>.88 && raised===3 && pinchRatio>.8;
      const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
      const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;
      const palmAngle = Math.atan2(cy-wrist.y, (cx-wrist.x)*aspect);
      return {open, wide, fist, pinch, point, ok, fingerHeart, palmAngle, palm:{x:cx,y:cy}, index:lm[8]};
    }

    let heartSince=null, lastHeart=-Infinity, lastPose=-Infinity;
    let okSince=null, lastOK=-Infinity;
    return (landmarks,now,clipped=false,lag=0) => {
      const hands=landmarks.map((lm,i)=>classifyHand(lm,i,now));
      const dual=hands.length===2;
      const heart=hands.length===1 ? hands[0].fingerHeart : !hands.length && clipped;
      if (!ready || (!hands.length && !heart)) {
        // Bridge a single missed detection without replaying motion or events.
        if (ready && lastControl && now-lastTime<155)
          return {...lastControl,turn:0,heart:false,wish:false};
        resetTurn();
        openSince=null;
        okSince=null;
        lastControl=null;
        $('mode').textContent=ready?'等待手势':'开场播放中';
        return null;
      }
      // Use the same grace period as the renderer for slower camera frames.
      if(now-lastTime>trackingGap) {
        resetTurn();
        openSince=null;
        okSince=null;
      }
      lastTime=now;
      if (heart) {
        if(heartSince===null || now-lastPose>trackingGap) heartSince=now;
        lastPose=now;
        resetTurn();
        openSince=null;
        okSince=null;
        const pulse=now-heartSince>=(clipped?260:160) && now-lastHeart>4800 && heartSince>lastHeart;
        if(pulse) {
          clearWish();
          lastHeart=now;
        }
        $('mode').textContent='单手比心';
        return lastControl={turn:0,spread:-1,zoom:1,point:null,heart:pulse};
      }

      if(dual || now-lastPose>155) heartSince=null;
      const hand=hands[0];
      const ok=!dual && hand.ok;
      const pointing=!dual && hand.point;
      const pinching=!dual && hand.pinch;
      let wish=false;
      // Consecutive detections can be more than 190 ms apart under load.
      if(!ok) okSince=null;
      else {
        okSince ??= now;
        if(now-okSince>=55 && okSince>lastOK && now-lastOK>1800) {
          lastOK=now;
          lastHeart=-Infinity;
          wish=true;
          showWish();
        }
      }
      const canTurn=!dual && !ok && !pointing && !pinching && !hand.fist;
      if(!canTurn) resetTurn();
      const turn=canTurn ? rotatePalm(hand,now) : 0;
      const rotating=now<rotationUntil;
      if(canTurn && hand.open) openSince ??= now;
      else openSince=null;
      const span=dual?Math.hypot(hands[0].palm.x-hands[1].palm.x,hands[0].palm.y-hands[1].palm.y):0;
      // A turn opens the orbit on its first frame, even with a relaxed palm.
      // -1 preserves the current view while reaching for a photo.
      // A fully extended palm may have spent the hold interval in inference.
      const held=openSince!==null && now-openSince+(hand.wide ? lag : 0)>=110;
      const spread=rotating || pinching || held ? 1 :
        !dual && hand.fist && !pointing ? 0 : -1;
      const label=ok?'圣诞祝福':dual?'双手缩放':pointing?'指尖星光':pinching?'保持散开':
        spread===0?'聚拢成树':rotating && spread===1?'星光环绕':spread===1?'星光散开':hand.open?'张掌':'手势控制';
      if($('mode').textContent!==label) $('mode').textContent=label;
      return lastControl={turn,spread,wish,zoom:dual ? .72+.7*clamp((span-.12)/.56) : 1,
        point:pointing ? [1-hand.index.x,hand.index.y] : null};
    };
  }

  // A close-up finger heart may have both fingertips in view but no wrist.
  // Only inspect a small local silhouette when the landmark model sees no hand.
  function clippedHeartMask(rgba, width, height) {
    const mask = new Uint8Array(width * height);
    for (let i=0; i<mask.length; i++) {
      const r=rgba[4*i], g=rgba[4*i+1], b=rgba[4*i+2];
      mask[i]=r-g>Math.max(12,r*.14) && r-b>10 && g>b-24;
    }
    const minWidth=Math.max(4,Math.min(width,height)*.045);
    // Look inwards from any frame edge for a broad base, a single narrow
    // crossing, then two short tips separated by a widening notch.
    function scan(origin, along, across, length, breadth) {
      const at=(x,y)=>mask[origin+x*along+y*across];
      function solid(x,mid,radius) {
        if(x<0 || x>=length || mid-radius<0 || mid+radius>=breadth) return false;
        let filled=0;
        for(let y=mid-radius; y<=mid+radius; y++) filled+=at(x,y);
        return filled>=(2*radius+1)*.84;
      }
      let count=0, lastMid=-1;
      for(let x=Math.floor(length*.18); x<length*.8; x++) {
        let end=-1, prev=0, found=false;
        for(let y=0; y<breadth; y++) {
          if(!at(x,y)) continue;
          const start=y;
          while(y<breadth && at(x,y)) y++;
          const size=y-start;
          if(size<minWidth) continue;
          const gap=start-end, mid=Math.round((start+end)/2);
          const unit=Math.round((prev+size)/2);
          if(prev && gap>=2 && gap<unit && Math.min(prev,size)>.45*Math.max(prev,size) &&
             x>unit*2 && solid(x-unit,mid,Math.round(unit*.7)) &&
             solid(x-2*unit,mid,Math.round(unit*.4)) &&
             solid(1,mid,Math.round(unit*.7)) && !solid(x-2*unit,mid,unit) &&
             !solid(x+unit,mid,Math.round(unit*.6))) {
            count=Math.abs(mid-lastMid)<unit*.45 ? count+1 : 1;
            if(count>=Math.max(3,unit*.22)) return true;
            lastMid=mid;
            found=true;
            break;
          }
          prev=size;
          end=y;
        }
        if(!found) count=0;
      }
      return false;
    }
    return scan(0,1,width,width,height) || scan(width-1,-1,width,width,height) ||
      scan(0,width,1,height,width) || scan((height-1)*width,-width,1,height,width);
  }

  function closeupDetector() {
    const canvas=typeof document==='undefined' ? new OffscreenCanvas(144,108) : document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    let checked=-Infinity, match=false;
    return (video,now,missing)=>{
      if(!missing) {match=false; checked=-Infinity; return false;}
      if(now-checked<90) return match;
      checked=now;
      const width=video.videoWidth || video.displayWidth || video.width;
      const height=video.videoHeight || video.displayHeight || video.height;
      const scale=144/Math.max(width,height);
      const w=Math.round(width*scale), h=Math.round(height*scale);
      if(!ctx || !w || !h) return false;
      if(canvas.width!==w || canvas.height!==h) {canvas.width=w; canvas.height=h;}
      ctx.drawImage(video,0,0,w,h);
      match=clippedHeartMask(ctx.getImageData(0,0,w,h).data,w,h);
      return match;
    };
  }

  function decode(b64) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
    const chars=atob(b64), bytes=new Uint8Array(chars.length);
    for(let i=0;i<chars.length;i++) bytes[i]=chars.charCodeAt(i);
    return bytes;
  }
  // These functions also run inside a classic Blob worker. Keep them independent
  // of the editor DOM so the single-file export works without a worker URL.
  async function createModel(source) {
    const urls=[];
    const resource=(data,type)=>{
      const url=URL.createObjectURL(new Blob([decode(data)],{type}));
      urls.push(url);
      return url;
    };
    try {
      let vision, wasm, baseOptions;
      if(source.base) {
        const base=source.base;
        vision=await import(base+'vision_bundle.mjs');
        wasm=await vision.FilesetResolver.forVisionTasks(base+'wasm');
        baseOptions={modelAssetPath:base+'hand_landmarker.task'};
      } else {
        const files=source.files || JSON.parse(source.inline);
        vision=await import(resource(files.vision,'text/javascript'));
        const simd=await vision.FilesetResolver.isSimdSupported();
        wasm={
          wasmLoaderPath:resource(simd?files.loader:files.basicLoader,'text/javascript'),
          wasmBinaryPath:resource(simd?files.wasm:files.basicWasm,'application/wasm')
        };
        baseOptions={modelAssetBuffer:decode(files.model)};
      }
      return await vision.HandLandmarker.createFromOptions(wasm,{
        baseOptions:{...baseOptions,delegate:'CPU'},
        runningMode:'VIDEO',numHands:2,
        minHandDetectionConfidence:.42,minHandPresenceConfidence:.42,minTrackingConfidence:.42
      });
    } finally {
      urls.forEach(url=>URL.revokeObjectURL(url));
    }
  }

  function handWorker() {
    let model,closeup;
    self.onmessage=async({data})=>{
      const {image,now,source}=data;
      try {
        if(source) {
          model=await createModel(source);
          closeup=closeupDetector();
          self.postMessage({loaded:true});
          return;
        }
        const {landmarks}=model.detectForVideo(image,now);
        const clipped=closeup(image,now,!landmarks.length);
        self.postMessage({landmarks,clipped,now});
      } catch(e) {
        self.postMessage({error:String(e)});
      } finally {
        image?.close();
      }
    };
  }

  function makeWorker() {
    const code=[decode,createModel,clippedHeartMask,closeupDetector,handWorker]
      .map(fn=>fn.toString()).join('\n')+'\nhandWorker();';
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    try {return new Worker(url);} finally {URL.revokeObjectURL(url);}
  }

  function cancelCapture(s) {
    clearTimeout(s.timer);
    if(s.callback!=null) s.video.cancelVideoFrameCallback(s.callback);
    s.callback=null;
  }

  async function startRecognition(s) {
    const {video}=s;
    const inline=document.getElementById('hand-files');
    // The web editor can fetch only the selected WASM variant directly. For
    // file:// and standalone cards, use the bundled copy without network access.
    const source=inline ? {inline:inline.textContent} :
      /^https?:$/.test(location.protocol) ? {base:new URL('vendor/mediapipe/',location.href).href} :
      {files:await api.loadFiles()};
    if(session!==s) return;
    let busy=false, last=-Infinity, lastMedia=-1, interval=55, track, aspect, closeup;
    let newestMedia=null;
    const current=()=>session===s;
    function schedule() {
      if(!current()) return;
      if(document.hidden || !ready) {
        s.timer=setTimeout(schedule,180);
      } else if(video.requestVideoFrameCallback) {
        s.callback=video.requestVideoFrameCallback((_,meta)=>{
          s.callback=null;
          if(busy) newestMedia=meta.mediaTime;
          else capture(meta.mediaTime);
        });
      } else {
        s.timer=setTimeout(()=>capture(video.currentTime),Math.max(12,interval-(performance.now()-last)));
      }
    }
    function result({landmarks,clipped,now}) {
      busy=false;
      if(!current()) return;
      const lag=performance.now()-now;
      if(!document.hidden && ready && lag<=trackingGap)
        deliver(track(landmarks,now,clipped,lag));
      // Poll less often when no hand is visible, while keeping reacquisition fast.
      interval=s.worker ? (landmarks.length || clipped ? 55 : 95) : 105;
      // If the video advanced during inference, sample its current frame
      // immediately. Only a timestamp is retained, never a pending image.
      if(newestMedia!==null) {
        const stamp=newestMedia;
        newestMedia=null;
        capture(stamp);
      }
    }
    async function capture(mediaTime) {
      if(!current()) return;
      if(!s.stream.active) {stop('摄像头已断开，请重新开启。');return;}
      const now=performance.now();
      if(document.hidden || !ready || busy || video.readyState<2 || lastMedia===mediaTime || now-last<interval-3) {
        schedule();
        return;
      }
      last=now;
      lastMedia=mediaTime;
      busy=true;
      const ratio=video.videoWidth/video.videoHeight || 1;
      if(ratio!==aspect) {aspect=ratio;track=tracker(aspect);}
      try {
        if(s.worker) {
          // Transfer ownership. No frame queue, pixel copies or readback on the UI thread.
          const image=typeof VideoFrame==='function' ? new VideoFrame(video,{timestamp:Math.round(now*1000)}) :
            await createImageBitmap(video);
          if(!current() || !s.worker) {image.close();return;}
          try {s.worker.postMessage({image,now},[image]);}
          catch(e) {image.close();throw e;}
        } else {
          const {landmarks}=s.model.detectForVideo(video,now);
          result({landmarks,clipped:closeup(video,now,!landmarks.length),now});
        }
        schedule();
      } catch(e) {
        if(!current()) return;
        if(s.worker) fallback(e);
        else stop('识别中断，请重新开启。');
      }
    }
    function loaded() {
      deliver(null);
      $('status').hidden=true;
      $('status').textContent='';
      $('mode').textContent=ready?'等待手势':'开场播放中';
      panel(false);
      schedule();
    }
    async function fallback(reason) {
      if(!current() || s.fallback) return;
      s.fallback=true;
      cancelCapture(s);
      s.worker?.terminate();
      s.worker=null;
      busy=false;
      newestMedia=null;
      interval=105;
      if(reason) console.warn('手势识别切换为兼容模式',reason);
      try {
        const model=await createModel(source.base ? {files:await api.loadFiles()} : source);
        if(!current()) {model.close();return;}
        s.model=model;
        closeup=closeupDetector();
        loaded();
      } catch(e) {
        if(current()) {stop('手势加载失败，请检查本地模型和浏览器支持。');console.error(e);}
      }
    }
    if(!window.Worker || !window.OffscreenCanvas || !(window.VideoFrame || window.createImageBitmap)) {
      return fallback();
    }
    try {
      const worker=s.worker=makeWorker();
      worker.onerror=e=>{e.preventDefault();fallback(e.message);};
      worker.onmessage=({data})=>{
        if(!current() || s.worker!==worker) return;
        if(data.error) fallback(data.error);
        else if(data.loaded) loaded();
        else result(data);
      };
      worker.postMessage({source});
    } catch(e) {return fallback(e);}
  }


  let session;
  function stop(error='') {
    const s=session;
    session=null;
    if(s){
      cancelCapture(s);
      s.worker?.terminate();
      s.stream?.getTracks().forEach(track=>track.stop());
      s.video.srcObject=null;
      s.model?.close();
    }
    deliver(null);
    clearWish();
    $('stop').hidden=true;
    $('mode').textContent='手势控制';
    $('enable').hidden=false;
    $('status').textContent=error;
    $('status').hidden=!error;
    panel(Boolean(error));
  }
  $('stop').onclick=()=>stop();
  window.addEventListener('pagehide',()=>stop());
  $('enable').onclick=async()=>{
    if(session)return;
    if(!navigator.mediaDevices?.getUserMedia) {
      stop('当前浏览器无法使用摄像头。请用本机 Chrome 或 Edge 打开。');
      return;
    }
    const s=session={video:document.createElement('video')};
    const current=()=>session===s;
    const status=msg=>{ $('mode').textContent=msg; $('status').textContent=msg; $('status').hidden=false; };
    $('enable').hidden=true;
    $('stop').hidden=false;
    status('等待摄像头授权');
    try {
      const stream=await navigator.mediaDevices.getUserMedia({
        video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}},audio:false
      });
      if(!current()){stream.getTracks().forEach(track=>track.stop());return;}
      s.stream=stream;
      stream.getVideoTracks()[0].onended=()=>{if(current()) stop('摄像头已断开，请重新开启。');};
      s.video.muted=true;
      s.video.playsInline=true;
      s.video.srcObject=stream;
      status('加载本地模型');
      await s.video.play();
      if(current()) await startRecognition(s);
    } catch(error) {
      if(!current())return;
      const messages={NotAllowedError:'未获摄像头权限，可在浏览器中允许后重试。',
        NotFoundError:'未检测到摄像头。',NotReadableError:'摄像头可能正在被其他应用使用。'};
      stop(messages[error.name]||'手势加载失败，请检查本地模型和浏览器支持。');
      if(!messages[error.name])console.error('手势加载失败',error);
    }
  };
  return api;
})();

