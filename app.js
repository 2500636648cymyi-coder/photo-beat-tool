'use strict';

const byId = id => document.getElementById(id);
const canvas = byId('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
let width = canvas.width;
let height = canvas.height;
const limit = 40;
const layerEditor = byId('layerEditor');
const transformBox = byId('transformBox');
const seek = byId('seek');
const native = window.xhs && window.xhs.miniTool;
const web = !native && window.beatWeb;
const formats = [
  'video/mp4;codecs=avc1.42001f,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm'
];
const format = typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function' &&
    typeof canvas.captureStream === 'function'
  ? formats.find(type => (!native || type.indexOf('video/mp4') === 0) && MediaRecorder.isTypeSupported(type))
  : null;
const extension = format && format.indexOf('video/mp4') === 0 ? 'mp4' : 'webm';
const state = {
  photos: [], anchors: new Map(), sizes: new Map(), zooms: new Map(), insetTransforms: new Map(), angles: new Map(), layer: 'inset', bpm: 120, beatsPerPhoto: 2, shake: 45, time: 0, edit: -1, selected: -1,
  job: '', animation: 0, muted: false, audio: null, music: null, result: null, resultUrl: ''
};

const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"></use></svg>';
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const beat = () => 60 / state.bpm;
const cutBeat = index => index * state.beatsPerPhoto + Math.max(1, Math.floor(state.beatsPerPhoto / 2));
function tick(index) {
  if (!state.music) return index * beat();
  const beats = state.music.beats;
  const count = beats.length - 1;
  const loop = beats[count] - beats[0];
  return Math.floor(index / count) * loop + beats[index % count] - musicStart();
}
const musicStart = () => state.music.drums ? state.music.drums.start : state.music.beats[0];
const drums = () => state.music && state.music.drums;
const sampleAudio = () => state.music && state.music.sample && state.music.buffer;
const canPreview = () => state.photos.length >= 2 || Boolean(sampleAudio());
function cutAt(index) {
  const plan = drums();
  if (!plan) return tick(cutBeat(index));
  const cueCount = plan.cuts.length;
  return plan.cuts[index % cueCount] - plan.start + Math.floor(index / cueCount) * plan.loop;
}
function startOf(index) {
  if (!drums()) return tick(index * state.beatsPerPhoto);
  return index ? cutAt(index - 1) : 0;
}
function total() {
  if (state.photos.length < 2 && sampleAudio()) return sampleAudio().duration;
  if (!state.photos.length) return 0;
  const primary = startOf(state.photos.length);
  const plan = drums();
  if (!plan) return primary;
  if (state.music.targets && state.photos.length % plan.cuts.length === 0) {
    return state.photos.length / plan.cuts.length * plan.loop;
  }
  return Math.min(primary + plan.tail, cutAt(state.photos.length));
}
function active() {
  for (let i = state.photos.length - 1; i >= 0; i--) {
    if (state.time >= startOf(i)) return i;
  }
  return state.photos.length ? 0 : -1;
}
const hasDemo = () => state.photos.some(photo => photo.title);
const timecode = seconds => {
  const tenths = Math.floor(seconds * 10 + 0.001);
  const minutes = String(Math.floor(tenths / 600)).padStart(2, '0');
  const secondsInMinute = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
  return minutes + ':' + secondsInMinute + '.' + tenths % 10;
};

function status(message) {
  byId('status').textContent = message;
  byId('status').hidden = !message;
}

function paintPhoto(photo, x, y, w, h, alignment, zoom, angle) {
  const image = photo.image;
  const cosine = Math.abs(Math.cos(angle));
  const sine = Math.abs(Math.sin(angle));
  const boundsW = w * cosine + h * sine;
  const boundsH = h * cosine + w * sine;
  const size = Math.max(boundsW / image.width, boundsH / image.height) * zoom;
  const iw = image.width * size;
  const ih = image.height * size;
  const [horizontal, vertical] = alignment;
  const shiftX = (horizontal - .5) * Math.min(iw - boundsW, w * .42);
  const shiftY = (vertical - .5) * Math.min(ih - boundsH, h * .42);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.drawImage(image, -iw / 2 + shiftX, -ih / 2 + shiftY, iw, ih);
  ctx.restore();
}

function pair(index) {
  return [state.photos[index], state.photos[(index + 1) % state.photos.length]];
}

function anchorKey(index) {
  return pair(index).map(photo => photo.id).join(':');
}

function anchor(index) {
  return state.anchors.get(anchorKey(index)) || [.5, .5];
}

const exits = [
  [.18, .30, .27], [.28, .65, .58], [.22, .72, .29], [.33, .40, .63],
  [.16, .64, .35], [.25, .32, .58], [.21, .70, .61], [.30, .36, .32]
];

// The first visible scale jump lands on the detected beat.
const exitScales = [.23, .49, .72, .91, .95, .98, 1];
const defaultHits = [.25, .50, .75];

function exitTimes(beatIndex) {
  const hits = state.music && state.music.hits;
  const between = hits ? hits[beatIndex % hits.length] : defaultHits;
  const after = hits ? hits[(beatIndex + 1) % hits.length] : defaultHits;
  return [0, ...between, 1, 1 + after[1], 1 + after[2]];
}

function insetScale(index) {
  const key = anchorKey(index % state.photos.length);
  return state.sizes.get(key) || exits[index % exits.length][0];
}

function incomingZoom(index) {
  return state.zooms.get(anchorKey(index)) || 1.18;
}

function insetTransform(index) {
  const [, x, y] = exits[index % exits.length];
  return state.insetTransforms.get(anchorKey(index)) || { x, y, angle: 0 };
}

function shrinkBox(index, time, editing) {
  const { x, y, angle } = insetTransform(index % state.photos.length);
  const finish = insetScale(index);
  let progress = 0;
  const percussion = drums();
  if (percussion) {
    const cueIndex = index % percussion.cuts.length;
    const cycle = Math.floor(index / percussion.cuts.length);
    const originalTime = time + percussion.start - cycle * percussion.loop;
    for (const hit of percussion.motions[cueIndex]) {
      if (originalTime + .000001 < hit.time) break;
      progress = hit.progress;
    }
  } else {
    const begin = cutAt(index);
    const cut = startOf(index + 1);
    const rest = cutAt(index + 1);
    const phase = begin === cut ? 2 * (time - begin) / (rest - begin) :
      time < cut ? (time - begin) / (cut - begin) : 1 + (time - cut) / (rest - cut);
    const steps = exitTimes(cutBeat(index));
    for (let step = 0; step < steps.length; step++) {
      if (phase < steps[step]) break;
      progress = exitScales[step];
    }
  }
  if (editing) progress = 1;
  const scale = 1 - (1 - finish) * progress;
  const flutter = editing ? 0 : Math.sin(Math.PI * progress) * state.shake / 100;
  const rotation = angle * progress;
  const w = scale * width;
  const h = scale * height;
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const marginX = Math.min(.5, (w * cos + h * sin) / (2 * width));
  const marginY = Math.min(.5, (w * sin + h * cos) / (2 * height));
  const centerX = clamp(.5 + (x - .5) * progress + .0026 * flutter * Math.sin(27 * time + index),
    marginX, 1 - marginX);
  const centerY = clamp(.5 + (y - .5) * progress + .0020 * flutter * Math.cos(24 * time + index),
    marginY, 1 - marginY);
  return [centerX * width - w / 2, centerY * height - h / 2, w, h, rotation];

}

function paintShot(shot, time, editedExit) {
  const length = state.photos.length;
  const index = shot % length;
  const previous = (index + length - 1) % length;
  paintPhoto(state.photos[index], 0, 0, width, height, anchor(previous), incomingZoom(previous), state.angles.get(anchorKey(previous)) || 0);
  if (!shot) return;

  // Shrink the entire earlier shot so its older layers remain inside it.
  const [x, y, w, h, angle] = shrinkBox(shot - 1, time, shot - 1 === editedExit);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.translate(-w / 2, -h / 2);
  ctx.scale(w / width, h / height);
  paintShot(shot - 1, time, editedExit);
  ctx.restore();
}

function credit(photo) {
  if (!photo.title) return;
  ctx.save();
  ctx.shadowColor = '#171511';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#fff8ed';
  ctx.font = '20px sans-serif';
  ctx.fillText('© Lars Tunbjörk  ·  Kontor / Home  ·  tunbjork.se', 16, height - 14);
  ctx.restore();
}

function cameraMotion(time, amount) {
  const strength = amount / 100;
  return {
    x: strength * (.0030 * Math.sin(time * 8.7) + .00115 * Math.sin(time * 21.6)),
    y: strength * (.0026 * Math.sin(time * 9.8 + 1.2) + .0010 * Math.sin(time * 18)),
    angle: strength * .003 * Math.sin(time * 8.2),
    overscan: 1 + strength * .018
  };
}

function draw() {
  const editing = state.edit >= 0;
  const index = editing ? state.edit : active();
  ctx.fillStyle = '#191916';
  ctx.fillRect(0, 0, width, height);
  byId('empty').hidden = index >= 0;
  layerEditor.hidden = !editing || index < 0;
  if (index < 0) return;

  const cutoff = cutAt(index);
  const end = startOf(index + 1);
  const plan = drums();
  const motion = editing && plan && plan.motions[index % plan.cuts.length];
  const editTime = motion
    ? cutoff + motion[motion.length - 1].time - motion[0].time
    : cutoff + .86 * (end - cutoff);
  const time = editing ? editTime : Math.min(state.time, Math.max(0, total() - .001));
  const shot = state.photos.length > 1 && (editing || time >= cutoff) ? index + 1 : index;

  ctx.save();
  if (!editing && state.shake) {
    const { x, y, angle, overscan } = cameraMotion(time, state.shake);
    ctx.translate(width / 2 + x * width, height / 2 + y * height);
    ctx.rotate(angle);
    ctx.scale(overscan, overscan);
    ctx.translate(-width / 2, -height / 2);
  }
  paintShot(shot, time, editing ? index : -1);
  ctx.restore();

  if (editing) showLayerEditor(index, time);
  if (state.job === 'export') credit(state.photos[shot % state.photos.length]);
}

function refreshTime() {
  const duration = total();
  const activeIndex = active();
  byId('time').textContent = timecode(state.time);
  byId('duration').textContent = timecode(duration);
  seek.max = duration || 1;
  seek.value = state.time;
  byId('photos').querySelectorAll('.thumb').forEach((button, index) => {
    button.setAttribute('aria-current', String(index === activeIndex));
  });
}

function disposeResult() {
  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
  state.resultUrl = '';
  state.result = null;
  byId('rendered').removeAttribute('src');
  byId('rendered').hidden = true;
  byId('result').hidden = true;
}

function switchPhoto(index, destination) {
  const [photo] = state.photos.splice(index, 1);
  state.photos.splice(destination, 0, photo);
  state.selected = destination;
  state.time = startOf(destination);
  changed();
  state.edit = state.photos.length > 1 ? destination : -1;
  state.layer = 'inset';
  renderControls();
}

function renderControls() {
  const locked = state.job === 'export' || state.job === 'loading';
  const playing = state.job === 'play';
  const ready = state.photos.length >= 2;
  byId('count').textContent = state.photos.length + ' / ' + limit;
  byId('photoHint').textContent = '按住缩略图可拖动排序';
  byId('demo').hidden = hasDemo() || !window.demoPhotos.length;
  byId('demo').disabled = locked;
  byId('export').disabled = locked || !ready || !format;
  byId('export').querySelector('span').textContent = state.job === 'export' ? '生成中…' : '一键生成视频';
  byId('bigplay').disabled = locked || !ready;
  byId('bigplay').hidden = !ready || locked || playing || state.edit >= 0;
  byId('playButton').disabled = locked || !canPreview();
  byId('playButton').innerHTML = icon(playing ? 'pause' : 'play');
  byId('playButton').setAttribute('aria-label', playing ? '暂停预览' : '播放预览');
  seek.disabled = locked || !canPreview();
  byId('cameraShake').disabled = locked;
  byId('resetCut').hidden = state.edit < 0;
  byId('resetCut').disabled = locked;
  byId('ratioOptions').disabled = locked;
  byId('syncControls').disabled = locked;
  const tempoInput = byId('customTempo');
  if (document.activeElement !== tempoInput) tempoInput.value = state.bpm;
  byId('beatsPerPhoto').value = state.beatsPerPhoto;
  byId('rhythmMode').textContent = state.music
    ? '当前按音乐卡点，修改下方设置可切换到手动节拍。' : '';
  byId('silentExport').disabled = locked;
  document.querySelectorAll('[name=tempo]').forEach(input => {
    input.disabled = locked;
    input.checked = !state.music && Number(input.value) === state.bpm;
  });
  byId('clearMusic').hidden = !state.music;
  ['pickMusic', 'clearMusic', 'musicUrl', 'parseMusic'].forEach(id => { byId(id).disabled = locked; });
  byId('sampleTracks').querySelectorAll('button').forEach(button => {
    button.disabled = locked;
    button.setAttribute('aria-pressed', String(Boolean(state.music && state.music.sample === button.id)));
  });
  byId('cutHelp').textContent = state.edit < 0
    ? '点选照片或转场，在画面上直接编辑。'
    : '点小图或底图切换图层。拖四角缩放，拖旋转手柄调角度。';

  const strip = byId('photos');
  const scroll = strip.scrollLeft;
  const activePhoto = state.photos[state.edit >= 0 ? state.edit : Math.max(0, active())];
  const preview = document.querySelector('.preview');
  preview.style.setProperty('--poster', activePhoto ? 'url(' + JSON.stringify(activePhoto.url) + ')' : 'none');
  strip.textContent = '';
  state.photos.forEach((photo, index) => {
    const cell = document.createElement('div');
    cell.className = 'photo';
    cell.dataset.photoIndex = index;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb';
    button.disabled = locked;
    button.setAttribute('aria-label', '照片 ' + (index + 1) + '，' + (photo.title || photo.name));
    const img = document.createElement('img');
    img.src = photo.url;
    img.alt = '';
    img.draggable = false;
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = index + 1;
    button.append(img, number);
    button.addEventListener('click', () => {
      stopPlay();
      if (skipPhotoClick) { skipPhotoClick = false; return; }
      state.time = startOf(index);
      state.edit = state.photos.length > 1 ? index : -1;
      state.layer = 'inset';
      state.selected = index;
      renderControls();
      strip.children[index].querySelector('button').focus();
    });
    button.addEventListener('keydown', event => {
      if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const next = clamp(index + (event.key === 'ArrowLeft' ? -1 : 1), 0, state.photos.length - 1);
      if (next === index) return;
      event.preventDefault();
      switchPhoto(index, next);
      strip.children[next].querySelector('button').focus();
    });
    cell.append(button);
    strip.append(cell);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = hasDemo() ? 'add first' : 'add';
  add.innerHTML = icon('plus') + '<span>添加照片</span>';
  add.disabled = locked || (state.photos.length >= limit && !hasDemo());
  add.addEventListener('click', () => byId('upload').click());
  strip.append(add);
  strip.scrollLeft = scroll;

  const existing = byId('photoActions');
  if (existing) existing.remove();
  const index = state.selected;
  if (index >= 0 && state.photos[index] && !locked) {
    const actions = document.createElement('div');
    actions.id = 'photoActions';
    actions.className = 'photo-actions';
    const controls = [
      ['移除照片 ' + (index + 1), true, () => {
        const [photo] = state.photos.splice(index, 1);
        if (photo.local) URL.revokeObjectURL(photo.url);
        state.selected = Math.min(index, state.photos.length - 1);
        state.time = Math.max(0, startOf(Math.max(0, state.selected)));
        changed();
      }]
    ];
    controls.forEach(([label, enabled, action]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = !enabled;
      button.addEventListener('click', action);
      actions.append(button);
    });
    strip.after(actions);
  }

  byId('cuts').textContent = '';
  byId('marks').textContent = '';
  if (ready) state.photos.forEach((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    const next = (index + 1) % state.photos.length;
    button.innerHTML = (index + 1) + icon('right') + (next + 1);
    button.setAttribute('aria-label', '调整照片 ' + (index + 1) + ' 到 ' + (next + 1) + ' 的衔接');
    button.setAttribute('aria-pressed', String(index === state.edit));
    button.disabled = locked;
    button.addEventListener('click', () => {
      stopPlay();
      state.edit = index;
      state.layer = 'inset';
      state.time = cutAt(index);
      renderControls();
      byId('insetLayer').focus();
      if (layerEditor.getBoundingClientRect().top < 10) layerEditor.scrollIntoView({ block: 'center' });
    });
    byId('cuts').append(button);
    if (!index) return;
    const marker = document.createElement('i');
    marker.style.left = (startOf(index) / total() * 100) + '%';
    byId('marks').append(marker);
  });

  byId('credits').hidden = !hasDemo();
  refreshTime();
  draw();
}

let nextId = 0;
function imageAt(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener('load', () => resolve(img), { once: true });
    img.addEventListener('error', reject, { once: true });
    img.src = url;
  });
}

async function loadPhoto(url, metadata) {
  const image = await imageAt(url);
  return Object.assign({ image, url, id: ++nextId }, metadata);
}

function changed() {
  stopPlay();
  state.edit = -1;
  const pairs = new Set(state.photos.map((_, index) => anchorKey(index)));
  [state.anchors, state.sizes, state.zooms, state.angles, state.insetTransforms].forEach(map => {
    map.forEach((_, key) => { if (!pairs.has(key)) map.delete(key); });
  });
  disposeResult();
  status('');
  renderControls();
}

async function demo() {
  stopPlay();
  state.job = 'loading';
  renderControls();
  let photos;
  try {
    photos = await Promise.all(window.demoPhotos.map(item => loadPhoto(item.file, item)));
    state.photos.forEach(photo => { if (photo.local) URL.revokeObjectURL(photo.url); });
  } catch (error) {
    state.job = '';
    renderControls();
    status('示例照片加载失败。可以直接添加自己的照片。');
    return;
  }
  state.job = '';
  state.photos = photos;
  state.time = 0;
  state.selected = -1;
  changed();
}

async function localPhoto(file) {
  const raw = URL.createObjectURL(file);
  try {
    const image = await imageAt(raw);
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const local = document.createElement('canvas');
    local.width = Math.max(1, Math.round(image.width * scale));
    local.height = Math.max(1, Math.round(image.height * scale));
    local.getContext('2d').drawImage(image, 0, 0, local.width, local.height);
    const blob = await new Promise(resolve => local.toBlob(resolve, 'image/jpeg', .91));
    if (!blob) throw new Error('图片转换失败');
    const url = URL.createObjectURL(blob);
    return { image: local, url, name: file.name, id: ++nextId, local: true };
  } finally {
    URL.revokeObjectURL(raw);
  }
}

byId('upload').addEventListener('change', async event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  if (!files.length || state.job === 'export' || state.job === 'loading') return;
  stopPlay();
  const replaceDemo = hasDemo();
  const remaining = limit - (replaceDemo ? 0 : state.photos.length);
  const photos = [];
  let rejected = 0;
  state.job = 'loading';
  renderControls();
  status('正在读取照片…');
  for (const file of files.slice(0, remaining)) {
    try { photos.push(await localPhoto(file)); }
    catch (error) { rejected++; }
  }
  state.job = '';
  if (photos.length) {
    if (replaceDemo) state.photos = [];
    state.photos.push(...photos);
    state.time = 0;
    state.selected = -1;
    changed();
  } else {
    renderControls();
    status('');
  }
  const messages = [];
  if (rejected) messages.push(rejected + ' 张无法读取，请试试 JPG 或 PNG。');
  if (files.length > remaining) messages.push('最多可添加 ' + limit + ' 张照片。');
  if (messages.length) status(messages.join(' '));
});

