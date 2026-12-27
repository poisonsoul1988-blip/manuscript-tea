export function renderWater(root: HTMLElement, video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
  if (!gl) throw new Error('Water renderer unavailable')
  const vertex = shader(gl, gl.VERTEX_SHADER, 'attribute vec2 a_position; varying vec2 v_uv; void main(){v_uv=(a_position+1.0)*0.5;gl_Position=vec4(a_position,0.0,1.0);}')
  const fragment = shader(gl, gl.FRAGMENT_SHADER, `precision mediump float;
    varying vec2 v_uv; uniform sampler2D u_video; uniform vec2 u_pointer; uniform float u_time; uniform float u_strength;
    void main(){ vec2 uv=vec2(v_uv.x,1.0-v_uv.y); vec2 delta=uv-u_pointer; float distance=length(delta); float falloff=exp(-distance*distance*45.0); float wave=sin(distance*45.0-u_time*4.0); uv+=delta*falloff*wave*0.10*u_strength; gl_FragColor=texture2D(u_video,clamp(uv,0.001,0.999)); }`)
  const program = gl.createProgram()!
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment); throw new Error('Water program unavailable') }
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'a_position')
  gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const pointerLocation = gl.getUniformLocation(program, 'u_pointer')
  const timeLocation = gl.getUniformLocation(program, 'u_time')
  const strengthLocation = gl.getUniformLocation(program, 'u_strength')
  const pointer = { x: .5, y: .5, strength: 0 }
  const bubbles = [...root.querySelectorAll<HTMLElement>('.water-live-bubble')]
  const frame = { id: 0, active: true }
  function move(event: PointerEvent) {
    const rect = root.getBoundingClientRect()
    pointer.x = (event.clientX - rect.left) / rect.width; pointer.y = (event.clientY - rect.top) / rect.height; pointer.strength = 1
    for (const [index, bubble] of bubbles.entries()) bubble.style.translate = (pointer.x - .5) * (18 + index * 12) + 'px ' + (pointer.y - .5) * (18 + index * 12) + 'px'
  }
  function leave() { pointer.strength = 0; for (const bubble of bubbles) bubble.style.translate = '0px 0px' }
  function draw(time: number) {
    if (!frame.active) return
    try {
    if (!document.hidden && video.readyState >= 2 && !gl!.isContextLost()) {
      const size = Math.min(1080, Math.round(root.clientWidth * Math.min(devicePixelRatio, 2)))
      if (canvas.width !== size) { canvas.width = size; canvas.height = size; gl!.viewport(0, 0, size, size) }
      gl!.uniform2f(pointerLocation, pointer.x, pointer.y); gl!.uniform1f(timeLocation, time / 1000); gl!.uniform1f(strengthLocation, pointer.strength)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, video)
      gl!.drawArrays(gl!.TRIANGLES, 0, 6)
      root.setAttribute('data-interactive', 'true')
    }
    frame.id = requestAnimationFrame(draw)
    } catch { lost() }
  }
  function lost() { frame.active = false; cancelAnimationFrame(frame.id); root.removeAttribute('data-interactive') }
  canvas.addEventListener('webglcontextlost', lost)
  root.addEventListener('pointermove', move); root.addEventListener('pointerleave', leave)
  frame.id = requestAnimationFrame(draw)
  return () => { frame.active = false; cancelAnimationFrame(frame.id); root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', leave); canvas.removeEventListener('webglcontextlost', lost); root.removeAttribute('data-interactive'); gl.deleteBuffer(buffer); gl.deleteTexture(texture); gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment) }
}

function shader(gl: WebGLRenderingContext, type: number, source: string) {
  const result = gl.createShader(type)!
  gl.shaderSource(result, source); gl.compileShader(result)
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) { gl.deleteShader(result); throw new Error('Water shader unavailable') }
  return result
}
