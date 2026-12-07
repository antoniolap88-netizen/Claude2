// Archivio chiave → JSON con scritture condizionate (etag).
// In produzione: Netlify Blobs. In sviluppo e nei test: memoria (eventualmente salvata su file).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export interface KV {
  get<T>(key: string): Promise<{ data: T; etag: string } | null>
  /** Scrive solo se l'etag coincide (o, con etag null, solo se la chiave non esiste). */
  set(key: string, data: unknown, etag: string | null): Promise<boolean>
}

export function memoryKV(file?: string): KV {
  let mem: Record<string, { data: unknown; etag: string }> = {}
  if (file && existsSync(file)) mem = JSON.parse(readFileSync(file, 'utf8'))
  let n = 0
  return {
    async get<T>(key: string) {
      const e = mem[key]
      return e ? { data: structuredClone(e.data) as T, etag: e.etag } : null
    },
    async set(key, data, etag) {
      const cur = mem[key]
      if (etag === null ? cur : cur?.etag !== etag) return false
      mem[key] = { data: structuredClone(data), etag: `"${Date.now()}-${++n}"` }
      if (file) {
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, JSON.stringify(mem))
      }
      return true
    },
  }
}

export async function netlifyKV(): Promise<KV> {
  const { getStore } = await import('@netlify/blobs')
  const store = getStore({ name: 'spesa', consistency: 'strong' })
  return {
    async get<T>(key: string) {
      const r = await store.getWithMetadata(key, { type: 'json' })
      return r ? { data: r.data as T, etag: r.etag ?? '' } : null
    },
    async set(key, data, etag) {
      const r = await store.setJSON(key, data, etag === null ? { onlyIfNew: true } : { onlyIfMatch: etag })
      return r.modified
    },
  }
}

/**
 * Legge, modifica e riscrive una chiave in modo atomico: se nel frattempo
 * un altro telefono l'ha cambiata, rilegge e riapplica la modifica.
 */
export async function update<T, R>(kv: KV, key: string, init: () => T, fn: (data: T) => R): Promise<{ data: T; result: R }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await kv.get<T>(key)
    const data = cur ? cur.data : init()
    const result = fn(data)
    if (await kv.set(key, data, cur ? cur.etag : null)) return { data, result }
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 80 * (attempt + 1)))
  }
  throw new Error('Troppe modifiche contemporanee, riprova')
}