function useManualRhythm() {
  state.music = null;
  byId('musicStatus').textContent = musicGuide;
  state.time = 0;
  changed();
}
document.querySelectorAll('[name=tempo]').forEach(input => input.addEventListener('change', () => {
  state.bpm = Number(input.value);
  useManualRhythm();
}));
const tempoInput = byId('customTempo');
tempoInput.addEventListener('input', () => {
  if (!tempoInput.validity.valid || !tempoInput.value) return;
  state.bpm = tempoInput.valueAsNumber;
  useManualRhythm();
});
tempoInput.addEventListener('blur', () => { tempoInput.value = state.bpm; });
byId('beatsPerPhoto').addEventListener('change', event => {
  state.beatsPerPhoto = Number(event.target.value);
  useManualRhythm();
});
byId('silentExport').addEventListener('change', disposeResult);
byId('demo').addEventListener('click', demo);
seek.addEventListener('input', () => {
  stopPlay();
  state.edit = -1;
  state.time = Number(seek.value);
  renderControls();
});

function applyBox(element, box) {
  const [x, y, w, h, angle] = box;
  element.style.left = x / width * 100 + '%';
  element.style.top = y / height * 100 + '%';
  element.style.width = w / width * 100 + '%';
  element.style.height = h / height * 100 + '%';
  element.style.transform = 'rotate(' + angle + 'rad)';
}

