import { useEffect, useState } from 'react'
import { Button } from './components/ui'
import { STAFF } from './lib/constants'
import { DataProvider, useData } from './lib/data'
import { UserError } from './lib/store'
import { store } from './lib/storeInstance'
import { AddScreen } from './screens/AddScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { ListScreen } from './screens/ListScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ShopScreen } from './screens/ShopScreen'

type Tab = 'lista' | 'aggiungi' | 'spesa' | 'storico' | 'impostazioni'
const TABS: { id: Tab; icon: string; label: string; title: string }[] = [
  { id: 'lista', icon: '📋', label: 'Lista', title: 'Lista spesa' },
  { id: 'aggiungi', icon: '➕', label: 'Aggiungi', title: 'Aggiungi' },
  { id: 'spesa', icon: '🛍️', label: 'Spesa', title: 'Modalità spesa' },
  { id: 'storico', icon: '🧾', label: 'Storico', title: 'Storico' },
  { id: 'impostazioni', icon: '⚙️', label: 'Altro', title: 'Impostazioni' },
]
const NAME_KEY = 'spesa-nome'

export default function App() {
  const [me, setMeState] = useState<string | null>(() => localStorage.getItem(NAME_KEY))
  const [unlocked, setUnlocked] = useState<boolean | null>(null)
  const setMe = (n: string) => { localStorage.setItem(NAME_KEY, n); setMeState(n) }

  useEffect(() => { store.isUnlocked().then(setUnlocked).catch(() => setUnlocked(false)) }, [])

  if (!me) return <NamePicker onPick={setMe} />
  if (unlocked === null) return <Splash />
  if (!unlocked) return <PinScreen me={me} onOk={() => setUnlocked(true)} onChangeName={() => setMeState(null)} />
  return (
    <DataProvider me={me}>
      <Main me={me} setMe={setMe} onLock={() => setUnlocked(false)} />
    </DataProvider>
  )
}

function Main({ me, setMe, onLock }: { me: string; setMe: (n: string) => void; onLock: () => void }) {
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || 'lista')
  const { active, online, toast } = useData()
  useEffect(() => { history.replaceState(null, '', `#${tab}`); window.scrollTo(0, 0) }, [tab])
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]
  const urgent = active.filter((i) => i.urgency === 'urgent' && !i.taken).length

  return (
    <div className="mx-auto min-h-full max-w-xl">
      <header className="pt-safe sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <h1 className="flex-1 truncate font-display text-[32px] leading-none tracking-wide">{current.title}</h1>
          {!online && <span className="rounded-full bg-dot/20 px-2 py-1 text-xs text-dot">offline</span>}
          {store.mode === 'demo' && <span className="rounded-full bg-panel2 px-2 py-1 text-xs text-dim">demo</span>}
          <button onClick={() => setTab('impostazioni')} className="rounded-full bg-panel2 px-3 py-1.5 text-sm font-semibold">👤 {me}</button>
        </div>
      </header>

      <main key={tab}>
        {tab === 'lista' && <ListScreen goAdd={() => setTab('aggiungi')} />}
        {tab === 'aggiungi' && <AddScreen />}
        {tab === 'spesa' && <ShopScreen />}
        {tab === 'storico' && <HistoryScreen />}
        {tab === 'impostazioni' && <SettingsScreen me={me} setMe={setMe} onLock={onLock} />}
      </main>

      {toast && (
        <div key={toast.id} className="fade-in fixed inset-x-0 bottom-[calc(150px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl justify-center px-4">
          <div className="flex items-center gap-3 rounded-2xl bg-fg py-2 pl-4 pr-2 text-lg font-medium text-ink shadow-2xl">
            <span className="py-1">{toast.text}</span>
            {toast.action && (
              <button className="rounded-xl bg-ink px-3 py-2 text-base text-amber" onClick={toast.action.run}>{toast.action.label}</button>
            )}
          </div>
        </div>
      )}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel">
        <div className="mx-auto grid h-[76px] max-w-xl grid-cols-5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 ${tab === t.id ? 'text-amber' : 'text-dim'}`}
            >
              {tab === t.id && <span className="absolute top-0 h-1 w-10 rounded-b-full bg-amber" />}
              <span className="text-[26px] leading-none">{t.icon}</span>
              <span className="text-xs font-semibold">{t.label}</span>
              {t.id === 'lista' && active.length > 0 && (
                <span className={`absolute right-[18%] top-2 min-w-5 rounded-full px-1 text-center text-xs font-bold leading-5 ${urgent ? 'bg-dot text-white' : 'bg-amber text-ink'}`}>
                  {active.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

function Brand() {
  return (
    <div className="text-center">
      <div className="text-6xl">🎳</div>
      <div className="mt-2 text-sm uppercase tracking-[.4em] text-amber">Bowling Lucca</div>
      <div className="font-display text-6xl leading-none tracking-wide">Lista spesa</div>
    </div>
  )
}

function Splash() {
  return <div className="flex h-full items-center justify-center"><Brand /></div>
}

function NamePicker({ onPick }: { onPick: (n: string) => void }) {
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-xl flex-col justify-center px-5 py-10">
      <Brand />
      <p className="mb-4 mt-10 text-center text-xl">Chi sei?</p>
      <div className="grid grid-cols-2 gap-3">
        {STAFF.map((n) => (
          <button key={n} onClick={() => onPick(n)} className="min-h-16 rounded-2xl bg-panel text-xl font-semibold active:bg-amber active:text-ink">{n}</button>
        ))}
      </div>
    </div>
  )
}

function PinScreen({ me, onOk, onChangeName }: { me: string; onOk: () => void; onChangeName: () => void }) {
  const [pin, setPin] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (p = pin) => {
    if (!p || busy) return
    setBusy(true); setErr(null)
    try {
      await store.unlock(p, me)
      onOk()
    } catch (e) {
      setErr(e instanceof UserError ? e.message : 'Errore di connessione')
      setPin('')
    } finally {
      setBusy(false)
    }
  }
  const press = (d: string) => setPin((p) => (p.length < 10 ? p + d : p))
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-sm flex-col justify-center px-6 py-8">
      <Brand />
      <p className="mt-8 text-center text-lg">Ciao <b>{me}</b>, inserisci il PIN del locale</p>
      <div className="my-5 flex h-12 items-center justify-center gap-3" aria-live="polite">
        {pin ? [...pin].map((_, i) => <span key={i} className="h-4 w-4 rounded-full bg-amber" />) : <span className="text-dim">· · · ·</span>}
      </div>
      {err && <p className="mb-3 text-center font-semibold text-dot">{err}</p>}
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-16 rounded-2xl bg-panel font-display text-4xl active:bg-panel2">{d}</button>
        ))}
        <button onClick={() => setPin((p) => p.slice(0, -1))} className="h-16 rounded-2xl text-2xl text-dim" aria-label="Cancella">⌫</button>
        <button onClick={() => press('0')} className="h-16 rounded-2xl bg-panel font-display text-4xl active:bg-panel2">0</button>
        <button onClick={() => submit()} disabled={!pin || busy} className="h-16 rounded-2xl bg-amber text-2xl font-bold text-ink disabled:opacity-40" aria-label="Entra">→</button>
      </div>
      <Button kind="ghost" className="mt-8 !min-h-12 !text-base" onClick={onChangeName}>Non sei {me}? Cambia nome</Button>
      {store.mode === 'demo' && <p className="mt-4 text-center text-sm text-dim">Modalità demo · PIN predefinito 1234</p>}
    </div>
  )
}
