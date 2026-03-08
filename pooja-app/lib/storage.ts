// Thin wrapper around localStorage — safe on SSR (Next.js runs on server too)

const isClient = typeof window !== 'undefined'

export function loadSavedCosts(): Record<string, number> {
  if (!isClient) return {}
  try { return JSON.parse(localStorage.getItem('pooja_costs') || '{}') }
  catch { return {} }
}

export function saveCost(name: string, cost: number): void {
  if (!isClient) return
  const all = loadSavedCosts()
  all[name] = cost
  try { localStorage.setItem('pooja_costs', JSON.stringify(all)) } catch {}
}

export function loadPackagingCost(): number {
  if (!isClient) return 0
  try { return parseFloat(localStorage.getItem('pooja_packaging') || '0') || 0 }
  catch { return 0 }
}

export function savePackagingCost(v: number): void {
  if (!isClient) return
  try { localStorage.setItem('pooja_packaging', String(v)) } catch {}
}