function showLayerEditor(index, time) {
  const inset = shrinkBox(index, time, true);
  const angle = state.angles.get(anchorKey(index)) || 0;
  applyBox(byId('insetLayer'), inset);
  const editingInset = state.layer === 'inset';
  const outline = editingInset ? inset : [width * .025, height * .025, width * .95, height * .95, 0];
  applyBox(transformBox, outline);
  transformBox.dataset.layer = state.layer;
  byId('nextLayer').setAttribute('aria-pressed', String(!editingInset));
  byId('insetLayer').setAttribute('aria-pressed', String(editingInset));
  const size = editingInset ? insetScale(index) : incomingZoom(index);
  const degrees = Math.round((editingInset ? inset[4] : angle) * 180 / Math.PI);
  byId('layerReadout').textContent = (editingInset ? '小图' : '新照片') + ' · ' +
    Math.round(size * 100) + '%' + (degrees ? ' · ' + degrees + '°' : '');
}

const shakeSlider = byId('cameraShake');
shakeSlider.addEventListener('input', () => {
  state.shake = Number(shakeSlider.value);
  const value = state.shake ? state.shake + '%' : '关闭';
  byId('shakeValue').textContent = value;
  shakeSlider.setAttribute('aria-valuetext', value);
  if (state.result) disposeResult();
  if (state.job !== 'play') draw();
});

