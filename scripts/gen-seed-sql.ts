// Genera supabase/migrations/0002_seed.sql da src/lib/seed.ts
// Uso: node scripts/gen-seed-sql.ts
import { writeFileSync } from 'node:fs'
import { SEED } from '../src/lib/seed.ts'

const q = (s: string) => `'${s.replace(/'/g, "''")}'`
const rows = SEED.map((s) => `  (${q(s.name)}, ${q(s.emoji)}, ${q(s.category)}, ${q(s.unit)})`).join(',\n')
const sql = `-- Catalogo iniziale (generato da scripts/gen-seed-sql.ts)
insert into public.catalog_items (name, emoji, category, default_unit) values
${rows}
on conflict ((lower(name))) do nothing;
`
writeFileSync(new URL('../supabase/migrations/0002_seed.sql', import.meta.url), sql)
console.log(`${SEED.length} articoli`)
