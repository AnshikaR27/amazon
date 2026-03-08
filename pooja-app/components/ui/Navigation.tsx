'use client'
import Link from'next/link'
import{usePathname}from'next/navigation'

const NAV=[
  {href:'/',label:'🏠 Home'},
  {href:'/pricing',label:'🌰 Pricing'},
  {href:'/title-generator',label:'✍️ Title AI'},
  {href:'/listing-generator',label:'📦 Listing Scanner'},
  {href:'/meri-kamai',label:'💸 Meri Kamai'},
]

export default function Navigation(){
  const path=usePathname()
  return(
    <nav style={{background:'var(--ink)',borderBottom:'1px solid rgba(255,255,255,.08)',position:'sticky',top:0,zIndex:100}}>
      <div style={{maxWidth:1280,margin:'0 auto',display:'flex',alignItems:'center',gap:4,padding:'0 20px',height:52,overflowX:'auto'}}>
        {NAV.map(n=>(
          <Link key={n.href} href={n.href} style={{fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:500,padding:'6px 12px',borderRadius:8,whiteSpace:'nowrap',textDecoration:'none',transition:'all .15s',background:path===n.href?'var(--accent)':'transparent',color:path===n.href?'white':'rgba(255,255,255,.55)'}}>
            {n.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