let editDrag = null;
layerEditor.addEventListener('pointerdown', event => {
  if (state.edit < 0 || event.button !== 0) return;
  const control = event.target.closest('[data-tool]');
  const tool = control ? control.dataset.tool : 'move';
  if (!control) {
    state.layer = event.target.closest('#insetLayer') ? 'inset' : 'next';
    draw();
  }
  const index = state.edit;
  const layer = state.layer;
  const bounds = canvas.getBoundingClientRect();
  const [boxX, boxY, boxW, boxH, boxAngle] = shrinkBox(index, state.time, true);
  const inset = { x: (boxX + boxW / 2) / width, y: (boxY + boxH / 2) / height, angle: boxAngle };
  const angle = layer === 'inset' ? inset.angle : state.angles.get(anchorKey(index)) || 0;
  const centerX = bounds.left + bounds.width * (layer === 'inset' ? inset.x : .5);
  const centerY = bounds.top + bounds.height * (layer === 'inset' ? inset.y : .5);
  editDrag = { id: event.pointerId, index, layer, tool, bounds, inset, angle, centerX, centerY,
    x: event.clientX, y: event.clientY, background: anchor(index),
    size: layer === 'inset' ? insetScale(index) : incomingZoom(index) };
  layerEditor.setPointerCapture(event.pointerId);
  event.preventDefault();
});
layerEditor.addEventListener('pointermove', event => {
  if (!editDrag || editDrag.id !== event.pointerId || editDrag.index !== state.edit) return;
  const d = editDrag;
  const key = anchorKey(d.index);
  const inset = d.layer === 'inset';
  const dx = (event.clientX - d.x) / d.bounds.width;
  const dy = (event.clientY - d.y) / d.bounds.height;
  if (d.tool === 'rotate') {
    const start = Math.atan2(d.y - d.centerY, d.x - d.centerX);
    const current = Math.atan2(event.clientY - d.centerY, event.clientX - d.centerX);
    const turn = Math.atan2(Math.sin(current - start), Math.cos(current - start));
    const angle = clamp(d.angle + turn, -Math.PI / 3, Math.PI / 3);
    if (inset) state.insetTransforms.set(key, Object.assign({}, d.inset, { angle }));
    else state.angles.set(key, angle);
  } else if (d.tool !== 'move') {
    const original = Math.hypot(d.x - d.centerX, d.y - d.centerY);
    const distance = Math.hypot(event.clientX - d.centerX, event.clientY - d.centerY);
    const size = d.size * distance / Math.max(10, original);
    if (inset) state.sizes.set(key, clamp(size, .08, .55));
    else state.zooms.set(key, clamp(size, 1, 2.25));
  } else if (inset) {
    const pad = d.size / 2;
    state.insetTransforms.set(key, Object.assign({}, d.inset, {
      x: clamp(d.inset.x + dx, pad, 1 - pad), y: clamp(d.inset.y + dy, pad, 1 - pad)
    }));
  } else {
    state.anchors.set(key, [clamp(d.background[0] + dx * 3, 0, 1), clamp(d.background[1] + dy * 3, 0, 1)]);
  }
  disposeResult();
  draw();
});
layerEditor.addEventListener('lostpointercapture', () => { editDrag = null; });

