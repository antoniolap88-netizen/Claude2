/** Regole per il calcolo delle pizze (modificabili dall'app, salvate sul telefono). */
export interface PizzaRules {
  /** 1 pizza normale ogni N bambini */
  kidsPerPizza: number
  /** 1 pizza senza glutine/lattosio ogni N bambini celiaci/intolleranti */
  specialKidsPerPizza: number
}

export const DEFAULT_RULES: PizzaRules = { kidsPerPizza: 2, specialKidsPerPizza: 1 }
const KEY = 'spesa-regole-pizze'

export function loadRules(): PizzaRules {
  try {
    return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULT_RULES
  }
}
export const saveRules = (r: PizzaRules) => localStorage.setItem(KEY, JSON.stringify(r))

/**
 * Pizze da comprare per una festa.
 * I bambini celiaci / intolleranti al lattosio mangiano la pizza senza glutine/lattosio,
 * gli altri quella normale.
 */
export function pizzasFor(kids: number, specialKids: number, rules: PizzaRules = DEFAULT_RULES) {
  const special = Math.min(Math.max(0, specialKids), Math.max(0, kids))
  const regularKids = Math.max(0, kids - special)
  return {
    regular: regularKids > 0 ? Math.ceil(regularKids / Math.max(1, rules.kidsPerPizza)) : 0,
    special: special > 0 ? Math.ceil(special / Math.max(1, rules.specialKidsPerPizza)) : 0,
  }
}

export const PIZZA = 'Pizze'
export const PIZZA_SPECIAL = 'Pizze senza glutine/lattosio'
