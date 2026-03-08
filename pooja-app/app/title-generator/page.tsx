'use client'

import { useState, useEffect } from 'react'
import { PRODUCTS, WEIGHTS } from '@/lib/products'

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button onClick={copy} style={{ fontFamily:"'DM Mono',monospace", fontSize:10, padding:'3px 10px', borderRadius:100, border:'1.5px solid var(--border)', background:'var(--paper2)', color:'var(--ink2)', cursor:'pointer', whiteSpace:'nowrap' }}>
      {copied ? '✅ Copied' : 'Copy'}
    </button>
  )
}

interface ListingResult {
  title:       string
  bulletPoints: string[]
  description: string
  keywords:    string[]
  tips:        string
  analysis:    string
  titleCharCount?: number
}

export default function ListingAIPage() {
  const [product,    setProduct]    = useState(PRODUCTS[0].name)
  const [weightG,    setWeightG]    = useState(250)
  const [extraKw,    setExtraKw]    = useState('')
  const [loading,    setLoading]    = useState(false)
  const [result,     setResult]     = useState<ListingResult | null>(null)
  const [error,      setError]      = useState('')
  const [market,     setMarket]     = useState<any>(null)
  const [hasLive,    setHasLive]    = useState(false)

  useEffect(() => {
    fetch('/market_prices.json')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) { setMarket(d); setHasLive(true) } })
      .catch(() => {})
  }, [])

  function getCompetitorTitles(): string[] {
    if (!market) return []
    return market[product]?.[String(weightG)]?.all_titles || []
  }

  async function generate() {
    setLoading(true)
    setError('')
    setResult(null)
    
    const competitorTitles = getCompetitorTitles()
    
    // Look up Hindi name from PRODUCTS
    const selectedProduct = PRODUCTS.find(p => p.name === product)
    const hindiName = selectedProduct?.hindi || ''
    
    try {
      console.log('Sending request to /api/generate-title with:', {
        product,
        hindiName,
        weightG,
        extraKw,
        competitorTitlesCount: competitorTitles.length,
      })

      const payload = {
        product,
        weightG,
        extraKw,
        competitorTitles,
        brand: 'Pooja',
        hindiName,
        certifications: ['FSSAI'],
      }

      const res = await fetch('/api/generate-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      console.log('Response status:', res.status)

      const data = await res.json()
      console.log('Full response data:', data)

      if (!res.ok) {
        // Show detailed errors from the route
        const errors = data.attemptErrors || []
        const guidance = data.guidance || []
        
        const errorMessage = [
          data.error || 'Failed to generate listing',
          '',
          errors.length > 0 ? '❌ Validation errors:' : '',
          ...errors,
          '',
          guidance.length > 0 ? '💡 Guidance:' : '',
          ...guidance,
        ]
          .filter(Boolean)
          .join('\n')

        console.error('API Error Details:', {
          errors,
          guidance,
          lastError: data.lastError,
        })

        throw new Error(errorMessage)
      }

      setResult(data)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      console.error('Generate error:', errorMsg)
      setError(errorMsg)
    } finally {
      setLoading(false)
    }
  }

  function downloadJSON() {
    if (!result) return
    const blob = new Blob([JSON.stringify({ product, weightG, ...result }, null, 2)], { type: 'application/json' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `listing-ai-${product}-${weightG}g-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const competitorTitles = getCompetitorTitles()

  return (
    <div style={{ maxWidth:860, margin:'0 auto', padding:'48px 24px 100px', position:'relative', zIndex:1 }}>

      {/* Header */}
      <div style={{ marginBottom:32 }}>
        <h1 style={{ fontFamily:"'Fraunces',serif", fontSize:34, fontWeight:700, lineHeight:1.1, marginBottom:8 }}>
          ✍️ <em style={{ fontStyle:'italic', color:'var(--accent)' }}>AI Listing</em> Generator
        </h1>
        <p style={{ fontFamily:"'DM Mono',monospace", fontSize:12, color:'var(--ink3)' }}>
          {hasLive
            ? `✅ Live competitor data loaded — AI will analyse ${competitorTitles.length} real listings for ${product} ${weightG}g`
            : '⚠️ No live data — run the scraper first for best results'}
        </p>
      </div>

      {/* Inputs */}
      <div style={{ background:'var(--paper2)', border:'1.5px solid var(--border)', borderRadius:14, padding:24, marginBottom:24, boxShadow:'0 1px 8px rgba(80,50,20,0.09)' }}>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
          <div>
            <label style={{ display:'block', fontFamily:"'DM Mono',monospace", fontSize:11, color:'var(--ink3)', marginBottom:6, textTransform:'uppercase', letterSpacing:'1px' }}>Product</label>
            <select value={product} onChange={e => setProduct(e.target.value)}
              style={{ width:'100%', padding:'10px 12px', border:'1.5px solid var(--border)', borderRadius:8, fontFamily:"'DM Mono',monospace", fontSize:14, fontWeight:600, color:'var(--ink)', background:'white', outline:'none', cursor:'pointer' }}>
              {PRODUCTS.map(p => <option key={p.name} value={p.name}>{p.name} ({p.hindi})</option>)}
            </select>
          </div>
          <div>
            <label style={{ display:'block', fontFamily:"'DM Mono',monospace", fontSize:11, color:'var(--ink3)', marginBottom:6, textTransform:'uppercase', letterSpacing:'1px' }}>Weight</label>
            <div style={{ display:'flex', gap:6 }}>
              {WEIGHTS.map(w => (
                <button key={w.wg} onClick={() => setWeightG(w.wg)} style={{
                  flex:1, padding:'10px 4px', borderRadius:8,
                  border:`1.5px solid ${weightG === w.wg ? 'var(--accent)' : 'var(--border)'}`,
                  fontFamily:"'DM Mono',monospace", fontSize:11, cursor:'pointer',
                  background: weightG === w.wg ? 'var(--accent)' : 'white',
                  color: weightG === w.wg ? 'white' : 'var(--ink3)',
                }}>{w.label}</button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginBottom:20 }}>
          <label style={{ display:'block', fontFamily:"'DM Mono',monospace", fontSize:11, color:'var(--ink3)', marginBottom:6, textTransform:'uppercase', letterSpacing:'1px' }}>
            Extra info to include <span style={{ opacity:.6 }}>(optional — e.g. "100% Organic", "roasted", "without shell")</span>
          </label>
          <input type="text" value={extraKw} onChange={e => setExtraKw(e.target.value)}
            placeholder="e.g. 100% Organic, premium grade, roasted..."
            style={{ width:'100%', padding:'10px 14px', border:'1.5px solid var(--border)', borderRadius:8, fontSize:14, color:'var(--ink)', background:'white', outline:'none' }}
            onFocus={e => (e.currentTarget.style.borderColor='var(--accent)')}
            onBlur={e  => (e.currentTarget.style.borderColor='var(--border)')}
            onKeyDown={e => { if (e.key === 'Enter') generate() }}
          />
        </div>

        {/* Competitor titles preview */}
        {competitorTitles.length > 0 && (
          <div style={{ background:'white', border:'1.5px solid var(--border)', borderRadius:8, padding:'12px 14px', marginBottom:16 }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1px', marginBottom:8 }}>
              📊 {competitorTitles.length} competitor titles found — AI will analyse these
            </div>
            <div style={{ maxHeight:90, overflowY:'auto' }}>
              {competitorTitles.slice(0, 5).map((t: string, i: number) => (
                <div key={i} style={{ fontSize:11, color:'var(--ink3)', padding:'3px 0', borderBottom:'1px solid var(--border)', fontFamily:"'DM Mono',monospace", lineHeight:1.5 }}>
                  {t}
                </div>
              ))}
              {competitorTitles.length > 5 && (
                <div style={{ fontSize:10, color:'var(--ink3)', marginTop:4, fontFamily:"'DM Mono',monospace" }}>
                  +{competitorTitles.length - 5} more…
                </div>
              )}
            </div>
          </div>
        )}

        <button onClick={generate} disabled={loading} style={{
          width:'100%', padding:14,
          background: loading ? 'var(--ink3)' : 'var(--accent)',
          color:'white', border:'none', borderRadius:10,
          fontSize:15, fontWeight:700, cursor: loading ? 'not-allowed' : 'pointer',
          transition:'background .15s',
        }}>
          {loading
            ? '✨ Generating full listing…'
            : competitorTitles.length > 0
              ? `✨ Generate listing using ${competitorTitles.length} real competitor listings`
              : '✨ Generate listing'}
        </button>

        {error && (
          <div style={{ marginTop:12, padding:'10px 14px', background:'var(--red-bg)', border:'1.5px solid var(--red-bd)', borderRadius:8, fontFamily:"'DM Mono',monospace", fontSize:12, color:'var(--red)', whiteSpace:'pre-wrap', lineHeight:1.5 }}>
            {error}
          </div>
        )}
      </div>

      {/* Results */}
      {result && (
        <div>

          {/* Competitor analysis */}
          {result.analysis && (
            <div style={{ background:'var(--yellow-bg)', border:'1.5px solid var(--yellow-bd)', borderRadius:10, padding:'14px 16px', marginBottom:16 }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--yellow-dark)', textTransform:'uppercase', letterSpacing:'1px', marginBottom:6 }}>
                🔍 What's trending in competitor titles
              </div>
              <div style={{ fontSize:13, color:'var(--ink2)', lineHeight:1.6 }}>{result.analysis}</div>
            </div>
          )}

          {/* Title */}
          {(() => {
            const len        = result.title?.length || 0
            const isShort    = len < 130
            const isGood     = len >= 130 && len <= 200
            const isTooLong  = len > 200
            const borderCol  = isTooLong ? 'var(--red)' : isShort ? 'var(--amber)' : 'var(--accent)'
            const labelCol   = isTooLong ? 'var(--red)' : isShort ? 'var(--amber)' : 'var(--green)'
            const labelText  = isTooLong ? `${len} chars — too long, max 200` : isShort ? `${len} chars — too short, aim for 130+` : `${len} chars ✓ good length`
            return (
              <div style={{ marginBottom:12 }}>
                <div style={{ background:'var(--paper)', border:`1.5px solid ${borderCol}`, borderRadius:12, padding:16 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, textTransform:'uppercase', letterSpacing:'1px', color:'var(--ink3)' }}>
                      Product Title
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:11, fontWeight:600, color: labelCol }}>
                        {labelText}
                      </span>
                      <CopyBtn text={result.title} />
                    </div>
                  </div>
                  {/* Character progress bar */}
                  <div style={{ height:4, background:'var(--border)', borderRadius:2, marginBottom:10, overflow:'hidden' }}>
                    <div style={{
                      height:'100%', borderRadius:2, transition:'width .4s',
                      width: `${Math.min((len / 200) * 100, 100)}%`,
                      background: isTooLong ? 'var(--red)' : isShort ? 'var(--amber)' : 'var(--green)',
                    }} />
                  </div>
                  <div style={{ fontSize:15, fontWeight:600, lineHeight:1.5, padding:'12px 14px', background:'var(--paper2)', borderRadius:8 }}>
                    {result.title}
                  </div>
                  {/* Warning if short */}
                  {isShort && (
                    <div style={{ marginTop:8, padding:'8px 12px', background:'var(--yellow-bg)', border:'1px solid var(--yellow-bd)', borderRadius:6, fontFamily:"'DM Mono',monospace", fontSize:11, color:'var(--amber)' }}>
                      ⚠️ Title is only {len} chars — you have {200 - len} chars left. Click "Generate listing" again or add more info above to fill the space.
                    </div>
                  )}
                  {isTooLong && (
                    <div style={{ marginTop:8, padding:'8px 12px', background:'var(--red-bg)', border:'1px solid var(--red-bd)', borderRadius:6, fontFamily:"'DM Mono',monospace", fontSize:11, color:'var(--red)' }}>
                      ❌ Title is {len} chars — Amazon cuts off at 200. Regenerate or shorten manually.
                    </div>
                  )}
                </div>
              </div>
            )
          })()}

          {/* Bullet points */}
          <div style={{ background:'var(--paper)', border:'1.5px solid var(--border)', borderRadius:12, padding:16, marginBottom:12 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1px' }}>Bullet Points (5)</div>
              <CopyBtn text={result.bulletPoints?.join('\n')} />
            </div>
            {result.bulletPoints?.map((b, i) => (
              <div key={i} style={{ display:'flex', gap:10, padding:'9px 12px', background: i%2===0 ? 'var(--paper2)' : 'white', borderRadius:6, marginBottom:3, fontSize:13, lineHeight:1.5 }}>
                <span style={{ color:'var(--accent)', fontWeight:700, flexShrink:0 }}>•</span>
                <span>{b}</span>
              </div>
            ))}
          </div>

          {/* Description */}
          <div style={{ background:'var(--paper)', border:'1.5px solid var(--border)', borderRadius:12, padding:16, marginBottom:12 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1px' }}>Product Description</div>
              <CopyBtn text={result.description} />
            </div>
            <div style={{ fontSize:13, lineHeight:1.6, padding:'10px 12px', background:'var(--paper2)', border:'1.5px solid var(--border)', borderRadius:8 }}>
              {result.description}
            </div>
          </div>

          {/* Keywords */}
          <div style={{ background:'var(--paper)', border:'1.5px solid var(--border)', borderRadius:12, padding:16, marginBottom:12 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1px' }}>Backend Search Keywords</div>
              <CopyBtn text={result.keywords?.join(', ')} />
            </div>
            <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
              {result.keywords?.map((kw, i) => (
                <span key={i} style={{ fontFamily:"'DM Mono',monospace", fontSize:11, padding:'5px 14px', background:'var(--paper2)', border:'1.5px solid var(--border)', borderRadius:100, color:'var(--ink2)' }}>
                  {kw}
                </span>
              ))}
            </div>
          </div>

          {/* Tip + Download */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr auto', gap:12, alignItems:'stretch' }}>
            <div style={{ background:'var(--green-bg)', border:'1.5px solid var(--green-bd)', borderRadius:10, padding:'14px 16px' }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--green)', textTransform:'uppercase', letterSpacing:'1px' }}>💡 Positioning tip  </span>
              <span style={{ fontSize:13, color:'var(--ink2)', lineHeight:1.6 }}>{result.tips}</span>
            </div>
            <button onClick={downloadJSON} style={{
              padding:'14px 20px', background:'var(--paper2)', color:'var(--ink2)',
              border:'1.5px solid var(--border)', borderRadius:10,
              fontSize:12, fontWeight:600, cursor:'pointer',
              fontFamily:"'DM Mono',monospace", whiteSpace:'nowrap',
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor='var(--accent)')}
            onMouseLeave={e => (e.currentTarget.style.borderColor='var(--border)')}
            >
              ⬇️ Download JSON
            </button>
          </div>

        </div>
      )}
    </div>
  )
}