// ===== NAVEGACIÓN DE PESTAÑAS =====
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'text-tab') renderText();
  });
});

// ===== VARIABLES PRINCIPALES (VECTOR) =====
const mainCanvas = document.getElementById('mainCanvas');
const ctx = mainCanvas.getContext('2d', { willReadFrequently: true });
const svgPreview = document.getElementById('svgPreview');
const stage = document.getElementById('stage');
const viewport = document.getElementById('viewport');

let originalImage = null;
let currentSvgString = '';
let eyedropperActive = false;

// Zoom y paneo
let scale = 1;
let panX = 0;
let panY = 0;
let lastDist = null;
let isDragging = false;
let dragStart = { x: 0, y: 0 };

function updateTransform() {
  stage.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  document.getElementById('zoomLevel').textContent = `${Math.round(scale * 100)}%`;
}

document.getElementById('zoomInBtn').onclick = () => { scale = Math.min(scale + 0.25, 8); updateTransform(); };
document.getElementById('zoomOutBtn').onclick = () => { scale = Math.max(scale - 0.25, 0.2); updateTransform(); };
document.getElementById('zoomResetBtn').onclick = () => { scale = 1; panX = 0; panY = 0; updateTransform(); };

// Rueda del ratón para zoom
viewport.addEventListener('wheel', e => {
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.15 : -0.15;
  scale = Math.max(0.2, Math.min(8, scale + delta));
  updateTransform();
}, { passive: false });

// Gestos táctiles (pinch zoom + arrastre)
viewport.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    lastDist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
  } else if (e.touches.length === 1 && !eyedropperActive) {
    isDragging = true;
    dragStart = { x: e.touches[0].clientX - panX, y: e.touches[0].clientY - panY };
  }
});

viewport.addEventListener('touchmove', e => {
  if (e.touches.length === 2 && lastDist) {
    e.preventDefault();
    const dist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    scale = Math.max(0.2, Math.min(8, scale * (dist / lastDist)));
    lastDist = dist;
    updateTransform();
  } else if (e.touches.length === 1 && isDragging && !eyedropperActive) {
    panX = e.touches[0].clientX - dragStart.x;
    panY = e.touches[0].clientY - dragStart.y;
    updateTransform();
  }
}, { passive: false });

viewport.addEventListener('touchend', () => { lastDist = null; isDragging = false; });

// ===== CARGA DE IMAGEN =====
document.getElementById('imageInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      originalImage = img;
      drawOriginal();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

function drawOriginal() {
  if (!originalImage) return;
  const maxDim = 1000;
  let w = originalImage.width;
  let h = originalImage.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }
  mainCanvas.width = w;
  mainCanvas.height = h;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(originalImage, 0, 0, w, h);
  svgPreview.classList.add('hidden');
  mainCanvas.style.opacity = '1';
  currentSvgString = '';
  scale = 1; panX = 0; panY = 0;
  updateTransform();
}

document.getElementById('resetImgBtn').onclick = drawOriginal;

// Sliders etiquetas
document.getElementById('colorTolerance').oninput = e => document.getElementById('tolVal').textContent = e.target.value;
document.getElementById('halftoneSize').oninput = e => document.getElementById('dotVal').textContent = e.target.value;
document.getElementById('vecColors').oninput = e => document.getElementById('vecColorsVal').textContent = e.target.value;

// ===== ELIMINAR COLOR ESPECÍFICO =====
function removeTargetColor(tr, tg, tb, tolerance) {
  const imgData = ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - tr, d[i + 1] - tg, d[i + 2] - tb);
    if (dist <= tolerance) d[i + 3] = 0;
  }
  ctx.putImageData(imgData, 0, 0);
}

// Quitar fondo predominante (muestrea esquinas)
document.getElementById('removeBgAutoBtn').onclick = () => {
  if (!mainCanvas.width) return;
  const tol = Number(document.getElementById('colorTolerance').value);
  const corners = [
    ctx.getImageData(0, 0, 1, 1).data,
    ctx.getImageData(mainCanvas.width - 1, 0, 1, 1).data,
    ctx.getImageData(0, mainCanvas.height - 1, 1, 1).data,
    ctx.getImageData(mainCanvas.width - 1, mainCanvas.height - 1, 1, 1).data
  ];
  const avgR = Math.round(corners.reduce((a, c) => a + c[0], 0) / 4);
  const avgG = Math.round(corners.reduce((a, c) => a + c[1], 0) / 4);
  const avgB = Math.round(corners.reduce((a, c) => a + c[2], 0) / 4);
  removeTargetColor(avgR, avgG, avgB, tol);
};

