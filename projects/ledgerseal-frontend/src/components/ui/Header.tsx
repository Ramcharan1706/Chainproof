import { NavLink, useLocation } from 'react-router-dom'
import { useWallet } from '@txnlab/use-wallet-react'
import { ellipseAddress } from '../../utils/ellipseAddress'
import { useEffect, useState, ReactNode } from 'react'
import ConnectWalletModal from '../ConnectWalletModal'
import { ShieldCheckIcon, Squares2X2Icon, DocumentPlusIcon, MagnifyingGlassIcon, ClockIcon, RectangleStackIcon, ClipboardDocumentListIcon, ArrowsRightLeftIcon, DocumentTextIcon, Cog6ToothIcon, WalletIcon, Bars3Icon, XMarkIcon, BeakerIcon, ChevronRightIcon } from '@heroicons/react/24/outline'

const groups = [
  {title:'Workspace', items:[{path:'/', label:'Overview', icon:Squares2X2Icon},{path:'/upload',label:'Register evidence',icon:DocumentPlusIcon},{path:'/history',label:'Evidence registry',icon:RectangleStackIcon}]},
  {title:'Verification', items:[{path:'/verify',label:'Verify evidence',icon:MagnifyingGlassIcon},{path:'/chain',label:'Chain of custody',icon:ClockIcon},{path:'/logs',label:'Verification logs',icon:ClipboardDocumentListIcon}]},
  {title:'Operations',items:[{path:'/transfer',label:'Transfer custody',icon:ArrowsRightLeftIcon},{path:'/certificate',label:'Certificates',icon:DocumentTextIcon},{path:'/tamper',label:'Tamper lab',icon:BeakerIcon},{path:'/settings',label:'Settings',icon:Cog6ToothIcon}]}
]
export default function Header({children,hiddenPaths=[],hideNavigation=false,accountActions}:{children:ReactNode;hiddenPaths?:string[];hideNavigation?:boolean;accountActions?:ReactNode}){
  const {activeAddress}=useWallet()
  const location=useLocation()
  const [menuOpen,setMenuOpen]=useState(false)
  const [walletOpen,setWalletOpen]=useState(false)
  useEffect(()=>setMenuOpen(false),[location.pathname])
  useEffect(()=>{
    if(!menuOpen)return
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenuOpen(false)}
    window.addEventListener('keydown',close)
    return()=>window.removeEventListener('keydown',close)
  },[menuOpen])
  const brand=<NavLink to="/" className="brand-link" aria-label="ChainProof home"><span className="brand-mark"><ShieldCheckIcon className="w-6 h-6"/></span><span className="brand-name">Chain<span>Proof</span></span></NavLink>
  const nav=<nav aria-label="Main navigation">{groups.map(group=>{
    const items=group.items.filter(item=>!hiddenPaths.includes(item.path))
    return items.length>0&&<div key={group.title} className="nav-group"><p className="nav-group-title">{group.title}</p>{items.map(({path,label,icon:Icon})=><NavLink key={path} to={path} end={path==='/'} onClick={()=>setMenuOpen(false)} className={({isActive})=>'nav-link '+(isActive?'nav-link-active':'')}><Icon className="w-[18px] h-[18px]" aria-hidden="true"/><span>{label}</span></NavLink>)}</div>
  })}</nav>
  const label=location.pathname.startsWith('/detail/')?'Evidence details':groups.flatMap(g=>g.items).find(x=>x.path==='/'?location.pathname==='/':location.pathname.startsWith(x.path))?.label||'Workspace'
  return <div className={'app-shell '+(hideNavigation?'public-shell':'')}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {!hideNavigation&&<aside className="desktop-sidebar hidden lg:flex flex-col"><div className="px-2">{brand}<p className="hint mt-2">Digital evidence workspace</p></div><div className="mt-8 flex-1 overflow-y-auto min-h-0">{nav}</div><div className="sidebar-footer"><div className="flex items-center gap-2 text-sm font-semibold"><span className="w-2 h-2 bg-teal-300 rounded-full"/>Algorand TestNet</div><p className="hint mt-1">Demo network · synthetic files only</p></div></aside>}
    <div className="min-w-0">
      <header className="app-topbar">
        <div className={hideNavigation?'flex items-center gap-2':'flex items-center gap-2 lg:hidden'}>
          {!hideNavigation&&<button type="button" className="icon-button" aria-label={menuOpen?'Close menu':'Open menu'} aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen?<XMarkIcon className="w-5 h-5"/>:<Bars3Icon className="w-5 h-5"/>}</button>}
          {brand}
        </div>
        {!hideNavigation&&<div className="hidden lg:flex items-center gap-2 text-sm text-slate-400"><span>Workspace</span><ChevronRightIcon className="w-4 h-4"/><span className="text-slate-100 font-medium">{label}</span></div>}
        {hideNavigation&&<span className="ml-auto hidden md:inline-flex pill pill-neutral">Algorand TestNet</span>}
        <div className="flex items-center gap-2 ml-auto min-w-0">{accountActions}<button type="button" className="wallet-button" onClick={()=>setWalletOpen(true)} aria-label={activeAddress?'Manage connected wallet':'Connect wallet'} title={activeAddress||'Connect wallet'}><WalletIcon className="w-5 h-5"/><span className="hidden sm:block truncate">{activeAddress?ellipseAddress(activeAddress,5):'Connect wallet'}</span><span className="sm:hidden">{activeAddress?'Wallet':'Connect'}</span>{activeAddress&&<span className="w-2 h-2 rounded-full bg-teal-300"/>}</button></div>
      </header>
      {!hideNavigation&&menuOpen&&<div className="mobile-navigation lg:hidden">{nav}</div>}
      <main id="main-content" className="app-content">{children}</main>
    </div>
    <ConnectWalletModal isOpen={walletOpen} onClose={()=>setWalletOpen(false)}/>
  </div>
}
