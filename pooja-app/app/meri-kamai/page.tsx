'use client'
import{useState,useCallback}from'react'

function fmt(n:number){return'₹'+Math.round(n).toLocaleString('en-IN')}

const MILESTONES=[5000,10000,20000,30000,50000,75000,100000]

type Model='rev'|'flat'|'per'

export default function MeriKamaiPage(){
  const[model,setModel]=useState<Model>('rev')
  const[gross,setGross]=useState(42000)
  const[fees,setFees]=useState(11340)
  const[pct,setPct]=useState(10)
  const[flat,setFlat]=useState(4000)
  const[perOrd,setPerOrd]=useState(8)
  const[orders,setOrders]=useState(150)

  const net=gross-fees
  const yourCut=model==='rev'?net*pct/100:model==='flat'?flat:orders*perOrd
  const mama=net-yourCut
  const feePct=gross>0?((fees/gross)*100).toFixed(1):'0'

  const mono={fontFamily:"'DM Mono',monospace"} as React.CSSProperties

  const MODELS=[
    {id:'rev' as Model,icon:'📈',name:'Revenue Share',desc:'% of every rupee after Amazon fees. Mama pays nothing if nothing sells.',eg:'e.g. 10% of net sales',recommended:true},
    {id:'flat' as Model,icon:'📅',name:'Flat Monthly',desc:'Fixed amount every month. Safe for you, but mama pays even when slow.',eg:'e.g. ₹4,000/month',recommended:false},
    {id:'per' as Model,icon:'📦',name:'Per Order',desc:'Fixed cut per order. Simple but doesn\'t scale on high-value orders.',eg:'e.g. ₹8/order',recommended:false},
  ]

  return(
    <div style={{maxWidth:820,margin:'0 auto',padding:'40px 24px 100px'}}>
      <div style={{marginBottom:36}}>
        <h1 style={{fontFamily:"'Fraunces',serif",fontSize:36,fontWeight:700,lineHeight:1.1,marginBottom:8}}>How should <em style={{fontStyle:'italic',color:'var(--accent)'}}>Anshika</em> charge?</h1>
        <p style={{...mono,fontSize:12,color:'var(--ink3)'}}>3 models explained, with real numbers you can play with</p>
      </div>

      {/* Model cards */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:14,marginBottom:28}}>
        {MODELS.map(m=>(
          <div key={m.id} onClick={()=>setModel(m.id)}
            style={{border:`2px solid ${model===m.id?'var(--accent)':'var(--border)'}`,borderRadius:14,padding:18,background:model===m.id?'var(--paper2)':'var(--paper)',cursor:'pointer',transition:'all .2s',position:'relative'}}>
            {m.recommended&&<div style={{position:'absolute',top:-10,left:'50%',transform:'translateX(-50%)',background:'var(--accent)',color:'white',...mono,fontSize:9,padding:'3px 10px',borderRadius:100,letterSpacing:1,whiteSpace:'nowrap'}}>RECOMMENDED</div>}
            <div style={{fontSize:24,marginBottom:8}}>{m.icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:18,fontWeight:700,marginBottom:4}}>{m.name}</div>
            <div style={{fontSize:12,color:'var(--ink3)',lineHeight:1.5,marginBottom:8}}>{m.desc}</div>
            <div style={{...mono,fontSize:11,color:'var(--accent)',fontWeight:500}}>{m.eg}</div>
          </div>
        ))}
      </div>

      {/* Calculator */}
      <div style={{background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:16,padding:24,marginBottom:28}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:22,fontWeight:700,marginBottom:6}}>🧮 Type in your actual numbers</div>
        <div style={{...mono,fontSize:11,color:'var(--ink3)',marginBottom:20}}>Open Amazon Seller Central → Payments → copy the exact figures below.</div>

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:18}}>
          {[{label:'Total gross sales this month (₹)',hint:'Seller Central → Payments → Total Sales',val:gross,set:setGross},
            {label:'Amazon fees charged (₹)',hint:'Seller Central → Payments → Fee Preview',val:fees,set:setFees}].map((f,i)=>(
            <div key={i}>
              <div style={{fontSize:12,color:'var(--ink3)',fontWeight:600,marginBottom:6}}>{f.label}</div>
              <div style={{position:'relative'}}>
                <span style={{position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',...mono,fontSize:13,color:'var(--ink3)',pointerEvents:'none'}}>₹</span>
                <input type="number" value={f.val} onChange={e=>f.set(Number(e.target.value)||0)}
                  onFocus={e=>(e.target.style.borderColor='var(--accent)')}
                  onBlur={e=>(e.target.style.borderColor='var(--border)')}
                  style={{width:'100%',padding:'10px 10px 10px 28px',border:'1.5px solid var(--border)',borderRadius:8,...mono,fontSize:16,fontWeight:700,color:'var(--ink)',background:'white',outline:'none'}}/>
              </div>
              <div style={{...mono,fontSize:10,color:'var(--ink3)',marginTop:4}}>{f.hint}</div>
            </div>
          ))}
        </div>

        {/* Model-specific control */}
        {model==='rev'&&(
          <div style={{marginBottom:16}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
              <span style={{fontSize:13,color:'var(--ink2)',fontWeight:500}}>Your revenue share %</span>
              <strong style={{...mono,fontSize:15,color:'var(--accent)'}}>{pct}%</strong>
            </div>
            <input type="range" min={3} max={20} step={1} value={pct} onChange={e=>setPct(Number(e.target.value))}
              style={{width:'100%',height:4,borderRadius:4,background:'var(--border)',outline:'none',cursor:'pointer',WebkitAppearance:'none'}}/>
          </div>
        )}
        {model==='flat'&&(
          <div style={{marginBottom:16}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
              <span style={{fontSize:13,color:'var(--ink2)',fontWeight:500}}>Your flat monthly fee</span>
              <strong style={{...mono,fontSize:15,color:'var(--accent)'}}>{fmt(flat)}</strong>
            </div>
            <input type="range" min={1000} max={15000} step={500} value={flat} onChange={e=>setFlat(Number(e.target.value))}
              style={{width:'100%',height:4,borderRadius:4,background:'var(--border)',outline:'none',cursor:'pointer',WebkitAppearance:'none'}}/>
          </div>
        )}
        {model==='per'&&(
          <div style={{marginBottom:16}}>
            <div style={{fontSize:12,color:'var(--ink3)',fontWeight:600,marginBottom:6}}>Number of orders this month</div>
            <input type="number" value={orders} onChange={e=>setOrders(Number(e.target.value)||0)}
              onFocus={e=>(e.target.style.borderColor='var(--accent)')}
              onBlur={e=>(e.target.style.borderColor='var(--border)')}
              style={{width:'100%',padding:'10px 12px',border:'1.5px solid var(--border)',borderRadius:8,...mono,fontSize:16,fontWeight:700,color:'var(--ink)',background:'white',outline:'none',marginBottom:14}}/>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
              <span style={{fontSize:13,color:'var(--ink2)',fontWeight:500}}>Your cut per order (₹)</span>
              <strong style={{...mono,fontSize:15,color:'var(--accent)'}}>{fmt(perOrd)}</strong>
            </div>
            <input type="range" min={2} max={30} step={1} value={perOrd} onChange={e=>setPerOrd(Number(e.target.value))}
              style={{width:'100%',height:4,borderRadius:4,background:'var(--border)',outline:'none',cursor:'pointer',WebkitAppearance:'none'}}/>
          </div>
        )}

        {/* Results */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12,marginTop:20}}>
          {[{lbl:'Gross sales',val:fmt(gross),cls:'var(--ink)'},
            {lbl:'Mama keeps',val:fmt(mama),cls:'var(--green)'},
            {lbl:'Your cut 💸',val:fmt(yourCut),cls:'var(--accent)'}].map((r,i)=>(
            <div key={i} style={{background:'white',border:'1.5px solid var(--border)',borderRadius:10,padding:14,textAlign:'center'}}>
              <div style={{...mono,fontSize:9,color:'var(--ink3)',textTransform:'uppercase',letterSpacing:1,marginBottom:6}}>{r.lbl}</div>
              <div style={{...mono,fontSize:22,fontWeight:700,color:r.cls}}>{r.val}</div>
            </div>
          ))}
        </div>

        {/* Breakdown */}
        <div style={{marginTop:20}}>
          <div style={{...mono,fontSize:10,color:'var(--ink3)',textTransform:'uppercase',letterSpacing:'1.5px',marginBottom:10}}>Exact breakdown this month</div>
          {[
            {bg:'#eef4ff',lbl:'Gross sales (exact from Seller Central)',val:fmt(gross)},
            {bg:'var(--yellow-bg)',lbl:`Amazon fees (${feePct}% of gross)`,val:`−${fmt(fees)}`},
            {bg:'#eef4ff',lbl:"Net sales — what lands in mama's bank",val:fmt(net)},
            {bg:'#f0eaff',lbl:'Mama keeps after your cut',val:fmt(mama)},
          ].map((r,i)=>(
            <div key={i} style={{display:'flex',justifyContent:'space-between',padding:'8px 12px',borderRadius:7,marginBottom:4,fontSize:13,background:r.bg}}>
              <span style={{color:'var(--ink2)'}}>{r.lbl}</span>
              <span style={{...mono,fontWeight:600}}>{r.val}</span>
            </div>
          ))}
          <div style={{display:'flex',justifyContent:'space-between',padding:'8px 12px',borderRadius:7,marginBottom:4,fontSize:13,background:'var(--green-bg)',fontWeight:600}}>
            <span style={{color:'var(--green)'}}>
              Your cut — {model==='rev'?`${pct}% of ${fmt(net)} net`:model==='flat'?'Fixed monthly retainer':`${orders} orders × ₹${perOrd}`}
            </span>
            <span style={{...mono,fontWeight:600,color:'var(--green)',fontSize:15}}>{fmt(yourCut)}</span>
          </div>
        </div>
      </div>

      {/* Growth table */}
      <div style={{marginBottom:28}}>
        <h2 style={{fontFamily:"'Fraunces',serif",fontSize:24,fontWeight:700,marginBottom:16}}>What you&apos;d make as the store grows</h2>
        <div style={{borderRadius:10,overflow:'hidden',border:'1px solid var(--border)'}}>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
            <thead>
              <tr>
                {['Net sales/month','Mama keeps','Your cut — 10% share','Your cut — ₹4k + 5%'].map(h=>(
                  <th key={h} style={{background:'var(--ink)',color:'white',padding:'10px 14px',...mono,fontSize:10,textTransform:'uppercase',letterSpacing:1,textAlign:h==='Net sales/month'?'left':'right'}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MILESTONES.map(ms=>{
                const cut1=ms*0.10;const cut2=4000+ms*0.05;const m2=ms-cut1
                const hl=Math.abs(ms-net)<8000
                return(
                  <tr key={ms} style={{background:hl?'var(--green-bg)':undefined}}>
                    <td style={{padding:'10px 14px',fontWeight:600,borderBottom:'1px solid var(--border)'}}>{fmt(ms)}</td>
                    <td style={{padding:'10px 14px',textAlign:'right',...mono,borderBottom:'1px solid var(--border)'}}>{fmt(m2)}</td>
                    <td style={{padding:'10px 14px',textAlign:'right',...mono,fontWeight:700,color:'var(--accent)',borderBottom:'1px solid var(--border)'}}>{fmt(cut1)}</td>
                    <td style={{padding:'10px 14px',textAlign:'right',...mono,fontWeight:700,color:'var(--accent)',borderBottom:'1px solid var(--border)'}}>{fmt(cut2)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phases */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:28}}>
        <div style={{borderRadius:14,padding:20,border:'1.5px solid var(--yellow-bd)',background:'var(--yellow-bg)'}}>
          <div style={{...mono,fontSize:9,textTransform:'uppercase',letterSpacing:1,marginBottom:8,opacity:.7}}>📍 Right now — Month 1 to 6</div>
          <h3 style={{fontFamily:"'Fraunces',serif",fontSize:19,fontWeight:700,marginBottom:6}}>Revenue Share Only</h3>
          <p style={{fontSize:13,lineHeight:1.6,color:'var(--ink2)'}}>Charge <b>10% of net sales</b>. Mama pays nothing when nothing sells — zero risk for her.</p>
          <div style={{...mono,fontSize:18,fontWeight:700,color:'var(--accent)',marginTop:10}}>10% of net sales</div>
        </div>
        <div style={{borderRadius:14,padding:20,border:'1.5px solid var(--green-bd)',background:'var(--green-bg)'}}>
          <div style={{...mono,fontSize:9,textTransform:'uppercase',letterSpacing:1,marginBottom:8,opacity:.7}}>🚀 Later — Month 7 onwards</div>
          <h3 style={{fontFamily:"'Fraunces',serif",fontSize:19,fontWeight:700,marginBottom:6}}>Retainer + Small Share</h3>
          <p style={{fontSize:13,lineHeight:1.6,color:'var(--ink2)'}}>Once proven, move to <b>₹4,000/month + 5%</b>. Retainer protects you when sales dip.</p>
          <div style={{...mono,fontSize:18,fontWeight:700,color:'var(--green)',marginTop:10}}>₹4,000 + 5% of net</div>
        </div>
      </div>

      {/* Rules */}
      <div style={{background:'var(--ink)',color:'white',borderRadius:14,padding:'22px 24px'}}>
        <h3 style={{fontFamily:"'Fraunces',serif",fontSize:20,marginBottom:14,color:'#fbbf24'}}>⚠️ 3 rules to avoid family awkwardness</h3>
        {[
          ['📝','Write it down.','A WhatsApp message is enough — "I manage Amazon, I take 10% of net sales every month." Get a thumbs up. That\'s a deal.'],
          ['📊','Show a monthly statement.','Open Seller Central → Payments. Net = Gross − Fees. Your cut = 10% of net. Two numbers, one subtraction.'],
          ['🔄','Review at 6 months.','If you\'ve grown the store, renegotiate upward. If not, figure out why together.'],
        ].map(([icon,bold,text],i)=>(
          <div key={i} style={{display:'flex',gap:12,marginBottom:10,alignItems:'flex-start',fontSize:14,lineHeight:1.6}}>
            <span style={{fontSize:18,flexShrink:0,marginTop:2}}>{icon}</span>
            <span><b>{bold}</b> {text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
