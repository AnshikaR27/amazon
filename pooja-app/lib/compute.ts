import { referralRate, closingFee, easyShipFee, GST } from './fees'
import type { ComputeResult, MarketData } from '@/types'

export function compute(
  costPerKg:  number,
  weightG:    number,
  mkt:        MarketData | null,
  packaging:  number = 0
): ComputeResult {
  const pkg      = packaging
  const mamaCost = Math.round(costPerKg * weightG / 1000) + pkg
  const ship     = easyShipFee(weightG)

  // ── Break-even price (iterative convergence) ───────────────────────────────
  let bep = mamaCost + ship * (1 + GST) + 20
  for (let i = 0; i < 60; i++) {
    const fees = (bep * referralRate(bep) + closingFee(bep) + ship) * (1 + GST)
    const next = mamaCost + fees
    if (Math.abs(next - bep) < 0.5) { bep = next; break }
    bep = bep + (next - bep) * 0.5
  }
  const minViable = Math.ceil(bep)

  // ── Steady price — market-driven, for after 50+ reviews ───────────────────
  let steadyPrice: number
  if (mkt) {
    const target = mkt.avg * 0.95
    if      (minViable <= target * 0.90) steadyPrice = Math.ceil(target / 10) * 10 - 1
    else if (minViable <= mkt.avg)       steadyPrice = Math.ceil(mkt.avg / 10) * 10 - 1
    else                                 steadyPrice = Math.ceil(minViable * 1.08 / 10) * 10 - 1
    if (steadyPrice < minViable) steadyPrice = Math.ceil(minViable * 1.05 / 10) * 10 - 1
  } else {
    steadyPrice = Math.ceil(minViable * 1.20 / 10) * 10 - 1
  }

  // ── Launch price — just above break-even, below steady ────────────────────
  const launchRaw   = Math.min(minViable * 1.05, steadyPrice * 0.94)
  const launchPrice = Math.max(Math.ceil(launchRaw / 10) * 10 - 1, minViable)

  // ── Fees at launch price ───────────────────────────────────────────────────
  const rate      = referralRate(launchPrice)
  const refFee    = Math.round(launchPrice * rate)
  const refGst    = Math.round(refFee * GST)
  const cFee      = closingFee(launchPrice)
  const cGst      = Math.round(cFee * GST)
  const shipGst   = Math.round(ship * GST)
  const totalFees = refFee + refGst + cFee + cGst + ship + shipGst
  const totalCost = mamaCost + totalFees

  return {
    mamaCost, pkg, launchPrice, steadyPrice, minViable,
    rate, refFee, refGst, cFee, cGst, ship, shipGst,
    totalFees, totalCost,
  }
}

export function competitionInfo(count: number) {
  if (!count)    return { label: '—'      as const, cls: 'comp-none'   as const, pct: 0   }
  if (count <= 3) return { label: 'Low'   as const, cls: 'comp-low'    as const, pct: 25  }
  if (count <= 7) return { label: 'Medium'as const, cls: 'comp-medium' as const, pct: 60  }
  return               { label: 'High'   as const, cls: 'comp-high'   as const, pct: 100 }
}

export function getMarketBadge(steadyPrice: number, mkt: MarketData | null, minViable: number) {
  if (!mkt) return { text: '—', cls: 'badge-gray' as const }
  if (minViable > mkt.avg)           return { text: '❌ Cost too high',  cls: 'badge-red'    as const }
  if (steadyPrice <= mkt.avg * 0.95) return { text: '🔽 Below market',  cls: 'badge-green'  as const }
  if (steadyPrice <= mkt.avg * 1.05) return { text: '✓ At market',      cls: 'badge-gray'   as const }
  if (steadyPrice <= mkt.max)        return { text: '↑ Above average',  cls: 'badge-yellow' as const }
  return                                    { text: '⚠️ Above highest', cls: 'badge-red'    as const }
}

export function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(n)) return '—'
  return '₹' + Math.round(n).toLocaleString('en-IN')
}

export function wLbl(wg: number): string {
  return wg >= 1000 ? `${wg / 1000}kg` : `${wg}g`
}
