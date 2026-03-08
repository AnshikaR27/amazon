'use client'

import { useState, useRef } from 'react'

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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom:20 }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1.5px', marginBottom:10, paddingBottom:6, borderBottom:'1.5px solid var(--border)' }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function Field({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  if (!value) return null
  return (
    <div style={{ marginBottom:8 }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:13, color:'var(--ink)', lineHeight:1.6, padding:'8px 12px', borderRadius:8, background: highlight ? 'white' : 'var(--paper2)', border: `1.5px solid ${highlight ? 'var(--accent)' : 'var(--border)'}` }}>
        {value}
      </div>
    </div>
  )
}

function NutriRow({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div style={{ display:'flex', justifyContent:'space-between', padding:'6px 10px', borderBottom:'1px solid var(--border)', fontSize:13 }}>
      <span style={{ color:'var(--ink2)' }}>{label}</span>
      <span style={{ fontFamily:"'DM Mono',monospace", fontWeight:600 }}>{value}</span>
    </div>
  )
}

interface ImageSlot {
  base64:    string | null
  mediaType: string
  preview:   string | null
  label:     string
}

function ImageDropZone({ slot, onChange }: {
  slot: ImageSlot
  onChange: (base64: string, mediaType: string, preview: string) => void
}) {
  const [drag, setDrag] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  function handleFile(file: File) {
    const mt = file.type || 'image/jpeg'
    const prev = URL.createObjectURL(file)
    const reader = new FileReader()
    reader.onload = e => onChange((e.target?.result as string).split(',')[1], mt, prev)
    reader.readAsDataURL(file)
  }

  return (
    <div
      onClick={() => ref.current?.click()}
      onDragOver={e => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f) }}
      style={{
        border: `2px dashed ${drag ? 'var(--accent)' : slot.preview ? 'var(--green-bd)' : 'var(--border2)'}`,
        borderRadius:12, cursor:'pointer', overflow:'hidden',
        background: drag ? 'var(--yellow-bg)' : slot.preview ? 'var(--green-bg)' : 'var(--paper2)',
        transition:'all .2s', minHeight:160,
        display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column',
      }}
    >
      <input ref={ref} type="file" accept="image/*" style={{ display:'none' }}
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }} />

      {slot.preview ? (
        <div style={{ width:'100%', position:'relative' }}>
          <img src={slot.preview} alt={slot.label} style={{ width:'100%', maxHeight:200, objectFit:'contain' }} />
          <div style={{ position:'absolute', top:6, left:6, fontFamily:"'DM Mono',monospace", fontSize:9, padding:'3px 8px', background:'rgba(0,0,0,0.6)', color:'white', borderRadius:100 }}>
            {slot.label}
          </div>
          <div style={{ position:'absolute', top:6, right:6, fontFamily:"'DM Mono',monospace", fontSize:9, padding:'3px 8px', background:'var(--green)', color:'white', borderRadius:100 }}>
            ✓ loaded
          </div>
        </div>
      ) : (
        <div style={{ textAlign:'center', padding:20 }}>
          <div style={{ fontSize:32, marginBottom:8 }}>📷</div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:15, fontWeight:600, marginBottom:4 }}>{slot.label}</div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)' }}>drop or click to upload</div>
        </div>
      )}
    </div>
  )
}

