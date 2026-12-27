export function validPicture(value: unknown): string {
  return typeof value === 'string' &&
    value.length < 16000 &&
    /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(value)
    ? value
    : ''
}
export function editor(root: HTMLElement, initial: string, change: (url: string) => void) {
  root.innerHTML =
    '<canvas width="96" height="96"></canvas><div><input hidden type="file" accept="image/png,image/jpeg,image/webp"><button type="button">Change picture</button><button type="button">Remove</button><small>JPG, PNG or WebP · up to 5 MB</small><div hidden>Zoom <input type="range" aria-label="Zoom" min="1" max="3" step=".05" value="1"> Drag to frame</div></div>'
  const canvas = root.querySelector('canvas')!,
    ctx = canvas.getContext('2d')!
  const [file, zoom] = root.querySelectorAll('input')
  const [pick, clear] = root.querySelectorAll('button')
  const info = root.querySelector('small')!
  let serial = 0,
    x = 0,
    y = 0,
    photo: HTMLImageElement | undefined
  function draw() {
    if (!photo) return
    const scale = (96 / Math.min(photo.width, photo.height)) * Number(zoom.value)
    const w = photo.width * scale,
      h = photo.height * scale
    x = Math.min(0, Math.max(96 - w, 48 - w / 2 + x)) + w / 2 - 48
    y = Math.min(0, Math.max(96 - h, 48 - h / 2 + y)) + h / 2 - 48
    ctx.fillStyle = '#172638'
    ctx.fillRect(0, 0, 96, 96)
    ctx.drawImage(photo, 48 - w / 2 + x, 48 - h / 2 + y, w, h)
    change(canvas.toDataURL('image/jpeg', 0.8))
  }
  function blank() {
    ctx.fillStyle = '#172638'
    ctx.fillRect(0, 0, 96, 96)
    ctx.fillStyle = '#ff8843'
    ctx.font = 'bold italic 40px sans-serif'
    ctx.fillText('AZ', 19, 62)
  }
  blank()
  if (validPicture(initial)) {
    const image = new Image()
    image.onload = () => {
      if (!serial) ctx.drawImage(image, 0, 0, 96, 96)
    }
    image.src = initial
  }
  clear.onclick = () => {
    serial++
    photo = undefined
    zoom.parentElement!.hidden = true
    blank()
    change('')
  }
  pick.onclick = () => file.click()
  zoom.oninput = draw
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      x += (e.movementX * 96) / canvas.clientWidth
      y += (e.movementY * 96) / canvas.clientHeight
      draw()
    }
  }
  file.onchange = async () => {
    const f = file.files?.[0]
    if (!f) return
    file.value = ''
    const id = ++serial
    if (f.size > 5e6 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
      info.textContent = 'Choose a JPG, PNG or WebP under 5 MB.'
      return
    }
    const url = URL.createObjectURL(f)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (serial !== id) return
      if (image.width * image.height > 25000000) throw Error()
      photo = image
      x = y = 0
      zoom.value = '1'
      zoom.parentElement!.hidden = false
      draw()
      info.textContent = 'Picture ready'
    } catch {
      info.textContent = 'Try a smaller or different image.'
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}