// Cuentagotas para borrar cualquier color
const eyeBtn = document.getElementById('eyedropperBtn');
eyeBtn.onclick = () => {
  eyedropperActive = !eyedropperActive;
  eyeBtn.classList.toggle('active-mode', eyedropperActive);
  document.getElementById('modeHint').textContent = eyedropperActive
    ? 'Modo Cuentagotas: Haz clic en el color que deseas borrar'
    : 'Modo: Vista / Zoom con gestos o rueda';
};

mainCanvas.addEventListener('click', e => {
  if (!eyedropperActive || !mainCanvas.width) return;
  const rect = mainCanvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * mainCanvas.width);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * mainCanvas.height);
  const px = ctx.getImageData(x, y, 1, 1).data;
  const tol = Number(document.getElementById('colorTolerance').value);
  removeTargetColor(px[0], px[1], px[2], tol);
});

// Endurecer bordes semitransparentes (para DTF)
document.getElementById('cleanAlphaBtn').onclick = () => {
  if (!mainCanvas.width) return;
  const imgData = ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3] > 128 ? 255 : 0;
  }
  ctx.putImageData(imgData, 0, 0);
};

// ===== SEMITONOS (HALFTONE) =====
document.getElementById('applyHalftoneBtn').onclick = () => {
  if (!mainCanvas.width) return;
  const size = Number(document.getElementById('halftoneSize').value);
  const w = mainCanvas.width;
  const h = mainCanvas.height;
  const src = ctx.getImageData(0, 0, w, h).data;

  ctx.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      const idx = (y * w + x) * 4;
      const r = src[idx], g = src[idx + 1], b = src[idx + 2], a = src[idx + 3];
      if (a < 20) continue;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const radius = (size / 2) * (1 - lum * 0.85);
      if (radius > 0.6) {
        ctx.fillStyle = `rgba(${r},${g},${b},1)`;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
};

// ===== VECTORIZACIÓN =====
document.getElementById('vectorizeBtn').onclick = () => {
  if (!mainCanvas.width || typeof ImageTracer === 'undefined') return;
  const numColors = Number(document.getElementById('vecColors').value);
  const imgData = ctx.getImageData(0, 0, mainCanvas.width, mainCanvas.height);
  const svgStr = ImageTracer.imagedataToSVG(imgData, {
    numberofcolors: numColors,
    ltres: 1,
    qtres: 1,
    pathomit: 8
  });
  currentSvgString = svgStr;
  svgPreview.innerHTML = svgStr;
  svgPreview.classList.remove('hidden');
  mainCanvas.style.opacity = '0';
};

// ===== DESCARGAS (IMAGEN / VECTOR) =====
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById('dlPngBtn').onclick = () => {
  if (!mainCanvas.width) return;
  mainCanvas.toBlob(blob => downloadBlob(blob, 'naldo-grafic-design.png'), 'image/png');
};

document.getElementById('dlSvgBtn').onclick = () => {
  if (!currentSvgString) return alert('Primero presiona "Vectorizar Imagen".');
  downloadBlob(new Blob([currentSvgString], { type: 'image/svg+xml' }), 'naldo-grafic-vector.svg');
};

document.getElementById('dlCdrBtn').onclick = () => {
  if (!currentSvgString) return alert('Primero presiona "Vectorizar Imagen".');
  downloadBlob(new Blob([currentSvgString], { type: 'image/svg+xml' }), 'naldo-grafic-coreldraw.svg');
};

// ===== CREADOR DE TEXTOS CON EFECTOS =====
const textCanvas = document.getElementById('textCanvas');
const tctx = textCanvas.getContext('2d');

const effectSelect = document.getElementById('effectSelect');
effectSelect.addEventListener('change', () => {
  document.getElementById('solidColorGroup').style.display = effectSelect.value === 'solid' ? 'flex' : 'none';
  renderText();
});

['textInput', 'fontSelect', 'fontSize', 'solidColor', 'strokeWidth', 'strokeColor', 'shadowToggle'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderText);
});

