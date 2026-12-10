import { readFileSync } from 'node:fs'

/** Width and height from a PNG file's IHDR chunk. */
export function imageSize(file) {
  const b = readFileSync(file)
  if (b.toString('ascii', 1, 4) !== 'PNG') throw new Error(`${file} is not a PNG`)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}
