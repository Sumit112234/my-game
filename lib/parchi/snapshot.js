import crypto from 'node:crypto'
import zlib from 'node:zlib'

// Room state is sealed into an opaque blob that clients relay to each other. Any server
// instance can unseal it, so a room survives landing on a different serverless instance.
const SNAPSHOT_VERSION = '1'
const MAX_BLOB_LENGTH = 6000
const MAX_PAYLOAD_BYTES = 64 * 1024

function snapshotKey() {
  const material = process.env.PARCHI_SNAPSHOT_SECRET || `${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'parchi-local'}:parchi-snapshot-v1`
  return crypto.createHash('sha256').update(material).digest()
}

export function sealSnapshot({ room, stats = [] }) {
  const packed = zlib.deflateRawSync(Buffer.from(JSON.stringify({ v: SNAPSHOT_VERSION, room, stats })))
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', snapshotKey(), iv)
  const body = Buffer.concat([cipher.update(packed), cipher.final()])
  return [SNAPSHOT_VERSION, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.')
}

export function openSnapshot(blob) {
  if (typeof blob !== 'string' || !blob || blob.length > MAX_BLOB_LENGTH) return null
  try {
    const [version, iv, tag, body] = blob.split('.')
    if (version !== SNAPSHOT_VERSION || !iv || !tag || !body) return null
    const decipher = crypto.createDecipheriv('aes-256-gcm', snapshotKey(), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    const packed = Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()])
    const payload = JSON.parse(zlib.inflateRawSync(packed, { maxOutputLength: MAX_PAYLOAD_BYTES }).toString('utf8'))
    if (!payload || payload.v !== SNAPSHOT_VERSION || !payload.room || typeof payload.room.id !== 'string') return null
    return payload
  } catch {
    return null
  }
}
