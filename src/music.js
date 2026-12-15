(() => {
  const audio = document.getElementById('soundtrack');
  const button = document.getElementById('sound-toggle');
  if (!audio.hasAttribute('src')) {
    if (!window.noelDefaultTrack) {
      button.remove();
      return;
    }
    audio.src = window.noelDefaultTrack;
  }
  audio.volume = Number(document.documentElement.dataset.volume ?? 0.5);
  audio.muted = true;

  function update() {
    const playing = !audio.paused && !audio.muted;
    button.textContent = playing ? '静音' : '播放音乐';
    button.setAttribute('aria-label', playing ? '关闭背景音乐' : '播放背景音乐');
  }

  // Opening the letter, replaying, and changing the preview never start audio.
  button.addEventListener('click', async () => {
    if (audio.paused || audio.muted) {
      audio.muted = false;
      try {
        await audio.play();
      } catch {
        audio.muted = true;
      }
    } else {
      audio.muted = true;
      audio.pause();
    }
    update();
  });
  for (const event of ['play','pause','volumechange','error']) {
    audio.addEventListener(event, update);
  }
  window.addEventListener('pagehide', () => audio.pause());
  update();
})();
