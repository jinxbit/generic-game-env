// The globe's drawing on the graphics card (WebGL 2, no library): the glow
// round it, the areas as one mesh coloured from a small table, and every line
// (borders, rivers, outlines, moves) as a strip a fixed number of pixels wide.
// Turning or zooming only changes three numbers, so nothing is rebuilt while
// the globe moves: what keeps it smooth on a phone.

import { rotation, type Camera } from './camera.ts'
import type { GlobeMesh, Vec } from './globeMesh.ts'

/** An owner's fill, and the colour of the fine stripes over it, if any (an empire's sea, a kingdom's land); `broad`: twice as wide and half and half, the land of an empire with striped counters (../counterStripes.tsx). */
export interface Fill {
  colour: string
  stripes?: string
  broad?: boolean
}

export type LineStyle = 'solid' | 'dash' | 'head'

/** One piece of line; `from` is how far along its line it starts (radians), so dashes run on. A 'head' is an arrowhead at `b`. */
export interface Segment {
  a: Vec
  b: Vec
  colour: string
  alpha: number
  width: number
  style: LineStyle
  from: number
}

/** In the fills' table, the alpha that marks broad stripes (255 = fine ones, 0 = none). */
const BROAD = 128

const FILL_VS = `#version 300 es
in vec3 p; in float o;
uniform mat3 turn; uniform vec2 scale;
out vec3 ground; out vec3 seen; flat out int owner;
void main() { seen = turn * p; ground = p; owner = int(o + .5); gl_Position = vec4(seen.xy * scale, 0., 1.); }`

const FILL_FS = `#version 300 es
precision highp float;
in vec3 ground; in vec3 seen; flat in int owner;
uniform sampler2D colours; uniform float stripes;
out vec4 c;
void main() {
  vec4 base = texelFetch(colours, ivec2(owner, 0), 0);
  vec4 line = texelFetch(colours, ivec2(owner, 1), 0);
  float s = fract((ground.x + ground.y + ground.z * 1.3) * stripes);
  float on = line.a * step(s, .3);
  // Broad stripes run by longitude and latitude, to be as wide everywhere; a whole number of them round the globe, so there is no seam.
  if (line.a > .25 && line.a < .75) on = step(fract(atan(ground.y, ground.x) * round(stripes * 3.14159265) / 6.2831853 + asin(clamp(ground.z, -1., 1.)) * stripes * .5), .5);
  vec3 col = mix(base.rgb, line.rgb, on);
  vec3 n = normalize(seen);
  float lit = .68 + .4 * max(0., dot(n, normalize(vec3(-.35, .45, .85))));
  float rim = pow(1. - max(n.z, 0.), 3.);
  c = vec4(mix(col * lit, vec3(.45, .7, .95), rim * .35), 1.);
}`

const LINE_VS = `#version 300 es
in vec2 corner; in vec3 a; in vec3 b; in vec4 colour; in vec3 look;
uniform mat3 turn; uniform vec2 scale; uniform float radius;
out vec2 at; out float len; out float depth; out vec4 col; out vec3 shape; flat out float along;
void main() {
  vec3 A = turn * a, B = turn * b;
  vec2 pa = A.xy * radius, pb = B.xy * radius;
  vec2 d = pb - pa; len = length(d);
  vec2 u = len > 1e-4 ? d / len : vec2(1., 0.), n = vec2(-u.y, u.x);
  // Thinner lines on a small globe, or its borders cover it.
  vec3 l = vec3(look.x * clamp(radius / 330., .5, 1.), look.yz);
  bool head = l.y > 1.5;
  float w = l.x * .5 + 1., back = head ? len - l.x : -w, front = head ? len + 1. : len + w;
  at = vec2(mix(back, front, corner.x), mix(-w, w, corner.y));
  depth = mix(A.z, B.z, corner.x); col = colour; shape = l; along = l.z * radius;
  vec2 px = pa + u * at.x + n * at.y;
  gl_Position = vec4(px / radius * scale, 0., 1.);
}`

const LINE_FS = `#version 300 es
precision highp float;
in vec2 at; in float len; in float depth; in vec4 col; in vec3 shape; flat in float along;
out vec4 c;
void main() {
  if (depth < 0.) discard;
  float half_ = shape.x * .5, alpha;
  if (shape.y > 1.5) {
    float t = (len - at.x) / shape.x;
    alpha = clamp(t * half_ - abs(at.y) + .5, 0., 1.) * step(0., t);
  } else {
    float x = clamp(at.x, 0., len);
    alpha = clamp(half_ + .5 - length(vec2(at.x - x, at.y)), 0., 1.);
    if (shape.y > .5) alpha *= step(mod(along + at.x, 9.), 5.);
  }
  c = vec4(col.rgb, 1.) * col.a * alpha * smoothstep(0., .12, depth);
}`

const GLOW_VS = `#version 300 es
in vec2 corner; uniform vec2 scale; out vec2 at;
void main() { at = (corner * 2. - 1.) * 1.35; gl_Position = vec4(at * scale, 0., 1.); }`

const GLOW_FS = `#version 300 es
precision highp float;
in vec2 at; out vec4 c;
void main() { float d = length(at) - 1.; float g = d < 0. ? 1. : exp(-d * 16.) * smoothstep(.35, .2, d); c = vec4(.32, .62, .95, 1.) * g * .55; }`

