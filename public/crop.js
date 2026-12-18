import { $, modal, ib, button, footer } from './core.js'

// Reconhece os bytes da foto, independentemente da extensão que o celular enviou.
async function raster(file) {
  if (!file?.size || file.size > 25 * 1024 ** 2)
    throw new Error('Escolha uma foto de até 25 MB.')
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer())
  const tag = start => String.fromCharCode(...head.slice(start, start + 4))
  const signature = (...bytes) => bytes.every((b, i) => head[i] === b)
  let mime
  if (signature(255, 216, 255)) mime = 'image/jpeg'
  else if (signature(137, 80, 78, 71, 13, 10, 26, 10)) mime = 'image/png'
  else if (tag(0) === 'RIFF' && tag(8) === 'WEBP') mime = 'image/webp'
  else if (tag(4) === 'ftyp') {
    if (['avif','avis'].includes(tag(8))) mime = 'image/avif'
    if (['heic','heix','hevc','hevx'].includes(tag(8))) mime = 'image/heic'
    if (['mif1','msf1'].includes(tag(8))) mime = 'image/heif'
  }
  if (!mime || /svg/i.test(file.type)) throw new Error('Use uma foto em JPG, PNG ou WebP.')
  return file.slice(0, file.size, mime)
}

async function decode(file) {
  const blob = await raster(file)
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob, { imageOrientation:'from-image' }) }
    catch { /* Alguns celulares só reconhecem a foto pelo decodificador de <img>. */ }
  }
  try {
    const image = new Image()
    image.src = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    await image.decode()
    return image
  } catch {
    throw new Error('O navegador não conseguiu abrir a foto. Tente uma versão em JPG ou PNG.')
  }
}

const clamp = (n, low, high) => Math.max(low, Math.min(n, high))
let request = 0

export async function openCrop(file) {
  const id = ++request
  const dialog = $('#modal')
  const origin = dialog.querySelector('.modal-content')
  const image = await decode(file)
  if (id !== request || !dialog.open || !origin?.isConnected) {
    image.close?.()
    return
  }
  const { width, height } = image
  if (!width || !height || width * height > 80_000_000) {
    image.close?.()
    throw new Error('Escolha uma foto de até 80 megapixels.')
  }
  modal('Ajustar foto', `
    <p id="cropHint">Arraste para posicionar a foto. Para ampliar, use dois dedos ou o controle abaixo.</p>
    <canvas id="cropCanvas" width="400" height="400" tabindex="0"
      aria-label="Prévia da foto. Use as setas para mover." aria-describedby="cropHint"></canvas>
    <div class="crop-zoom">
      ${ib('cropOut', 'Diminuir zoom', 'minus')}
      <input id="cropZoom" type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom da foto">
      ${ib('cropIn', 'Aumentar zoom', 'plus')}
    </div>
    <div class="crop-tools">
      ${button('cropTurn', 'Girar', 'rotate-ccw', 'text')}
      ${button('cropReset', 'Redefinir', 'refresh-ccw', 'text')}
    </div>
    ${footer(button('profile', 'Voltar', '', 'outline') + button('savePhoto', 'Salvar foto', 'check'))}
  `, 'photo-crop')
  const canvas = $('#cropCanvas')
  const range = $('#cropZoom')
  const ctx = canvas.getContext('2d', { alpha:false })
  const events = new AbortController()
  const on = (target, event, handler) => target.addEventListener(event, handler, { signal:events.signal })
  const pointers = new Map()
  let x = width / 2, y = height / 2, zoom = 1, turns = 0
  const side = () => Math.min(width, height) / zoom

  // O centro sempre fica a pelo menos meio recorte de cada borda.
  function draw() {
    const size = side(), half = size / 2, out = canvas.width
    x = clamp(x, half, width - half)
    y = clamp(y, half, height - half)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, out, out)
    ctx.save()
    ctx.translate(out / 2, out / 2)
    // Também o JPEG enviado contém apenas o que se vê no círculo.
    ctx.beginPath()
    ctx.arc(0, 0, out / 2, 0, 2 * Math.PI)
    ctx.clip()
    ctx.rotate(-turns * Math.PI / 2)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, x - half, y - half, size, size, -out / 2, -out / 2, out, out)
    ctx.restore()
    range.value = zoom
    range.setAttribute('aria-valuetext', Math.round(zoom * 100) + '%')
  }

  // Mantém o mesmo ponto da foto sob os dedos ao combinar gesto de pinça e arraste.
  function adjust(next, from = [0,0], to = [0,0]) {
    const before = side()
    zoom = clamp(next, 1, 4)
    const dx = from[0] * before - to[0] * side()
    const dy = from[1] * before - to[1] * side()
    const angle = turns * Math.PI / 2
    x += dx * Math.cos(angle) - dy * Math.sin(angle)
    y += dx * Math.sin(angle) + dy * Math.cos(angle)
    draw()
  }
  function gesture() {
    const [a, b = a] = pointers.values()
    return [(a[0]+b[0])/2, (a[1]+b[1])/2, Math.hypot(a[0]-b[0], a[1]-b[1])]
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect()
    return [(event.clientX - rect.left) / rect.width - .5, (event.clientY - rect.top) / rect.height - .5]
  }
  on(canvas, 'pointerdown', e => {
    if (e.button !== 0 || pointers.size === 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
  })
  on(canvas, 'pointermove', e => {
    if (!pointers.has(e.pointerId)) return
    const before = gesture()
    pointers.set(e.pointerId, point(e))
    const after = gesture()
    adjust(before[2] ? zoom * after[2] / before[2] : zoom, before, after)
  })
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    on(canvas, type, e => pointers.delete(e.pointerId))
  on(canvas, 'keydown', e => {
    const delta = { ArrowLeft:[-.025,0], ArrowRight:[.025,0], ArrowUp:[0,-.025], ArrowDown:[0,.025] }[e.key]
    if (!delta) return
    e.preventDefault()
    adjust(zoom, [0,0], delta)
  })
  on(range, 'input', () => adjust(range.valueAsNumber))
  on(dialog, 'click', e => {
    switch (e.target.closest('button')?.dataset.action) {
      case 'cropOut': return adjust(zoom - .25)
      case 'cropIn': return adjust(zoom + .25)
      case 'cropTurn': turns = (turns + 1) % 4; return draw()
      case 'cropReset': x = width / 2; y = height / 2; turns = 0; return adjust(1)
    }
  })

  // O aplicativo reutiliza o mesmo <dialog> ao voltar para a conta.
  const observer = new MutationObserver(() => { if (!canvas.isConnected) release() })
  function release() {
    observer.disconnect()
    events.abort()
    image.close?.()
    canvas.width = 0
  }
  observer.observe(dialog, { childList:true })
  on(dialog, 'close', release)
  draw()
}

export function croppedPhoto() {
  const canvas = $('#modal[open] #cropCanvas')
  if (!canvas?.width) throw new Error('Escolha uma foto para continuar.')
  // A conversão remove metadados da foto original, inclusive a localização.
  for (const quality of [.9, .8, .68, .5]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.startsWith('data:image/jpeg;base64,') && data.length <= 250000) return data
  }
  throw new Error('Não foi possível reduzir a imagem. Escolha outra foto.')
}