layerEditor.addEventListener('click', event => {
  if (event.detail !== 0 || state.edit < 0) return;
  if (event.target === byId('nextLayer')) state.layer = 'next';
  if (event.target === byId('insetLayer')) state.layer = 'inset';
  draw();
});
transformBox.addEventListener('keydown', event => {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) || state.edit < 0) return;
  const control = event.target.closest('[data-tool]');
  if (!control) return;
  event.preventDefault();
  const step = ['ArrowUp', 'ArrowRight'].includes(event.key) ? 1 : -1;
  const index = state.edit;
  const key = anchorKey(index);
  const inset = state.layer === 'inset';
  if (control.dataset.tool === 'rotate') {
    const angle = clamp(((inset ? insetTransform(index).angle : state.angles.get(key)) || 0) + step * .035,
      -Math.PI / 3, Math.PI / 3);
    if (inset) state.insetTransforms.set(key, Object.assign({}, insetTransform(index), { angle }));
    else state.angles.set(key, angle);
  } else if (inset) state.sizes.set(key, clamp(insetScale(index) + step * .02, .08, .55));
  else state.zooms.set(key, clamp(incomingZoom(index) + step * .05, 1, 2.25));
  disposeResult();
  draw();
});
byId('resetCut').addEventListener('click', () => {
  if (state.edit < 0) return;
  const key = anchorKey(state.edit);
  [state.anchors, state.sizes, state.zooms, state.angles, state.insetTransforms].forEach(map => map.delete(key));
  disposeResult();
  draw();
});

const photoStrip = byId('photos');
let photoDrag = null;
let skipPhotoClick = false;

photoStrip.addEventListener('pointerdown', event => {
  const cell = event.target.closest('[data-photo-index]');
  if (!cell || event.button !== 0 || state.job === 'loading' || state.job === 'export') return;
  const index = Number(cell.dataset.photoIndex);
  photoDrag = { id: event.pointerId, index, target: index, x: event.clientX,
    touch: event.pointerType === 'touch', start: performance.now(), scroll: photoStrip.scrollLeft, mode: '', cell };
  skipPhotoClick = false;
});
photoStrip.addEventListener('pointermove', event => {
  if (!photoDrag || event.pointerId !== photoDrag.id) return;
  const d = photoDrag;
  const dx = event.clientX - d.x;
  if (!d.mode && Math.abs(dx) < 7) return;
  if (!d.mode) {
    d.mode = d.touch && performance.now() - d.start < 180 ? 'scroll' : 'sort';
    photoStrip.setPointerCapture(event.pointerId);
    if (d.mode === 'sort') d.cell.classList.add('is-dragged');
  }
  if (d.mode === 'scroll') {
    photoStrip.scrollLeft = d.scroll - dx;
    return;
  }
  const bounds = photoStrip.getBoundingClientRect();
  if (event.clientX > bounds.right - 22) photoStrip.scrollLeft += 18;
  else if (event.clientX < bounds.left + 22) photoStrip.scrollLeft -= 18;
  const cells = Array.from(photoStrip.querySelectorAll('[data-photo-index]'));
  const closest = cells.reduce((best, cell) => {
    const rect = cell.getBoundingClientRect();
    const distance = Math.abs(event.clientX - rect.left - rect.width / 2);
    return distance < best.distance ? { index: Number(cell.dataset.photoIndex), distance } : best;
  }, { index: d.index, distance: Infinity });
  d.target = closest.index;
  cells.forEach(cell => cell.classList.toggle('drop-target', Number(cell.dataset.photoIndex) === d.target));
});
function releasePhoto(event) {
  if (!photoDrag || event.pointerId !== photoDrag.id) return;
  const d = photoDrag;
  photoDrag = null;
  skipPhotoClick = Boolean(d.mode);
  d.cell.classList.remove('is-dragged');
  photoStrip.querySelectorAll('.drop-target').forEach(cell => cell.classList.remove('drop-target'));
  if (d.mode === 'sort' && d.target !== d.index && event.type === 'pointerup') switchPhoto(d.index, d.target);
}
photoStrip.addEventListener('pointerup', releasePhoto);
photoStrip.addEventListener('pointercancel', releasePhoto);

