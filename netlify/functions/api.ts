// Netlify Function: tutte le chiamate /api/* (vedi server/api.ts).
// I dati stanno in Netlify Blobs: nessun database esterno da configurare.
import type { Config } from '@netlify/functions'
import { handleApi } from '../../server/api'
import { netlifyKV } from '../../server/kv'

export default async (req: Request) => handleApi(req, await netlifyKV(), process.env)

export const config: Config = { path: '/api/*' }