export default function ListingGeneratorPage() {
  const [front,   setFront]   = useState<ImageSlot>({ base64:null, mediaType:'image/jpeg', preview:null, label:'Front of packet' })
  const [back,    setBack]    = useState<ImageSlot>({ base64:null, mediaType:'image/jpeg', preview:null, label:'Back of packet' })
  const [loading, setLoading] = useState(false)
  const [result,  setResult]  = useState<any>(null)
  const [error,   setError]   = useState('')

  const hasAny  = !!(front.base64 || back.base64)
  const hasBoth = !!(front.base64 && back.base64)

  function downloadJSON() {
    if (!result) return
    const blob = new Blob([JSON.stringify(result, null, 2)], { type:'application/json' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `listing-${result.extracted?.productName || 'packet'}-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function analyze() {
    if (!hasAny) return
    setLoading(true); setError(''); setResult(null)

    // Build images array with only the ones uploaded
    const images = []
    if (front.base64) images.push({ base64: front.base64, mediaType: front.mediaType, label: 'Front of packet' })
    if (back.base64)  images.push({ base64: back.base64,  mediaType: back.mediaType,  label: 'Back of packet'  })

    try {
      const res  = await fetch('/api/read-packet', {
        method:  'POST',
        headers: { 'Content-Type':'application/json' },
        body:    JSON.stringify({ images }),
      })
      const json = await res.json()
      if (json.error) throw new Error(json.error)
      setResult(json)
    } catch (e: any) {
      setError(e.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const e = result?.extracted
  const g = result?.generated

  return (
    <div style={{ maxWidth:960, margin:'0 auto', padding:'48px 24px 100px', position:'relative', zIndex:1 }}>

      {/* Header */}
      <div style={{ marginBottom:32 }}>
        <h1 style={{ fontFamily:"'Fraunces',serif", fontSize:34, fontWeight:700, lineHeight:1.1, marginBottom:8 }}>
          📦 Listing from <em style={{ fontStyle:'italic', color:'var(--accent)' }}>Packet Images</em>
        </h1>
        <p style={{ fontFamily:"'DM Mono',monospace", fontSize:12, color:'var(--ink3)' }}>
          Upload front + back → AI reads all details → generates complete Amazon India listing
        </p>
      </div>

      <div style={{ display:'grid', gridTemplateColumns: result ? '380px 1fr' : '1fr', gap:24 }}>

        {/* Left — upload */}
        <div>

          {/* Two drop zones */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
            <ImageDropZone
              slot={front}
              onChange={(b, m, p) => setFront(s => ({ ...s, base64:b, mediaType:m, preview:p }))}
            />
            <ImageDropZone
              slot={back}
              onChange={(b, m, p) => setBack(s => ({ ...s, base64:b, mediaType:m, preview:p }))}
            />
          </div>

          {/* Hint */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textAlign:'center', marginBottom:12 }}>
            {hasBoth ? '✅ Both sides uploaded — best results!' : front.base64 || back.base64 ? '⚠️ Add the other side for a more complete listing' : 'Upload at least one image to continue'}
          </div>

          {/* Analyze button */}
          {hasAny && (
            <button onClick={analyze} disabled={loading} style={{
              width:'100%', padding:14,
              background: loading ? 'var(--ink3)' : 'var(--accent)',
              color:'white', border:'none', borderRadius:10,
              fontSize:15, fontWeight:700, cursor: loading ? 'not-allowed' : 'pointer',
              marginBottom:8, transition:'background .15s',
            }}>
              {loading
                ? '🔍 Reading packet…'
                : hasBoth
                  ? '🔍 Read Both Sides & Generate Listing'
                  : '🔍 Read & Generate Listing'}
            </button>
          )}

          {/* Download JSON */}
          {result && (
            <button onClick={downloadJSON} style={{
              width:'100%', padding:11,
              background:'var(--paper2)', color:'var(--ink2)',
              border:'1.5px solid var(--border)', borderRadius:10,
              fontSize:13, fontWeight:600, cursor:'pointer',
              marginBottom:12, fontFamily:"'DM Mono',monospace",
              transition:'all .15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor='var(--accent)')}
            onMouseLeave={e => (e.currentTarget.style.borderColor='var(--border)')}
            >
              ⬇️ Download listing as JSON
            </button>
          )}

          {error && (
            <div style={{ padding:'12px 16px', background:'var(--red-bg)', border:'1.5px solid var(--red-bd)', borderRadius:10, fontFamily:"'DM Mono',monospace", fontSize:12, color:'var(--red)' }}>
              ❌ {error}
            </div>
          )}

          {/* Readiness score */}
          {result && (
            <div style={{ background:'var(--paper2)', border:'1.5px solid var(--border)', borderRadius:12, padding:16, marginTop:4 }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', textTransform:'uppercase', letterSpacing:'1px', marginBottom:8 }}>Listing Readiness</div>
              <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                <div style={{ flex:1, height:8, background:'var(--border)', borderRadius:4, overflow:'hidden' }}>
                  <div style={{ height:'100%', width:`${result.readinessScore}%`, background: result.readinessScore >= 80 ? 'var(--green)' : result.readinessScore >= 50 ? 'var(--amber)' : 'var(--red)', borderRadius:4, transition:'width .5s' }} />
                </div>
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:16, fontWeight:700, color: result.readinessScore >= 80 ? 'var(--green)' : result.readinessScore >= 50 ? 'var(--amber)' : 'var(--red)' }}>
                  {result.readinessScore}%
                </span>
              </div>
              {result.missingFields?.length > 0 && (
                <div style={{ marginTop:10 }}>
                  <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--red)', marginBottom:4 }}>Missing:</div>
                  <div style={{ display:'flex', flexWrap:'wrap', gap:4 }}>
                    {result.missingFields.map((f: string, i: number) => (
                      <span key={i} style={{ fontFamily:"'DM Mono',monospace", fontSize:10, padding:'2px 8px', background:'var(--red-bg)', border:'1px solid var(--red-bd)', borderRadius:100, color:'var(--red)' }}>{f}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right — results */}
        {result && e && g && (
          <div style={{ maxHeight:'85vh', overflowY:'auto', paddingRight:4 }}>

            {/* Extracted from packet */}
            <div style={{ background:'var(--paper2)', border:'1.5px solid var(--border)', borderRadius:12, padding:16, marginBottom:16 }}>
              <Section title="📋 Read from packet">
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
                  <Field label="Brand"             value={e.brand} />
                  <Field label="Product"           value={e.productName} />
                  <Field label="Hindi Name"        value={e.hindiName} />
                  <Field label="Net Weight"        value={e.weight} />
                  <Field label="MRP"               value={e.mrp} />
                  <Field label="FSSAI No."         value={e.fssai} />
                  <Field label="Customer Care"     value={e.customerCare} />
                  <Field label="Best Before"       value={e.bestBefore} />
                  <Field label="Country of Origin" value={e.countryOfOrigin} />
                  <Field label="Manufacturer"      value={e.manufacturer} />
                </div>
                {e.ingredients        && <Field label="Ingredients"          value={e.ingredients} />}
                {e.allergenInfo       && <Field label="Allergen Info"        value={e.allergenInfo} />}
                {e.storageInstructions&& <Field label="Storage Instructions" value={e.storageInstructions} />}
                {e.certifications?.length > 0 && (
                  <div style={{ marginTop:8 }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', marginBottom:4 }}>Certifications</div>
                    <div style={{ display:'flex', flexWrap:'wrap', gap:5 }}>
                      {e.certifications.map((c: string, i: number) => (
                        <span key={i} style={{ fontFamily:"'DM Mono',monospace", fontSize:11, padding:'3px 10px', background:'var(--green-bg)', border:'1.5px solid var(--green-bd)', borderRadius:100, color:'var(--green)' }}>{c}</span>
                      ))}
                    </div>
                  </div>
                )}
              </Section>

              {(e.nutritionalInfo?.energy || e.nutritionalInfo?.protein) && (
                <Section title="🥗 Nutrition (from packet, per 100g)">
                  <div style={{ border:'1.5px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
                    <NutriRow label="Energy"        value={e.nutritionalInfo.energy} />
                    <NutriRow label="Protein"       value={e.nutritionalInfo.protein} />
                    <NutriRow label="Carbohydrates" value={e.nutritionalInfo.carbohydrates} />
                    <NutriRow label="Fat"           value={e.nutritionalInfo.fat} />
                    <NutriRow label="Dietary Fibre" value={e.nutritionalInfo.fibre} />
                  </div>
                </Section>
              )}
            </div>

            {/* Supplementary generated fields */}
            <div style={{ background:'white', border:'1.5px solid var(--border)', borderRadius:12, padding:16 }}>
              <Section title="🤖 Generated missing fields">
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', marginBottom:12, padding:'8px 12px', background:'var(--yellow-bg)', border:'1px solid var(--yellow-bd)', borderRadius:6 }}>
                  💡 Use the ✍️ AI Listing tab to generate title, bullet points and description using real competitor data
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
                  <Field label="Category"          value={g.category} />
                  <Field label="Country of Origin" value={g.countryOfOrigin} />
                  <Field label="Allergen Info"     value={g.allergenInfo} />
                </div>
                {g.storageInstructions && <Field label="Storage Instructions" value={g.storageInstructions} />}

                {(g.nutritionalInfo?.energy || g.nutritionalInfo?.protein) && (
                  <div style={{ marginTop:12 }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:'var(--ink3)', marginBottom:6 }}>NUTRITIONAL INFO (per 100g — AI generated)</div>
                    <div style={{ border:'1.5px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
                      <NutriRow label="Energy"        value={g.nutritionalInfo.energy} />
                      <NutriRow label="Protein"       value={g.nutritionalInfo.protein} />
                      <NutriRow label="Carbohydrates" value={g.nutritionalInfo.carbohydrates} />
                      <NutriRow label="Fat"           value={g.nutritionalInfo.fat} />
                      <NutriRow label="Dietary Fibre" value={g.nutritionalInfo.fibre} />
                    </div>
                  </div>
                )}

              </Section>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}