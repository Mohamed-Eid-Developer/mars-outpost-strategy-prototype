const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function latticeHash(x: number, z: number) {
  let value = Math.imul(x, 374761393) + Math.imul(z, 668265263)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295 - 0.5
}

function smoothNoise(x: number, z: number) {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const tx = x - x0
  const tz = z - z0
  const sx = tx * tx * (3 - 2 * tx)
  const sz = tz * tz * (3 - 2 * tz)
  const a = latticeHash(x0, z0)
  const b = latticeHash(x0 + 1, z0)
  const c = latticeHash(x0, z0 + 1)
  const d = latticeHash(x0 + 1, z0 + 1)
  const top = a + (b - a) * sx
  const bottom = c + (d - c) * sx
  return top + (bottom - top) * sz
}

export function marsTerrainHeight(x: number, z: number) {
  const distanceFactor = clamp((Math.hypot(x, z) - 3) / 22, 0, 1)
  const broad = smoothNoise(x * 0.037 + 12.4, z * 0.037 - 8.2)
  const dunes = smoothNoise(x * 0.11 - 19.1, z * 0.11 + 6.7)
  const grain = smoothNoise(x * 0.29 + 42.8, z * 0.29 - 31.6)
  return clamp(
    0.24 + broad * (0.24 + distanceFactor * 0.92) + dunes * (0.08 + distanceFactor * 0.13) + grain * 0.055,
    -0.28,
    1.2,
  )
}
