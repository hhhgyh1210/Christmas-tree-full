(() => {
  const preview = window !== parent && window.name === 'letter-preview';
  const initial = window === parent || preview || window.name === 'letter-full' || location.hash === '#letter';
  const options = document.documentElement.dataset;
  const template = document.getElementById('winter-letter');
  document.body.append(template.content.cloneNode(true));
  const dialog = document.getElementById('letter');
  const part = name => dialog.querySelector('.' + name);
  const button = part('unseal');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const next = part('continue');
  const note = part('note');
  const recipient = part('dear').textContent.trim().replace(/^(?:to|致)\s*[：:]?\s*/i,'').replace(/[，,：:。!！\s]+$/u,'');
  if (recipient) part('recipient').textContent = 'To  ' + recipient;
  // Hide the ink before the cover turns, including the signature.
  const handwriting = initial && options.typing === 'true' && !reduced.matches;
  if (handwriting) note.classList.add('awaiting-ink');

  // Filtered noise gives a short dry crack and soft rustling without another audio download.
  function rustle() {
    if (options.paperSound !== 'true' || preview || !window.AudioContext) return;
    const context = new AudioContext();
    const buffer = context.createBuffer(1,context.sampleRate*.54,context.sampleRate);
    const sound = buffer.getChannelData(0);
    for (let i=0;i<sound.length;i++) sound[i] = Math.random()*2-1;
    for (const [delay, length, frequency] of [[.05,.08,1150],[1,.48,2250],[2.5,.49,1600],[5,.4,1100]]) {
      const src = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
      src.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      const t = context.currentTime + delay;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.12,t+length*.25);
      gain.gain.exponentialRampToValueAtTime(.0001,t+length);
      src.connect(filter).connect(gain).connect(context.destination);
      src.start(t);
    }
    setTimeout(()=>context.close(),6100);
  }
  // Scrolling or selecting the letter must never rotate or zoom the waiting scene.
  for (const type of ['wheel','pointerdown','pointermove']) {
    dialog.addEventListener(type, event => event.stopPropagation());
  }

  // Tile a single piece of paper grain across the folds and both inside pages.
  const paper = document.createElement('canvas');
  paper.width = paper.height = 192;
  const ctx = paper.getContext('2d');
  const noise = ctx.createImageData(192,192);
  for (let i=0; i<noise.data.length; i+=4) {
    const n = Math.random()*255;
    noise.data.set([n,n,n,255], i);
  }
  ctx.putImageData(noise,0,0);
  ctx.globalAlpha = .34;
  ctx.drawImage(paper,0,0,384,384);
  dialog.style.setProperty('--grain', 'url(' + paper.toDataURL('image/jpeg',.83) + ')');

  const sprigs = Array.from({length:24}, (_,i) => {
    const leaves = ['#294940','#57715b','#6f8362','#385f51'];
    return `<g transform="rotate(${15*i}) translate(0 -66) rotate(${i%2 ? -13 : 13})">
      <path d="M-10 0 Q4 -3 30 0" fill="none" stroke="#937044" stroke-width="1.5"/>
      <path d="M0 0Q5 -15 28 -17Q19 -1 0 0 M3 0Q18 15 31 10Q22 -2 3 0" fill="${leaves[i%4]}"/>
      <path d="M1 0L21 -13M3 0L23 8" stroke="#d3bb85" stroke-width=".8" fill="none"/>
      ${i%3 ? '' : '<g fill="#ae241a"><circle r="4"/><circle cx="9" cy="-3" r="4"/><circle cx="5" cy="6" r="4"/></g>'}
    </g>`;
  }).join('');
  part('wreath').innerHTML = sprigs + '<path fill="#c6994d" d="M0 -31L4 -6L16 -16L6 -4L26 0L6 4L16 16L4 6L0 31L-4 6L-16 16L-6 4L-26 0L-6 -4L-16 -16L-4 -6Z"/>';

  async function play() {
    const ease = 'cubic-bezier(.44,0,.24,1)';
    function cue(name, start, end, keys, easing = ease) {
      return part(name).animate(keys, {delay:start, duration:end-start, easing, fill:'both'});
    }
    const pose = (y,s,x='0px',r=0) => `translate(calc(-50% + ${x}),calc(-50% + ${y})) scale(${s}) rotate(${r}deg)`;
    const swing = deg => 'perspective(1800px) rotateY(' + deg + 'deg)';
    const lift = deg => 'perspective(1600px) rotateX(' + deg + 'deg)';
    cue('hint',0,280,{opacity:[1,0]});
    cue('wax',0,580,[
      {transform:'none',opacity:1},
      {transform:'translateY(-6%) rotate(-8deg) scale(1.09)',opacity:1,offset:.27},
      {transform:'translateY(112%) rotate(23deg)',opacity:0}
    ],'ease-in');
    cue('parcel',0,5840,[
      [0, pose('0%',1)], [490,pose('0%',1)], [1560,pose('12%',.70)],
      [2310,pose('12%',.70)], [3310,pose('26%',.62)], [3690,pose('26%',.62)],
      [4730,pose('2%',1)], [4980,pose('2%',1)],
      [5840,pose('2%','var(--spread)')]
    ].map(([time,transform]) => ({offset:time/5840,transform,easing:ease})), 'linear');

    cue('flap',940,1890,[
      {transform:lift(0),zIndex:3}, {transform:lift(90),offset:.5,zIndex:3},
      {transform:lift(90),offset:.501,zIndex:0}, {transform:lift(180),zIndex:0}
    ]);
    cue('book',2270,5770,[
      {transform:'none',easing:ease}, {transform:'translateY(-101%) rotate(-3deg)',offset:.32},
      {transform:'translateY(-101%) rotate(-3deg)',offset:.43,easing:ease},
      {transform:'none',offset:.71,easing:ease}, {transform:'none',offset:.78,easing:ease},
      {transform:'translateX(50%)'}
    ],'linear');
    for (const name of ['envelope','pocket','flap']) {
      cue(name,3510,4730,{translate:['0 0','0 135vh']},'cubic-bezier(.54,0,.22,1)');
      cue(name,4730,4740,{visibility:['visible','hidden']});
    }
    const turn = cue('cover',4940,5840,{transform:[swing(0),swing(-178)]});
    if (preview || reduced.matches) finishMotion();
    await turn.finished;

    // No exit animation is scheduled until the reader explicitly continues.
    button.hidden = true;
    if (handwriting && !reduced.matches) noelPen.start(note,next,reduced);
    else note.classList.remove('awaiting-ink');
    note.tabIndex = 0;
    next.hidden = false;
    note.focus({preventScroll:true});
    await new Promise(resolve => next.addEventListener('click',resolve,{once:true}));
    next.hidden = true;
    note.removeAttribute('tabindex');
    if (reduced.matches) return;

    if (window !== parent) parent.postMessage({type:'noel:letter-fold'}, '*');
    document.dispatchEvent(new Event('noel:stage-scene'));
    cue('parcel',0,1390,[
      {transform:pose('2%','var(--spread)'),easing:ease},
      {transform:pose('2%',1),offset:650/1390},
      {transform:pose('2%',1),offset:850/1390,easing:ease},
      {transform:pose('-1vh',.94,'0px',-2)}
    ],'linear');
    cue('cover',0,650,{transform:[swing(-178),swing(0)]});
    cue('book',0,650,{translate:['0 0','-50% 0']});
    await cue('daylight',530,1090,{opacity:[1,.18]}).finished;
    cue('daylight',0,650,{opacity:[.18,0]});
    const book = part('book');
    book.style.maskImage = 'linear-gradient(transparent 43%, black 55%)';
    book.style.maskSize = '100% 240%';
    cue('book',0,960,{maskPosition:['0% 100%','0% 0%']},'linear');
    try {
      await noelMoments.dissolve(dialog,book);
    } finally {
      book.style.maskImage = book.style.maskSize = '';
    }
  }

  function finishMotion() {
    dialog.getAnimations({subtree:true}).forEach(animation => animation.finish());
  }

  document.addEventListener('noel:reread', () => {
    if (dialog.open) return;
    dialog.getAnimations({subtree:true}).forEach(a => a.cancel());
    dialog.classList.add('reading-again');
    next.hidden = false;
    next.innerHTML = '<span aria-hidden="true">✦</span> 回到圣诞树';
    note.tabIndex = 0;
    dialog.showModal();
    note.scrollTop = 0;
    note.focus({preventScroll:true});
    if (window !== parent) {
      parent.postMessage({type:'noel:rereading'}, '*');
      dialog.addEventListener('close', () => parent.postMessage({type:'noel:letter-open'}, '*'), {once:true});
    }
    next.onclick = () => dialog.close();
  });
  if (!initial) return;
  dialog.showModal();
  if (!reduced.matches) {
    dialog.animate({opacity:[0,1]}, {duration:480,easing:'ease-out'});
  }
  let finish;
  window.noelLetter = new Promise(resolve => { finish = resolve; });
  let opened = false;
  async function open() {
    if (opened) return;
    opened = true;
    dialog.classList.add('opened');
    button.style.pointerEvents = 'none';
    if (!reduced.matches) {
      try {rustle();} catch { /* Optional sound is unavailable. */ }
    }
    try {
      await play();
    } finally {
      dialog.close();
      dialog.classList.add('reading-again');
      finish();
      if (window !== parent) parent.postMessage({type:'noel:letter-open'}, '*');
    }
  }
  button.addEventListener('click',open);
  dialog.addEventListener('cancel',event => {
    if (dialog.classList.contains('reading-again')) return;
    event.preventDefault();
    if (opened) finishMotion();
    else button.click();
  });
  if (preview) open();
})();
