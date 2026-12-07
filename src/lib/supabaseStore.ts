import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Store } from './store'
import { UserError } from './store'
import type { AddInput, BirthdayOrder, CalendarEvent, CatalogItem, CatalogPatch, ItemPatch, ListItem, Trip } from './types'

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

const normalizeItem = (r: ListItem): ListItem => ({ ...r, qty: r.qty == null ? null : Number(r.qty) })

export function createSupabaseStore(url: string, anonKey: string): Store {
  const sb: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'spesa-auth' },
  })

  return {
    mode: 'supabase',

    async isUnlocked() {
      const { data } = await sb.auth.getSession()
      if (!data.session) return false
      const r = await sb.rpc('is_allowed')
      return r.data === true
    },

    async unlock(pin, name) {
      let { data } = await sb.auth.getSession()
      if (!data.session) {
        const r = await sb.auth.signInAnonymously()
        if (r.error) throw new UserError('Login non disponibile: attiva gli accessi anonimi su Supabase.')
        data = { session: r.data.session! }
      }
      const res = await fetch('/api/unlock', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session!.access_token}` },
        body: JSON.stringify({ pin, name }),
      })
      if (res.status === 403) throw new UserError('PIN errato')
      if (!res.ok) throw new UserError('Impossibile verificare il PIN, riprova')
    },

    async lock() {
      await sb.auth.signOut()
    },

    async loadCatalog() {
      return check(await sb.from('catalog_items').select('*').order('name')) as CatalogItem[]
    },

    async loadActive() {
      const rows = check(await sb.from('list_items').select('*').eq('status', 'active')) as ListItem[]
      return rows.map(normalizeItem)
    },

    async loadHistory() {
      const trips = check(await sb.from('trips').select('*').order('closed_at', { ascending: false }).limit(60)) as Trip[]
      const items = check(
        await sb.from('list_items').select('*').eq('status', 'bought').order('updated_at', { ascending: false }).limit(3000),
      ) as ListItem[]
      return { trips, items: items.map(normalizeItem) }
    },

    async addItem(i: AddInput) {
      check(
        await sb.rpc('add_item', {
          p_name: i.name,
          p_added_by: i.added_by,
          p_qty: i.qty,
          p_unit: i.unit ?? null,
          p_note: i.note ?? null,
          p_urgency: i.urgency,
          p_due_date: i.due_date ?? null,
          p_emoji: i.emoji ?? null,
          p_category: i.category ?? null,
        }),
      )
    },

    async updateItem(id, patch: ItemPatch) {
      const p = { ...patch, updated_at: new Date().toISOString() }
      if (p.urgency && p.urgency !== 'date') p.due_date = null
      check(await sb.from('list_items').update(p).eq('id', id))
    },

    async deleteItem(id) {
      check(await sb.from('list_items').delete().eq('id', id))
    },

    async setTaken(id, taken, by) {
      check(
        await sb
          .from('list_items')
          .update({ taken, taken_by: taken ? by : null, taken_at: taken ? new Date().toISOString() : null })
          .eq('id', id),
      )
    },

    async closeTrip(by) {
      const r = await sb.rpc('close_trip', { p_closed_by: by })
      if (r.error) throw new UserError(r.error.message.includes('Nessuna') ? 'Nessuna voce spuntata' : r.error.message)
    },

    async updateCatalog(id, patch: CatalogPatch) {
      const r = await sb.from('catalog_items').update(patch).eq('id', id)
      if (r.error?.code === '23505') throw new UserError('Esiste già un articolo con questo nome')
      check(r)
      // riporta nome/emoji/categoria anche sulla voce in lista, se c'è
      const { default_unit: _u, ...forItems } = patch
      if (Object.keys(forItems).length)
        await sb.from('list_items').update(forItems).eq('catalog_id', id).eq('status', 'active')
    },

    async deleteCatalog(id) {
      check(await sb.from('catalog_items').delete().eq('id', id))
    },

    async loadCalendar() {
      const { data } = await sb.auth.getSession()
      const res = await fetch('/api/birthdays', { headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` } })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new UserError(body.error ?? 'Calendario non disponibile')
      return body.events as CalendarEvent[]
    },

    async loadBirthdayOrders() {
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
      return check(await sb.from('birthday_orders').select('*').gte('event_date', since)) as BirthdayOrder[]
    },

    async saveBirthdayOrder(o) {
      check(await sb.from('birthday_orders').upsert({ ...o, added_at: new Date().toISOString() }))
    },

    subscribe(onChange, onStatus) {
      const ch = sb
        .channel('spesa')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'catalog_items' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'birthday_orders' }, onChange)
        .subscribe((status) => {
          onStatus?.(status === 'SUBSCRIBED')
          if (status === 'SUBSCRIBED') onChange() // riallinea dopo una riconnessione
        })
      // quando il telefono torna in primo piano, riallinea
      const onVis = () => document.visibilityState === 'visible' && onChange()
      document.addEventListener('visibilitychange', onVis)
      return () => {
        document.removeEventListener('visibilitychange', onVis)
        sb.removeChannel(ch)
      }
    },
  }
}
