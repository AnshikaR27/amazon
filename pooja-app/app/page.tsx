import Link from'next/link'

const TOOLS=[
  {href:'/pricing',icon:'🌰',title:'Pricing Tool',desc:"Set mama's cost → get launch & steady price with full Amazon fee breakdown. Dual-price strategy built in.",tag:'Core tool',tagColor:'var(--accent)'},
  {href:'/title-generator',icon:'✍️',title:'Title AI',desc:'Enter product + keywords → Claude generates 3 SEO-optimised Amazon India titles that rank.',tag:'AI powered',tagColor:'var(--green)'},
  {href:'/listing-generator',icon:'📦',title:'Listing Scanner',desc:"Photograph mama's packet → AI reads brand, weight, certifications, fills title + bullet points for you.",tag:'AI powered',tagColor:'var(--green)'},
  {href:'/meri-kamai',icon:'💸',title:'Meri Kamai',desc:'3 payment models with real numbers. Revenue share, flat monthly, per order — figure out what to charge.',tag:'Personal',tagColor:'var(--blue)'},
]

export default function HomePage(){
  return(
    <div style={{maxWidth:900,margin:'0 auto',padding:'60px 24px 100px'}}>
      <div style={{marginBottom:56}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--ink3)',letterSpacing:2,textTransform:'uppercase',marginBottom:12}}>Pooja Dry Fruit · Amazon India</div>
        <h1 style={{fontFamily:"'Fraunces',serif",fontSize:52,fontWeight:700,lineHeight:1.05,letterSpacing:-1,marginBottom:16}}>Your seller<br/><em style={{fontStyle:'italic',color:'var(--accent)'}}>dashboard.</em></h1>
        <p style={{fontFamily:"'DM Mono',monospace",fontSize:13,color:'var(--ink3)',maxWidth:440,lineHeight:1.7}}>Built for Pooja&apos;s Amazon store — pricing, AI listing help, and profit tools all in one place.</p>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(380px, 1fr))',gap:16}}>
        {TOOLS.map((t,i)=>(
          <Link key={t.href} href={t.href}
            style={{display:'block',textDecoration:'none',background:'var(--paper)',border:'1.5px solid var(--border)',borderRadius:16,padding:'24px 24px 20px',boxShadow:'0 1px 8px rgba(80,50,20,.07)',animationDelay:`${i*0.07}s`}}
            className="fade-up">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:14}}>
              <span style={{fontSize:28}}>{t.icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:600,padding:'3px 10px',borderRadius:100,background:t.tagColor+'18',color:t.tagColor,border:`1px solid ${t.tagColor}40`,letterSpacing:.5}}>{t.tag}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:22,fontWeight:700,marginBottom:8}}>{t.title}</div>
            <div style={{fontSize:13,color:'var(--ink3)',lineHeight:1.6}}>{t.desc}</div>
            <div style={{marginTop:16,fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--accent)',fontWeight:500}}>Open →</div>
          </Link>
        ))}
      </div>
    </div>
  )
}