const ratios = byId('ratio');
const ratioOptions = byId('ratioOptions');
ratioOptions.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
  stopPlay();
  const ratio = button.dataset.ratio;
  width = canvas.width = Number(button.dataset.width);
  height = canvas.height = Number(button.dataset.height);
  canvas.setAttribute('aria-label', ratio + ' 视频画面');
  document.querySelector('.frame').dataset.ratio = ratio;
  byId('ratioValue').textContent = ratio;
  byId('resolution').textContent = width + ' × ' + height;
  byId('ratioSummary').setAttribute('aria-label', '画面比例，当前 ' + ratio);
  ratioOptions.querySelectorAll('button').forEach(option => {
    option.setAttribute('aria-pressed', String(option === button));
  });
  ratios.open = false;
  byId('ratioSummary').focus();
  disposeResult();
  renderControls();
}));
byId('ratioSummary').addEventListener('click', event => {
  if (ratioOptions.disabled) event.preventDefault();
});
document.addEventListener('click', event => {
  if (ratios.open && !ratios.contains(event.target)) ratios.open = false;
});
ratios.addEventListener('keydown', event => {
  if (ratios.open && event.key === 'Escape') {
    ratios.open = false;
    byId('ratioSummary').focus();
  }
});

const Audio = window.AudioContext || window.webkitAudioContext;
async function openAudio() {
  if (!Audio) throw new Error('当前设备无法生成节拍音频。');
  if (!state.audio) state.audio = new Audio();
  await state.audio.resume();
  return state.audio;
}

function scheduleBeat(audio, bus, time, strong) {
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.type = strong ? 'sine' : 'triangle';
  tone.frequency.setValueAtTime(strong ? 132 : 460, time);
  tone.frequency.exponentialRampToValueAtTime(strong ? 47 : 180, time + .075);
  gain.gain.setValueAtTime(.001, time);
  gain.gain.linearRampToValueAtTime(strong ? .65 : .18, time + .006);
  gain.gain.exponentialRampToValueAtTime(.001, time + .14);
  tone.connect(gain);
  gain.connect(bus);
  tone.addEventListener('ended', () => { tone.disconnect(); gain.disconnect(); }, { once: true });
  tone.start(time);
  tone.stop(time + .15);
}

function scheduleTrack(audio, bus, start, offset) {
  if (state.music) {
    if (!state.music.buffer) return null;
    const source = audio.createBufferSource();
    source.buffer = state.music.buffer;
    source.connect(bus);
    source.addEventListener('ended', () => source.disconnect(), { once: true });
    const plan = drums();
    if (plan) {
      source.loop = Boolean(plan.loop);
      if (plan.loop) {
        source.loopStart = plan.start;
        source.loopEnd = plan.start + plan.loop;
      }
      const position = plan.start + (plan.loop ? offset % plan.loop : offset);
      source.start(start, position, total() - offset);
      return source;
    }
    const beats = state.music.beats;
    source.loop = true;
    source.loopStart = beats[0];
    source.loopEnd = beats[beats.length - 1];
    const loopDuration = source.loopEnd - source.loopStart;
    const originalTime = musicStart() + offset;
    const sourceTime = originalTime < source.loopEnd
      ? originalTime : source.loopStart + (originalTime - source.loopStart) % loopDuration;
    source.start(start, sourceTime);
    source.stop(start + total() - offset);
    return source;
  }
  const accent = cutBeat(0) % state.beatsPerPhoto;
  for (let i = Math.ceil(offset / beat()); i < state.photos.length * state.beatsPerPhoto; i++) {
    scheduleBeat(audio, bus, start + i * beat() - offset, i % state.beatsPerPhoto === accent);
  }
  return null;
}

let previewSource = null;
let previewGain = null;
let previewVersion = 0;

function stopPlay() {
  previewVersion++;
  if (state.job !== 'play') return;
  cancelAnimationFrame(state.animation);
  if (previewGain) previewGain.disconnect();
  previewGain = null;
  if (previewSource) previewSource.stop();
  previewSource = null;
  state.job = '';
}

async function togglePreview() {
  if (state.job === 'play') {
    stopPlay();
    renderControls();
    return;
  }
  if (state.job || !canPreview()) return;
  const startTime = state.edit >= 0 ? startOf(state.edit) : state.time;
  const offset = startTime > total() - .04 ? 0 : startTime;
  const version = ++previewVersion;
  let audio;
  if (Audio) {
    try { audio = await openAudio(); }
    catch (error) { status('当前设备只能静音预览。'); }
  }
  if (version !== previewVersion || state.job) return;
  state.edit = -1;
  state.job = 'play';
  const start = performance.now();
  const audioStart = audio ? audio.currentTime + .025 : 0;
  if (audio) {
    previewGain = audio.createGain();
    previewGain.gain.value = state.muted ? 0 : .75;
    previewGain.connect(audio.destination);
    previewSource = scheduleTrack(audio, previewGain, audioStart, offset);
  }
  renderControls();
  function advance(now) {
    const elapsed = audio ? Math.max(0, audio.currentTime - audioStart) : (now - start) / 1000;
    state.time = Math.min(total(), offset + elapsed);
    if (state.time >= total()) {
      stopPlay();
      renderControls();
      return;
    }
    try {
      draw();
      refreshTime();
    } catch (error) {
      stopPlay();
      renderControls();
      status('预览中断，请重试。');
      console.error(error);
      return;
    }
    state.animation = requestAnimationFrame(advance);
  }
  state.animation = requestAnimationFrame(advance);
}