function renderText() {
  const text = document.getElementById('textInput').value || 'NALDO';
  const font = document.getElementById('fontSelect').value;
  const size = Number(document.getElementById('fontSize').value);
  const effect = effectSelect.value;
  const strokeW = Number(document.getElementById('strokeWidth').value);
  const strokeC = document.getElementById('strokeColor').value;
  const hasShadow = document.getElementById('shadowToggle').checked;

  document.getElementById('fontSizeVal').textContent = size;
  document.getElementById('strokeVal').textContent = strokeW;

  tctx.clearRect(0, 0, textCanvas.width, textCanvas.height);
  tctx.font = `900 ${size}px "${font}", sans-serif`;
  tctx.textAlign = 'center';
  tctx.textBaseline = 'middle';
  const cx = textCanvas.width / 2;
  const cy = textCanvas.height / 2;

  // Relleno metálico / especial
  let fillStyle;
  const grad = tctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2);
  if (effect === 'gold') {
    grad.addColorStop(0, '#fff2a6');
    grad.addColorStop(0.25, '#f6d365');
    grad.addColorStop(0.5, '#b8860b');
    grad.addColorStop(0.75, '#ffd700');
    grad.addColorStop(1, '#8a5a00');
    fillStyle = grad;
  } else if (effect === 'chrome') {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#8fa3b0');
    grad.addColorStop(0.5, '#1e272e');
    grad.addColorStop(0.65, '#d2dae2');
    grad.addColorStop(1, '#485460');
    fillStyle = grad;
  } else if (effect === 'silver') {
    grad.addColorStop(0, '#f5f6fa');
    grad.addColorStop(0.5, '#b2bec3');
    grad.addColorStop(1, '#636e72');
    fillStyle = grad;
  } else if (effect === 'copper') {
    grad.addColorStop(0, '#ffd2a6');
    grad.addColorStop(0.5, '#b87333');
    grad.addColorStop(1, '#5c2c0c');
    fillStyle = grad;
  } else if (effect === 'fire') {
    grad.addColorStop(0, '#fff200');
    grad.addColorStop(0.5, '#ff6b00');
    grad.addColorStop(1, '#c0392b');
    fillStyle = grad;
  } else if (effect === 'neon') {
    fillStyle = '#00f2ff';
    tctx.shadowColor = '#0088ff';
    tctx.shadowBlur = 28;
  } else {
    fillStyle = document.getElementById('solidColor').value;
  }

  // Sombra 3D
  if (hasShadow && effect !== 'neon') {
    tctx.shadowColor = 'rgba(0,0,0,0.75)';
    tctx.shadowBlur = 8;
    tctx.shadowOffsetX = 6;
    tctx.shadowOffsetY = 8;
  }

  const lines = text.split('\n');
  const lineHeight = size * 1.1;
  const startY = cy - ((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, i) => {
    const y = startY + i * lineHeight;
    if (strokeW > 0) {
      tctx.lineWidth = strokeW;
      tctx.strokeStyle = strokeC;
      tctx.lineJoin = 'round';
      tctx.strokeText(line, cx, y);
    }
    tctx.fillStyle = fillStyle;
    tctx.fillText(line, cx, y);
  });
  tctx.shadowBlur = 0; tctx.shadowOffsetX = 0; tctx.shadowOffsetY = 0;
}

document.getElementById('dlTextPngBtn').onclick = () => {
  textCanvas.toBlob(blob => downloadBlob(blob, 'naldo-grafic-texto.png'), 'image/png');
};

document.getElementById('dlTextSvgBtn').onclick = () => {
  const text = document.getElementById('textInput').value || 'NALDO';
  const font = document.getElementById('fontSelect').value;
  const size = document.getElementById('fontSize').value;
  const strokeW = document.getElementById('strokeWidth').value;
  const strokeC = document.getElementById('strokeColor').value;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="500">
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle"
      font-family="${font}, sans-serif" font-weight="900" font-size="${size}"
      fill="#f6d365" stroke="${strokeC}" stroke-width="${strokeW}">${text.replace(/</g, '&lt;')}</text>
  </svg>`;
  downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'naldo-grafic-texto.svg');
};

renderText();
