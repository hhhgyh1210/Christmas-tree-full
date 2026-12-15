// Draw directly on fixed inline cells. The browser handles line breaks and scrolling
// before the first stroke, so the page never reflows as a word is written.
const noelPen = (() => {
  const ns = 'http://www.w3.org/2000/svg';
  const marks = {
    '，': [[[31,69],[34,74],[30,81],[22,87]]],
    '。': [[[26,68],[36,71],[38,81],[29,87],[20,83],[18,73],[26,68]]],
    '、': [[[17,64],[25,69],[32,78]]],
    '！': [[[54,14],[51,40],[48,61]],[[47,78],[46,82]]],
    '？': [[[25,32],[33,16],[54,12],[70,20],[68,36],[46,50],[45,61]],[[45,78],[44,82]]],
    '：': [[[29,34],[28,37]],[[28,72],[27,75]]],
    '；': [[[29,34],[28,37]],[[31,69],[34,74],[30,81],[22,87]]],
    '—': [[[1,54],[46,51],[99,50]]],
    '…': [[[14,52],[13,54]],[[49,52],[48,54]],[[84,52],[83,54]]]
  };
  const split = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh',{granularity:'grapheme'}) : null;

  function shape(char) {
    const han = typeof hanziMedians !== 'undefined' && hanziMedians[char];
    if (han) {
      return {width:100, paths:han.map(stroke=>stroke.map(([x,y])=>{
        const v=(900-y)/1024;
        return [3+92*x/1024+(0.5-v)*9, 4+90*v];
      }))};
    }
    if (marks[char]) return {width:100, paths:marks[char]};
    const latin = typeof latinStrokes !== 'undefined' && latinStrokes[char];
    if (latin) {
      const [advance, paths]=latin;
      return {width:advance*3.45, latin:true,
        paths:paths.map(stroke=>stroke.map(([x,y])=>[x*3.45,80+y*3.45]))};
    }
    return null;
  }

  function svgElement(tag,attrs) {
    const node=document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  }

  // Round the hand-sampled centerlines without rounding off the sharper corners.
  function trace(points) {
    const pt=([x,y])=>x.toFixed(1)+' '+y.toFixed(1);
    let d='M'+pt(points[0]), length=0;
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i], prev=points[i-1], next=points[i+1];
      length+=Math.hypot(x-prev[0],y-prev[1]);
      if (next) d+='Q'+pt([x,y])+' '+pt([(x+next[0])/2,(y+next[1])/2]);
      else d+='L'+pt([x,y]);
    }
    const a=points[0],b=points.at(-1);
    const pressure=Math.max(0,(b[1]-a[1])/Math.max(1,length));
    return {d,length:Math.max(2,length),pressure};
  }

  function layout(note) {
    const cells=[], cache=new Map();
    let pause=180;
    for(const field of note.querySelectorAll('.dear,.message,.sign')) {
      const text=field.textContent;
      if(!text) continue;
      const signing=field.classList.contains('sign');
      const fragment=document.createDocumentFragment();
      const chars=split?Array.from(split.segment(text),entry=>entry.segment):Array.from(text);
      for(const char of chars){
        if (/^\s+$/u.test(char)) {
          fragment.append(char);
          pause+=char==='\n'?180:38;
          continue;
        }
        if(!cache.has(char)) {
          const glyph=shape(char);
          if(glyph) glyph.lines=glyph.paths.filter(p=>p.length>1).map(trace);
          cache.set(char,glyph);
        }
        const glyph=cache.get(char);
        const cell=document.createElement('span');
        cell.className='pen-cell';
        cell.textContent=char;
        if(glyph) {
          cell.classList.add('traced');
          if(glyph.latin) {
            cell.style.width=glyph.width/100+'em';
            cell.classList.add('latin');
          }
        }
        fragment.append(cell);
        const weight=glyph?.lines.reduce((sum,path)=>sum+path.length+17,0)||65;
        const ms=Math.min(510,68+weight*.62)*(signing?1.35:1);
        cells.push({cell,glyph,ms,pause});
        pause=/[。！？!?…]/u.test(char)?275:/[，、：；,;:]/u.test(char)?140:glyph?.latin?0:24;
      }
      field.replaceChildren(fragment);
      pause+=260;
    }
    // A short signature ends with a single, lighter pen stroke under the name.
    const signature=note.querySelector('.sign');
    if (/^[A-Za-z]{3,12}$/.test(signature.textContent)) {
      const last=cells.at(-1);
      const width=cells.filter(item => signature.contains(item.cell))
        .reduce((sum,item)=>sum+item.glyph.width,0);
      const end=last.glyph.width;
      const flourish = trace([[end-4,92],[end+1,96],[end-9,101],
        [end-width*.32,104],[end-width*.81,101],[end-width*.94,110],[end-width*.87,112]]);
      last.glyph={...last.glyph,lines:[...last.glyph.lines,{...flourish,flourish:true}]};
      last.ms+=280;
    }
    return cells;
  }

  function brush({cell,glyph}) {
    if(!glyph?.lines.length) {
      return fraction => {cell.style.opacity=String(Math.min(1,fraction*1.4));};
    }
    const svg=svgElement('svg',{viewBox:'0 0 '+glyph.width+' 100','aria-hidden':'true'});
    const lines=glyph.lines.map(line=> {
      const width=line.flourish ? 2.9 : glyph.latin ? 4+line.pressure*1.92 : 4.6+line.pressure*1.92;
      const path=svgElement('path',{d:line.d,'stroke-width':width.toFixed(1),pathLength:1,
        'stroke-dasharray':'1 1','stroke-dashoffset':1});
      return {path,weight:line.length+9};
    });
    cell.append(svg);
    cell.style.opacity='1';
    const distance=lines.reduce((sum,line)=>sum+line.weight+8,0);
    const tip=svgElement('circle',{r:3.6,fill:'currentColor',stroke:'none'});
    svg.append(tip);
    let i=0,base=0;
    return fraction=>{
      const reach=fraction*distance;
      while(i<lines.length) {
        const {path,weight}=lines[i];
        const progress=Math.min(1,Math.max(0,(reach-base)/weight));
        if(!path.parentNode && progress>0) svg.insertBefore(path,tip);
        if(progress<1 && fraction<1) {
          path.setAttribute('stroke-dashoffset',1-progress);
          const nib=path.getPointAtLength(path.getTotalLength()*progress);
          tip.setAttribute('cx',nib.x);
          tip.setAttribute('cy',nib.y);
          tip.style.visibility=progress>0?'visible':'hidden';
          return;
        }
        path.removeAttribute('pathLength');
        path.removeAttribute('stroke-dasharray');
        path.removeAttribute('stroke-dashoffset');
        base+=weight+8;
        i++;
      }
      tip.remove();
    };
  }

  function start(note, next, reduced) {
    const cells=layout(note);
    note.classList.add('ink-script');
    note.classList.remove('awaiting-ink');
    note.classList.add('writing');
    const title=next.innerHTML;
    next.innerHTML='<span aria-hidden="true">✧</span> 显示全文';
    const events=new AbortController();
    const opts={signal:events.signal};
    let follow=true, cursor=0, paint, frame, lastTop=-1;
    const pace=Math.max(.46,Math.min(1,Math.sqrt(34/Math.max(1,cells.length))));
    let begin=performance.now()+(cells[0]?.pause||0);
    function stopFollowing() {follow=false;}
    for (const event of ['wheel','touchmove','pointerdown']) note.addEventListener(event,stopFollowing,opts);
    note.addEventListener('keydown',event=>{
      if(['Enter',' '].includes(event.key)) {
        event.preventDefault();
        finish();
      } else stopFollowing();
    },opts);

    function finish() {
      if(events.signal.aborted) return;
      events.abort();
      cancelAnimationFrame(frame);
      for(;cursor<cells.length;cursor++){
        (paint || brush(cells[cursor]))(1);
        paint=null;
      }
      note.classList.remove('writing');
      next.innerHTML=title;
    }
    function step(now) {
      while(cursor<cells.length && now>=begin) {
        const item=cells[cursor];
        if(!paint) {
          if(follow && note.scrollHeight>note.clientHeight+1) {
            const top=item.cell.offsetTop;
            if(top!==lastTop && top+item.cell.offsetHeight>note.scrollTop+note.clientHeight*.92) {
              note.scrollTo({top:top-note.clientHeight*.64,behavior:'smooth'});
            }
            lastTop=top;
          }
          paint=brush(item);
        }
        const duration=item.ms*pace;
        const fraction=Math.min(1,(now-begin)/duration);
        paint(fraction);
        if(fraction<1) break;
        paint=null;
        cursor++;
        begin+=duration+(cells[cursor]?.pause||0)*pace;
      }
      if(cursor===cells.length) finish();
      else frame=requestAnimationFrame(step);
    }
    next.addEventListener('click',event=>{
      event.stopImmediatePropagation();
      finish();
    },opts);
    note.addEventListener('click',finish,opts);
    reduced.addEventListener('change',finish,opts);
    frame=requestAnimationFrame(step);
  }
  return {start};
})();

