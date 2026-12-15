(() => {
  const byId = id => document.getElementById(id);
  const tabs = [...document.querySelectorAll('#editor-tabs button')];
  function selectTab(tab) {
    for (const item of tabs) {
      const page = byId(item.getAttribute('aria-controls'));
      item.id = page.id + '-button';
      page.setAttribute('aria-labelledby',item.id);
      page.hidden = item !== tab;
      item.tabIndex = item === tab ? 0 : -1;
      item.setAttribute('aria-selected', String(item === tab));
    }
    document.querySelector('.editor-body').scrollTop = 0;
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => selectTab(tab);
    tab.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      const next = tabs[(i + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length];
      next.click();
      next.focus();
    };
  });
  selectTab(tabs[0]);
  const form = document.getElementById('editor');
  const panel = document.getElementById('work-panel');
  const showPanel = document.getElementById('show-panel');
  const hidePanel = document.getElementById('hide-panel');
  const greeting = document.getElementById('greeting-text');
  const previewCard = document.getElementById('preview-card');
  const cardDear = document.getElementById('card-dear');
  const cardMessage = document.getElementById('card-message');
  const cardSign = document.getElementById('card-sign');
  const poem = document.getElementById('poem-text');
  const template = document.getElementById('tree-template');
  const themes = document.getElementById('tree-themes');
  const silverOptions = document.getElementById('silver-options');
  const silverTheme = document.getElementById('silver-theme');
  const fireworksOptions = document.getElementById('fireworks-options');
  const fireworksTheme = document.getElementById('fireworks-theme');
  const photoFile = document.getElementById('photo-file');
  const photoList = document.getElementById('photo-list');
  const photoCount = document.getElementById('photo-count');
  const photoFeedback = document.getElementById('photo-feedback');
  const addPhotos = document.getElementById('add-photos');
  const photos = [];
  const photoLimit = 6;
  const musicMode = document.getElementById('music-mode');
  if (!window.noelDefaultTrack) musicMode.options[0].textContent = '默认（无配乐）';
  const picker = document.getElementById('music-picker');
  const musicFile = document.getElementById('music-file');
  const musicCaption = document.getElementById('music-caption');
  const previewButton = document.getElementById('preview-button');
  const exportButton = document.getElementById('export-button');
  const status = document.getElementById('editor-status');
  let frame = document.getElementById('preview');
  let assetsRequest;
  let audioRequest;
  let busy = false;
  let readingPhotos = false;

  const full = byId('preview-full');
  const dateField = byId('event-date');
  const now = new Date();
  dateField.defaultValue = (now.getFullYear() + (now.getMonth() === 11 && now.getDate() > 25 ? 1 : 0)) + '-12-25';
  function syncOptions() {
    byId('volume-value').value = byId('volume').value + '%';
    dateField.required = byId('countdown').checked;
    byId('date-options').hidden = !dateField.required;
  }
  form.addEventListener('input',syncOptions);
  function setPanel(open) {
    panel.hidden = !open;
    showPanel.hidden = open;
    showPanel.setAttribute('aria-expanded', String(open));
    (open ? hidePanel : showPanel).focus();
  }

  showPanel.addEventListener('click', () => setPanel(true));
  hidePanel.addEventListener('click', () => setPanel(false));

  function showTemplateOptions() {
    themes.hidden = themes.disabled = template.value !== 'heart';
    silverOptions.hidden = template.value !== 'silver';
    fireworksOptions.hidden = template.value !== 'fireworks';
    updateActionButtons();
  }

  template.addEventListener('change', showTemplateOptions);
  showTemplateOptions();

  function updateActionButtons() {
    full.disabled = previewCard.disabled = previewButton.disabled = exportButton.disabled = busy || readingPhotos;
  }

  function renderPhotoList() {
    photoCount.textContent = photos.length + ' / ' + photoLimit;
    addPhotos.disabled = readingPhotos || photos.length >= photoLimit;
    photoList.hidden = photos.length === 0;
    photoList.replaceChildren(...photos.map((photo, index) => {
      const row = document.createElement('li');
      const thumb = document.createElement('img');
      thumb.src = photo.src;
      thumb.alt = '';
      const name = document.createElement('span');
      name.className = 'photo-name';
      name.textContent = name.title = photo.name;
      const remove = document.createElement('button');
      remove.textContent = '删除';
      remove.type = 'button';
      remove.className = 'quiet';
      remove.setAttribute('aria-label', '删除 ' + photo.name);
      remove.addEventListener('click', () => {
        photos.splice(index, 1);
        photoFeedback.textContent = '已删除 ' + photo.name;
        renderPhotoList();
        saveDraft();
        (photoList.children[index]?.querySelector('button') || addPhotos).focus();
      });
      const date = document.createElement('input');
      date.type = 'date';
      date.setAttribute('aria-label','照片日期 ' + (index + 1));
      date.value = photo.date || '';
      date.oninput = () => { photo.date = date.value; };
      const text = document.createElement('textarea');
      text.rows = 2;
      text.maxLength = 300;
      text.placeholder = '写下这一天的回忆…';
      text.setAttribute('aria-label','照片回忆 ' + (index + 1));
      text.value = photo.caption || '';
      text.oninput = () => { photo.caption = text.value; };
      row.append(thumb, name, remove, date, text);
      return row;
    }));
  }

  async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const ratio = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.fillStyle = '#fff8ec';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return { name: file.name, src: canvas.toDataURL('image/jpeg', 0.9), aspect: canvas.width / canvas.height };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  addPhotos.addEventListener('click', () => photoFile.click());
  photoFile.addEventListener('change', async () => {
    const files = Array.from(photoFile.files);
    photoFile.value = '';
    if (!files.length || readingPhotos) return;
    const available = photoLimit - photos.length;
    readingPhotos = addPhotos.disabled = true;
    updateActionButtons();
    photoFeedback.textContent = '正在读取照片…';
    const results = await Promise.allSettled(files.slice(0, available).map(readPhoto));
    for (const result of results) {
      if (result.status === 'fulfilled') photos.push(result.value);
    }
    const failed = results.filter(result => result.status === 'rejected').length;
    const messages = ['已添加 ' + (results.length - failed) + ' 张'];
    if (files.length > available) messages.push('最多可挂 ' + photoLimit + ' 张');
    if (failed) messages.push(failed + ' 张无法读取，请使用 JPG、PNG 或 WebP');
    photoFeedback.textContent = messages.join('。');
    readingPhotos = false;
    updateActionButtons();
    renderPhotoList();
    saveDraft();
  });

  function report(message, state = 'ready') {
    status.textContent = message;
    status.dataset.state = state;
  }

  function showMusicPicker() {
    const custom = musicMode.value === 'custom';
    picker.hidden = !custom;
    musicFile.required = custom;
  }

  musicMode.addEventListener('change', showMusicPicker);
  musicFile.addEventListener('change', () => {
    audioRequest = undefined;
    const file = musicFile.files[0];
    musicCaption.textContent = file?.name || '';
    musicCaption.hidden = !file;
  });
  showMusicPicker();

  function loadAssets() {
    if (!assetsRequest) {
      assetsRequest = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'generated/editor-assets.js?v=meteor1';
        script.onload = () => {
          if (window.noelExportAssets?.scene) resolve(window.noelExportAssets);
          else reject(new Error('作品资源包格式有误。'));
        };
        script.onerror = () => reject(new Error('找不到作品资源包，请保留项目文件夹中的文件。'));
        document.head.append(script);
      }).catch(error => {
        assetsRequest = undefined;
        throw error;
      });
    }
    return assetsRequest;
  }

  function fileAsAudio(file) {
    if (audioRequest?.file !== file) {
      const data = new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const types = {mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
            ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac'};
          const extension = file.name.split('.').at(-1).toLowerCase();
          const mime = /^audio\/[a-z0-9.+-]+$/i.test(file.type) ? file.type : types[extension];
          if (!mime || typeof reader.result !== 'string') {
            reject(new Error('请选择浏览器支持的音频文件。'));
            return;
          }
          resolve(reader.result.replace(/^data:[^;,]*/, 'data:' + mime));
        };
        reader.onerror = () => reject(new Error('读取音乐文件失败，请重新选择。'));
        reader.readAsDataURL(file);
      });
      audioRequest = { file, data };
    }
    return audioRequest.data;
  }

  function writePoem(doc, words) {
    const copy = doc.querySelector('.poem-copy');
    copy.replaceChildren();
    const paragraphs = words.trim().split(/\n[ \t]*\n+/u).filter(Boolean);
    if (paragraphs.length === 0) {
      const region = copy.closest('.wish-panel');
      region.setAttribute('aria-hidden', 'true');
      region.querySelector('.poem-window').removeAttribute('tabindex');
      return;
    }

    for (const [index, paragraph] of paragraphs.entries()) {
      const element = doc.createElement('p');
      if (index === 0 && /^to\s*[:：]/iu.test(paragraph)) element.className = 'wish-to';
      if (/^(圣诞快乐|merry christmas)[！!]?$/iu.test(paragraph)) element.className = 'wish-salute';
      for (const [lineIndex, line] of paragraph.split('\n').entries()) {
        if (lineIndex > 0) element.append(doc.createElement('br'));
        element.append(doc.createTextNode(line.trim()));
      }
      copy.append(element);
    }
  }

  function scriptText(source) {
    return source.replace(/<\/script/gi, '<\\/script');
  }

  function buildDocument(settings, assets, audio, handFiles) {
    const doc = new DOMParser().parseFromString(assets.scene, 'text/html');
    const root = doc.documentElement;
    for (const [key,value] of Object.entries(settings.options)) root.dataset[key] = value;
    doc.documentElement.dataset.treeTemplate = settings.template;
    doc.documentElement.dataset.treeTheme = settings.theme;
    if (settings.photos.length) {
      const photoData = doc.createElement('script');
      photoData.id = 'tree-photos';
      photoData.type = 'application/json';
      photoData.textContent = JSON.stringify(settings.photos).replace(/</g, '\\u003c');
      doc.head.append(photoData);
    }
    doc.title = settings.greeting;
    doc.querySelector('#handwritten-greeting').textContent = settings.greeting;
    writePoem(doc, settings.poem);
    const letter = doc.getElementById('winter-letter').content;
    letter.querySelector('.dear').textContent = settings.dear;
    letter.querySelector('.message').textContent = settings.message;
    letter.querySelector('.sign').textContent = settings.sign;
    doc.querySelectorAll('link[rel="stylesheet"]').forEach(link => link.remove());

    if (audio) {
      doc.querySelector('#soundtrack').setAttribute('src', audio);
    } else {
      doc.querySelector('#soundtrack').remove();
      doc.querySelector('#sound-toggle').remove();
    }

    if (handFiles) {
      const data = doc.createElement('script');
      data.id = 'hand-files';
      data.type = 'application/json';
      data.textContent = JSON.stringify(handFiles);
      doc.head.append(data);
    }
    const notices = [];
    const penText = settings.options.typing ? settings.dear + settings.message + settings.sign : '';
    const han = new Set((settings.greeting + penText).match(/\p{Script=Han}/gu) || []);
    for (const script of doc.querySelectorAll('script[src]')) {
      const path = script.getAttribute('src');
      if ((path === 'src/music.js' && !audio) || (path === 'src/silver.js' && settings.template !== 'silver') ||
          (path === 'src/fireworks.js' && settings.template !== 'fireworks') ||
          (path === 'vendor/hanzi-medians.js' && !han.size)) {
        script.remove();
        continue;
      }
      if (typeof assets.scripts[path] !== 'string') throw new Error('缺少作品脚本：' + path);
      script.removeAttribute('src');
      let source = assets.scripts[path];
      if (path === 'vendor/hanzi-medians.js') {
        // Keep the attribution and bundle just the characters used on the card and tree.
        const start = source.indexOf('{');
        const medians = assets.medians ??= JSON.parse(source.slice(start,source.lastIndexOf('}')+1));
        const used = Object.fromEntries([...han].map(char => [char,medians[char]]));
        source = source.slice(0,start) + JSON.stringify(used) + ';';
      }
      script.textContent = '\n' + scriptText(source) + '\n';
      if (assets.notices[path]) notices.push(assets.notices[path].trim());
    }
    if (notices.length) {
      const credits = doc.createElement('script');
      credits.id = 'third-party-notices';
      credits.type = 'text/plain';
      credits.textContent = '\n' + scriptText(notices.join('\n\n')) + '\n';
      doc.head.append(credits);
    }

    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  }

  function playPreview(html, action = 'preview') {
    const showCard = action !== 'preview';
    document.body.classList.remove('folding');
    document.body.classList.toggle('opening', showCard);
    document.dispatchEvent(new Event('noel:preview-start'));
    setPanel(false);
    const replacement = frame.cloneNode(false);
    replacement.removeAttribute('src');
    replacement.name = action === 'full' ? 'letter-full' : showCard ? 'letter-preview' : '';
    replacement.srcdoc = html;
    replacement.addEventListener('load', () => {
      if (frame === replacement && !busy) report(showCard ? '已更新贺卡预览。' : '已更新圣诞树预览。');
    }, { once: true });
    frame.replaceWith(replacement);
    frame = replacement;
  }

  function download(html) {
    const file = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'noel-christmas.html';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function apply(action) {
    if (previewButton.disabled) return;
    const invalid = [...form.elements].find(field => field.willValidate && !field.validity.valid);
    if (invalid) {
      selectTab(tabs.find(tab => byId(tab.getAttribute('aria-controls')).contains(invalid)));
      invalid.reportValidity();
      return;
    }
    const previewing = action !== 'export';
    const isSilver = template.value === 'silver';
    const settings = {
      greeting: greeting.value.trim(),
      dear: cardDear.value.trim(),
      message: cardMessage.value.trim(),
      sign: cardSign.value.trim(),
      poem: poem.value.replace(/\r\n?/gu, '\n'),
      template: template.value,
      theme: isSilver ? silverTheme.value : template.value === 'fireworks' ? fireworksTheme.value : form.elements['tree-theme'].value,
      photos: photos.map(({ src, aspect, date, caption }) => ({ src, aspect, date, caption })),
      options: {
        paper: form.elements.paper.value, typing: byId('typing').checked,
        volume: byId('volume').valueAsNumber / 100, paperSound: byId('paper-sound').checked,
        secret: byId('secret').value.trim(), wishStar: byId('wish-star').checked,
        eventDate: byId('countdown').checked ? dateField.value : '', eventName: byId('event-name').value.trim()
      },
      mode: musicMode.value
    };
    if (!settings.message) {
      report('请填写贺卡正文。', 'error');
      selectTab(tabs[0]);
      cardMessage.focus();
      return;
    }
    if (!settings.greeting) {
      report('请填写左侧手写文字。', 'error');
      selectTab(tabs[1]);
      greeting.focus();
      return;
    }

    const selectedFile = musicFile.files[0];
    busy = true;
    updateActionButtons();
    report(previewing ? '正在更新预览…' : '正在打包 HTML…');
    try {
      const [assets, custom] = await Promise.all([
        loadAssets(),
        settings.mode === 'custom' ? fileAsAudio(selectedFile) : undefined
      ]);
      const audio = settings.mode === 'default' ? assets.audio : custom;
      const handFiles = previewing ? null : await noelHands.loadFiles();
      const html = buildDocument(settings, assets, audio, handFiles);
      if (previewing) playPreview(html, action);
      else {
        download(html);
        report('已开始下载，可离线打开成品 HTML。');
      }
    } catch (error) {
      report(error.message || '操作失败，请重试。', 'error');
    } finally {
      busy = false;
      updateActionButtons();
    }
  }

  document.getElementById('replay').addEventListener('click', () => {
    if (frame.hasAttribute('srcdoc')) {
      playPreview(frame.srcdoc);
    } else {
      document.dispatchEvent(new Event('noel:preview-start'));
      frame.src = 'scene.html?v=meteor1-replay';
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    void apply('preview');
  });
  full.addEventListener('click', () => { void apply('full'); });
  previewCard.addEventListener('click', () => { void apply('card'); });
  exportButton.addEventListener('click', () => { void apply('export'); });

  // Store one local draft, including resized photos and the selected audio File.
  const draftStatus = byId('draft-status');
  const fields = [...form.querySelectorAll('input[id]:not([type=file]),textarea[id],select')];
  const radios = ['tree-theme','paper'];
  const key = location.pathname;
  let db, changed = false;
  function saveDraft() {
    changed = true;
    if (!db) return;
    const values = {};
    for (const el of fields) values[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    for (const name of radios) values[name] = form.elements[name].value;
    try {
      const tx = db.transaction('draft','readwrite');
      tx.oncomplete = () => {draftStatus.textContent = '草稿已保存在本机';};
      tx.onabort = draftError;
      tx.objectStore('draft').put({version:2,values,photos,file:musicMode.value === 'custom' ? musicFile.files[0] : null},key);
    } catch {draftError();}
  }
  function draftError() { draftStatus.textContent = '本机无法保存草稿，请及时导出'; }
  form.addEventListener('input',event => {
    if (event.target !== photoFile) saveDraft();
  });
  function restoreDraft() {
    syncOptions();
    try {
      const open = indexedDB.open('noel-editor',1);
      open.onupgradeneeded = () => open.result.createObjectStore('draft');
      open.onerror = draftError;
      open.onsuccess = () => {
        db = open.result;
        const request = db.transaction('draft').objectStore('draft').get(key);
        request.onerror = draftError;
        request.onsuccess = () => {
          if (changed) return saveDraft();
          if (!request.result) return;
          const {version,values,photos:stored,file} = request.result;
          // Replace the previous automatic greeting only for old drafts.
          if (!version && values.secret === '遇见你，就是我的圣诞礼物。') delete values.secret;
          for (const field of fields) {
            if (values[field.id] === undefined) continue;
            if (field.type === 'checkbox') field.checked = values[field.id];
            else field.value = values[field.id];
          }
          for (const name of radios) form.elements[name].value = values[name];
          photos.push(...stored);
          if (file) {
            try {
              const transfer = new DataTransfer();
              transfer.items.add(file);
              musicFile.files = transfer.files;
              musicFile.dispatchEvent(new Event('change'));
            } catch {musicMode.value = 'default';}
          }
          renderPhotoList();
          showMusicPicker();
          showTemplateOptions();
          syncOptions();
          draftStatus.textContent = '已恢复本机草稿';
        };
      };
    } catch {draftError();}
  }
  byId('clear-draft').onclick = () => {
    if (!confirm('清除这份本机草稿并恢复默认文字、照片和设置？已导出的文件不会改变。')) return;
    const reload = () => location.reload();
    if (!db) return reload();
    const tx = db.transaction('draft','readwrite');
    tx.objectStore('draft').delete(key);
    tx.oncomplete = reload;
    tx.onabort = draftError;
  };
  restoreDraft();
})();