byId('bigplay').addEventListener('click', togglePreview);
byId('playButton').addEventListener('click', togglePreview);
byId('mute').addEventListener('click', () => {
  state.muted = !state.muted;
  byId('mute').setAttribute('aria-pressed', String(state.muted));
  byId('mute').setAttribute('aria-label', state.muted ? '打开预览声音' : '关闭预览声音');
  byId('mute').innerHTML = icon(state.muted ? 'muteIcon' : 'sound');
  if (previewGain) previewGain.gain.value = state.muted ? 0 : .75;
});

function record(stream, audio, bus) {
  const recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 4600000, audioBitsPerSecond: 96000 });
  const chunks = [];
  const duration = total();
  return new Promise((resolve, reject) => {
    let frame;
    let interrupted = false;
    let previousProgress = -1;
    function onVisibility() {
      if (!document.hidden || recorder.state === 'inactive') return;
      interrupted = true;
      recorder.stop();
    }
    function cleanup() {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    }
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener('error', () => {
      cleanup();
      reject(new Error('设备无法编码这段视频。'));
    });
    recorder.addEventListener('stop', () => {
      cleanup();
      if (interrupted) reject(new Error('生成已中断。请留在页面重新生成。'));
      else if (!chunks.length) reject(new Error('生成的视频为空，请重试。'));
      else resolve(new Blob(chunks, { type: extension === 'mp4' ? 'video/mp4' : 'video/webm' }));
    });
    const start = audio.currentTime + .035;
    recorder.start();
    const source = bus ? scheduleTrack(audio, bus, start, 0) : null;
    recorder.addEventListener('stop', () => { if (source) source.stop(); }, { once: true });
    document.addEventListener('visibilitychange', onVisibility);
    function advance() {
      const elapsed = Math.max(0, audio.currentTime - start);
      state.time = Math.min(elapsed, duration - .001);
      draw();
      refreshTime();
      const progress = Math.min(100, Math.floor(elapsed / duration * 100));
      if (progress !== previousProgress) {
        byId('export').querySelector('span').textContent = '正在生成 ' + progress + '%';
        previousProgress = progress;
      }
      if (elapsed >= duration) recorder.stop();
      else frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
  });
}

byId('export').addEventListener('click', async () => {
  if (!format || state.photos.length < 2 || (state.job && state.job !== 'play')) return;
  stopPlay();
  disposeResult();
  state.job = 'export';
  state.edit = -1;
  state.time = 0;
  renderControls();
  status('生成中，请保持页面打开。');
  let stream;
  let audioOut;
  let message;
  const silent = byId('silentExport').checked || Boolean(state.music && !state.music.buffer);
  try {
    const audio = await openAudio();
    stream = canvas.captureStream(30);
    if (!silent) {
      audioOut = audio.createMediaStreamDestination();
      audioOut.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    }
    state.result = await record(stream, audio, audioOut);
    byId('result').hidden = false;
    if (web) {
      state.resultUrl = URL.createObjectURL(state.result);
      byId('rendered').src = state.resultUrl;
      byId('rendered').hidden = false;
    }
    message = '已生成 ' + extension.toUpperCase() + '，点击下方按钮保存。';
    if (silent && state.music && referenceTracks[state.music.sample] && total() <= drums().loop) {
      message += ' 发布时选用 ' + sampleTitle(state.music.sample) + '，并对齐同一段音乐。';
    }
    if (hasDemo()) message += ' 本地示例使用 Lars Tunbjörk 作品，公开使用需另行确认授权。';
  } catch (error) {
    message = error.message || '生成失败，请重试。';
  } finally {
    if (stream) stream.getTracks().forEach(track => track.stop());
    if (audioOut) audioOut.disconnect();
    state.job = '';
    state.time = 0;
    renderControls();
    status(message);
  }
});

function readData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', reject, { once: true });
    reader.readAsDataURL(blob);
  });
}

async function saveNative(blob) {
  const sdk = window.xhs;
  let options = sdk.launchOptions;
  if ((!options || !options.miniToolEnv) && typeof native.getLaunchOptions === 'function') {
    options = await native.getLaunchOptions();
  }
  const build = options && options.miniToolEnv && options.miniToolEnv.buildVersion;
  if (!/^\d{7,}$/.test(String(build)) || Math.floor(Number(build) / 1000) < 9560 ||
      typeof native.writeTempFile !== 'function' || typeof native.saveMediaToPhotosAlbum !== 'function') {
    throw new Error('当前小红书版本无法保存视频，请更新 App 后再试。');
  }
  const { filePath } = await native.writeTempFile({ data: await readData(blob) });
  const { results } = await native.saveMediaToPhotosAlbum({ items: [{ type: 'video', filePath }] });
  if (!results || !results[0] || results[0].errCode !== 0) {
    throw new Error('相册保存失败，请检查相册权限后重试。');
  }
}

byId('save').addEventListener('click', async () => {
  if (!state.result) return;
  if (web) {
    web.saveVideo(state.resultUrl, extension);
    return;
  }
  if (!native) {
    status('请在小红书打开离线版来保存视频。');
    return;
  }
  const button = byId('save');
  button.disabled = true;
  try {
    await saveNative(state.result);
    status('视频已保存到相册。');
  } catch (error) {
    status(error.message || error.errMsg || '相册保存失败，请重试。');
  } finally {
    button.disabled = false;
  }
});

const musicStatus = byId('musicStatus');
const musicGuide = web ? '支持可读取的音频直链和已收录歌曲的分享链接。' :
  '选择一首示例音频，或调整下方的手动节拍。';

