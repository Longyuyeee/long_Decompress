import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Modern 7-Zip writes Unicode hints alongside legacy names. Mask only the
// central hint ID in this fixture to emulate a legacy archive.
export function withoutUnicodeHint(path) {
  const bytes = readFileSync(path)
  const end = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]))
  assert(end > 0)
  let pos = bytes.readUInt32LE(end+16)
  while (pos < end) {
    assert.equal(bytes.readUInt32LE(pos), 0x02014b50)
    let field = pos+46+bytes.readUInt16LE(pos+28)
    const limit = field+bytes.readUInt16LE(pos+30)
    while (field < limit) {
      if (bytes.readUInt16LE(field) === 0x7075) bytes.writeUInt16LE(0xbeef,field)
      field += 4+bytes.readUInt16LE(field+2)
    }
    pos = limit+bytes.readUInt16LE(pos+32)
  }
  return bytes
}
