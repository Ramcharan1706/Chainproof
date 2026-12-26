import { Outlet, useLocation, Link } from 'react-router-dom'
import Header from './Header'
import { useWalletSession } from '../../auth/WalletSession'
import Landing from '../../auth/Landing'
import { ErrorState,PageHeader,Panel } from './Primitives'

export default function Layout() {
  const { identity, busy, signOut, error } = useWalletSession()
  const location = useLocation()
  const restricted = identity?.role === 'verifier' && ['/upload', '/transfer'].includes(location.pathname)
  return <Header hideNavigation={!identity} hiddenPaths={identity?.role === 'verifier' ? ['/upload', '/transfer'] : []} accountActions={identity && <><span className="hidden sm:inline text-xs text-slate-400 capitalize">{identity.role}</span><button type="button" className="btn-outline !min-h-10 !px-3 !py-2" disabled={busy} onClick={() => void signOut()}>Sign out</button></>}>
    {identity && error && <div className="mb-4"><ErrorState message={error}/></div>}
    {!identity ? <Landing /> : restricted ? <section className="page"><PageHeader title="Verifier access" description="This role cannot register or transfer evidence."/><Panel><Link to="/verify" className="btn-primary">Verify a file</Link></Panel></section> : <Outlet key={identity.address} context={{ canRegister: identity.role !== 'verifier' }} />}
  </Header>
}