async function importMusic(read, label, options = {}) {
  if (state.job && state.job !== 'play') return;
  stopPlay();
  state.job = 'loading';
  renderControls();
  musicStatus.textContent = '正在读取并识别节拍…';
  let message;
  let loaded = false;
  try {
    if (!Audio) throw new Error('当前环境不支持分析音频。');
    // Create the context in the user gesture. Analysis does not require playback.
    if (!state.audio) state.audio = new Audio();
    if (options.playFromStart) state.audio.resume().catch(() => {});
    const bytes = await read();
    let buffer;
    try {
      buffer = await new Promise((resolve, reject) => state.audio.decodeAudioData(bytes, resolve, reject));
    } catch (error) {
      throw new Error('这段音频无法解码，请试试 MP3、M4A 或 WAV。');
    }
    let analyzed;
    if (options.targets) analyzed = { buffer };
    else analyzed = window.beatMusic.estimate(buffer);
    if (options.percussion) {
      analyzed.drums = window.beatMusic.drumEdit(analyzed, options.targets, options.singleBass, Boolean(options.sample));
      message = label + ' · 中频鼓点切图，低鼓收小图';
    } else {
      analyzed.beats = analyzed.beats.slice(1, -1);
      analyzed.hits = analyzed.hits.slice(1, -1);
      message = label + ' · 约 ' + analyzed.bpm + ' BPM · 大转场对齐重拍';
    }
    state.music = Object.assign(analyzed, options);
    state.time = 0;
    state.job = '';
    changed();
    loaded = true;
  } catch (error) {
    message = error.message || '音乐解析失败。';
    if (state.music) message += ' 继续使用上一次的音乐。';
    state.job = '';
    renderControls();
  }
  musicStatus.textContent = message;
  if (loaded && options.playFromStart) await togglePreview();
}

const shortSampleCues = Array.from({ length: 15 }, (_, index) => .78 + index * .96);
const referenceTracks = {
  sampleSangLien: {
    title: 'Sang Lien · DJ Cam', file: 'DJ Cam - Sang Lien - 15s.m4a', targets: shortSampleCues
  },
  sampleUnderground: {
    title: 'Underground Vibes · DJ Cam', file: 'DJ Cam - Underground Vibes - 15s.m4a',
    targets: shortSampleCues, singleBass: true
  },
  sampleSelector: { title: 'Come On My Selector', file: 'Squarepusher - Come On My Selector - 15s.m4a' }
};
const sampleTracks = window.publicPreviewTracks || (window.bundledSamples === false ? {} : referenceTracks);
const defaultSample = window.publicPreviewTracks ? Object.keys(sampleTracks)[0] : 'sampleSangLien';

function sampleTitle(id) {
  return (sampleTracks[id] || referenceTracks[id]).title;
}

function loadSample(id, playFromStart) {
  if (playFromStart && state.music && state.music.sample === id) {
    stopPlay();
    state.time = 0;
    state.edit = -1;
    return togglePreview();
  }
  const track = sampleTracks[id];
  return importMusic(async () => {
    const response = await fetch('./audio-samples/' + encodeURIComponent(track.file));
    if (!response.ok) throw new Error('示例音频加载失败，请重试。');
    return response.arrayBuffer();
  }, track.title, {
    sample: id, percussion: true, targets: track.targets, singleBass: track.singleBass, playFromStart
  });
}
Object.keys(sampleTracks).forEach(id => {
  byId(id).addEventListener('click', () => loadSample(id, true));
});

byId('pickMusic').addEventListener('click', () => byId('musicFile').click());
byId('musicFile').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) importMusic(() => window.beatMusic.arrayFromBlob(file), file.name, { percussion: true });
});
function parseUrl() {
  if (!web) return;
  const value = byId('musicUrl').value.trim();
  if (!value) {
    musicStatus.textContent = '先粘贴音频链接，再解析节拍。';
    byId('musicUrl').focus();
    return;
  }
  try {
    const link = web.resolveLink(value);
    if (link.sample) {
      if (sampleTracks[link.sample]) return loadSample(link.sample, true);
      const plan = window.sharedBeatTracks && window.sharedBeatTracks[link.sample];
      if (!plan) throw new Error('这首歌的节拍尚未收录，请选择本地音频。');
      state.music = { sample: link.sample, drums: plan };
      state.time = 0;
      changed();
      musicStatus.textContent = sampleTitle(link.sample) + ' · 已载入片段节拍。导入同一版音频可有声预览。';
      return;
    }
    return importMusic(() => web.directAudio(link.url), '链接音乐', { percussion: true });
  } catch (error) {
    musicStatus.textContent = error.message;
  }
}
byId('parseMusic').addEventListener('click', parseUrl);
byId('musicUrl').addEventListener('keydown', event => {
  if (event.key === 'Enter') parseUrl();
});
byId('clearMusic').addEventListener('click', useManualRhythm);
musicStatus.textContent = musicGuide;
byId('sampleTracks').hidden = !Object.keys(sampleTracks).length;
if (!web) {
  byId('musicLink').hidden = true;
  byId('pickMusic').hidden = true;
}

const credits = byId('credits');
const details = document.createElement('details');
const summary = document.createElement('summary');
summary.textContent = '示例照片出处';
details.append(summary);
const paragraph = document.createElement('p');
paragraph.textContent = '© Lars Tunbjörk。15 张照片来自摄影师基金会的《Kontor / Office》和《Home》系列，用于本地效果预览。';
details.append(paragraph);
['Kontor', 'Home'].forEach((series, index) => {
  const source = document.createElement('a');
  source.textContent = series;
  if (web) source.href = web.photoCredit(series);
  if (index) details.append(' · ');
  details.append(source);
});
credits.append(details);

byId('format').textContent = format ? extension.toUpperCase() : '仅预览';
demo().then(() => {
  if (sampleTracks[defaultSample]) return loadSample(defaultSample, false);
}).then(() => {
  if (!format && !byId('status').textContent) {
    status('当前环境不支持视频编码，仍可添加照片及预览转场。');
  }
});
