import type{Metadata}from'next'
import{DM_Sans,DM_Mono,Fraunces}from'next/font/google'
import'./globals.css'
import Navigation from'@/components/ui/Navigation'

const dmSans=DM_Sans({subsets:['latin'],variable:'--font-sans'})
const dmMono=DM_Mono({subsets:['latin'],weight:['400','500'],variable:'--font-mono'})
const fraunces=Fraunces({subsets:['latin'],variable:'--font-serif'})

export const metadata:Metadata={title:'Pooja Dry Fruit — Seller Dashboard',description:'Amazon pricing & listing tools'}

export default function RootLayout({children}:{children:React.ReactNode}){
  return(
    <html lang="en" className={`${dmSans.variable} ${dmMono.variable} ${fraunces.variable}`}>
      <body>
        <div style={{position:'relative',zIndex:1}}>
          <Navigation/>
          <main>{children}</main>
        </div>
      </body>
    </html>
  )
}