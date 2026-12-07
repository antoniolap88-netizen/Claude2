import { useEffect, useState } from 'react'
import { Button, SectionTitle } from '../components/ui'
import { STAFF } from '../lib/constants'
import { store } from '../lib/storeInstance'

interface BIPEvent extends Event { prompt(): Promise<void> }

export function SettingsScreen({ me, setMe, onLock }: { me: string; setMe: (n: string) => void; onLock: () => void }) {
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(null)
  const standalone = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e as BIPEvent) }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  return (
    <div className="pb-28">
      <SectionTitle dot="bg-amber">Chi sei</SectionTitle>
      <div className="grid grid-cols-2 gap-2 px-4">
        {STAFF.map((n) => (
          <button key={n} onClick={() => setMe(n)} className={`min-h-14 rounded-2xl text-lg font-semibold ${me === n ? 'bg-amber text-ink' : 'bg-panel'}`}>{n}</button>
        ))}
      </div>

      {!standalone && (
        <>
          <SectionTitle dot="bg-ok">Installa l'app</SectionTitle>
          <div className="px-4 text-dim">
            {installEvt ? (
              <Button className="w-full" onClick={() => installEvt.prompt()}>📲 Installa sul telefono</Button>
            ) : (
              <p>
                <b className="text-fg">Android (Chrome):</b> menu ⋮ → «Aggiungi a schermata Home».<br />
                <b className="text-fg">iPhone (Safari):</b> tasto Condividi → «Aggiungi alla schermata Home».
              </p>
            )}
          </div>
        </>
      )}

      <SectionTitle dot="bg-dim">Dispositivo</SectionTitle>
      <div className="space-y-3 px-4">
        {store.mode === 'demo' && (
          <p className="rounded-2xl bg-dot/10 p-4 text-dot">
            Modalità demo: i dati restano solo su questo telefono. Configura Supabase per condividere la lista (vedi README).
          </p>
        )}
        <Button kind="ghost" className="w-full" onClick={() => location.reload()}>🔄 Ricarica</Button>
        <Button kind="danger" className="w-full" onClick={async () => { await store.lock(); onLock() }}>🔒 Blocca questo telefono</Button>
        {store.mode === 'demo' && (
          <Button kind="danger" className="w-full" onClick={() => { localStorage.removeItem('spesa-demo-db'); location.reload() }}>Azzera dati demo</Button>
        )}
      </div>
      <p className="mt-8 text-center text-sm text-dim">Spesa Bowling Lucca · v1.0</p>
    </div>
  )
}