const STYLE: Record<LineStyle, number> = { solid: 0, dash: 1, head: 2 }

export function rgb(hex: string): Vec {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Vec
}

export interface GlobeRenderer {
  fills: (fills: Fill[]) => void
  lines: (segments: Segment[]) => void
  draw: (camera: Camera, width: number, height: number, ratio: number) => void
  dispose: () => void
}

/** Sets the canvas up for one mesh; null when the browser has no WebGL 2. */
export function globeRenderer(canvas: HTMLCanvasElement, mesh: GlobeMesh): GlobeRenderer | null {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true })
  if (!gl) return null
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source)
      gl.compileShader(s)
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`globe shader: ${gl.getProgramInfoLog(p)}`)
    const uniform = (name: string) => gl.getUniformLocation(p, name)
    return { p, uniform, attribute: (name: string) => gl.getAttribLocation(p, name) }
  }
  const fill = program(FILL_VS, FILL_FS)
  const line = program(LINE_VS, LINE_FS)
  const glow = program(GLOW_VS, GLOW_FS)
  /** Tell the program bound to the current vertex array where an attribute's numbers are. */
  const attribute = (at: number, size: number, stride: number, offset: number, perInstance = false) => {
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4)
    if (perInstance) gl.vertexAttribDivisor(at, 1)
  }

  // The areas: every triangle with its own three corners, so each carries its owner.
  const corners = new Float32Array(mesh.tris.length * 4)
  mesh.tris.forEach((v, i) => {
    corners.set(mesh.points.subarray(3 * v, 3 * v + 3), 4 * i)
    corners[4 * i + 3] = mesh.owner[Math.floor(i / 3)]
  })
  const fillArray = gl.createVertexArray()
  gl.bindVertexArray(fillArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW)
  attribute(fill.attribute('p'), 3, 4, 0)
  attribute(fill.attribute('o'), 1, 4, 3)

  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const glowArray = gl.createVertexArray()
  gl.bindVertexArray(glowArray)
  attribute(glow.attribute('corner'), 2, 2, 0)

  const PER_LINE = 13
  const lineBuffer = gl.createBuffer()
  const lineArray = gl.createVertexArray()
  gl.bindVertexArray(lineArray)
  attribute(line.attribute('corner'), 2, 2, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer)
  attribute(line.attribute('a'), 3, PER_LINE, 0, true)
  attribute(line.attribute('b'), 3, PER_LINE, 3, true)
  attribute(line.attribute('colour'), 4, PER_LINE, 6, true)
  attribute(line.attribute('look'), 3, PER_LINE, 10, true)
  let lineCount = 0

  const table = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, table)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v)
  gl.enable(gl.CULL_FACE)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  return {
    fills: (fills) => {
      const n = fills.length
      const data = new Uint8Array(n * 8)
      fills.forEach((f, i) => {
        data.set([...rgb(f.colour), 255], 4 * i)
        if (f.stripes) data.set([...rgb(f.stripes), f.broad ? BROAD : 255], 4 * (n + i))
      })
      gl.bindTexture(gl.TEXTURE_2D, table)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
    },
    lines: (segments) => {
      const data = new Float32Array(segments.length * PER_LINE)
      segments.forEach((s, i) => data.set([...s.a, ...s.b, ...rgb(s.colour).map((c) => c / 255), s.alpha, s.width, STYLE[s.style], s.from], i * PER_LINE))
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      lineCount = segments.length
    },
    draw: (camera, width, height, ratio) => {
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h]
      gl.viewport(0, 0, w, h)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const scale = [(2 * camera.r) / width, (2 * camera.r) / height] as const
      // Rows here, columns there.
      const m = rotation(camera)
      const turned = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
      gl.enable(gl.BLEND)
      gl.useProgram(glow.p)
      gl.uniform2f(glow.uniform('scale'), ...scale)
      gl.bindVertexArray(glowArray)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.disable(gl.BLEND)
      gl.useProgram(fill.p)
      gl.uniformMatrix3fv(fill.uniform('turn'), false, turned)
      gl.uniform2f(fill.uniform('scale'), ...scale)
      // Stripes about 7 px apart at any zoom, in steps of two so they don't crawl while zooming.
      gl.uniform1f(fill.uniform('stripes'), 2 ** Math.round(Math.log2(camera.r / 11)))
      gl.bindVertexArray(fillArray)
      gl.drawArrays(gl.TRIANGLES, 0, mesh.tris.length)
      if (!lineCount) return
      gl.enable(gl.BLEND)
      gl.disable(gl.CULL_FACE)
      gl.useProgram(line.p)
      gl.uniformMatrix3fv(line.uniform('turn'), false, turned)
      gl.uniform2f(line.uniform('scale'), ...scale)
      gl.uniform1f(line.uniform('radius'), camera.r)
      gl.bindVertexArray(lineArray)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lineCount)
      gl.enable(gl.CULL_FACE)
    },
    // Hand the context back at once (a phone allows only a few), but not while the canvas stays: React's strict mode sets it up twice.
    dispose: () => {
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
