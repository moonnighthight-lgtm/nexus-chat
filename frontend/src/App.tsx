import { useEffect, useState } from 'react'
import { useAuth } from '@/stores/auth'
import { useUI } from '@/stores/ui'
import Landing from '@/pages/Landing'
import AuthPage from '@/pages/AuthPage'
import MainApp, { Loader } from '@/pages/MainApp'

export default function App() {
  const { me, loading, init } = useAuth()
  const initUI = useUI((s) => s.initUI)
  const [showAuth, setShowAuth] = useState(false)

  useEffect(() => {
    initUI()
    void init()
  }, [init, initUI])

  // Tangkap token dari redirect Google OAuth
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const token = params.get('token')
    if (token) {
      localStorage.setItem('nx_token', token)
      params.delete('token')
      history.replaceState(null, '', location.pathname)
      void init()
    }
  }, [init])

  if (loading) return <Loader />
  if (me) return <MainApp />
  if (showAuth) return <AuthPage onGoogle={() => { location.href = '/api/auth/google' }} />
  return <Landing onEnter={() => setShowAuth(true)} />
}
