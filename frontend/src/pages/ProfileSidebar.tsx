import { useState } from 'react'
import { motion } from 'framer-motion'
import { Users, Settings, LogOut, Circle } from 'lucide-react'
import { useAuth } from '@/stores/auth'
import { Avatar, statusColor } from '@/pages/FriendsPanel'
import FriendsPanel from '@/pages/FriendsPanel'
import ServersPanel from '@/pages/ServersPanel'

const STATUSES = ['online', 'idle', 'dnd', 'offline'] as const

export default function ProfileSidebar() {
  const { me, logout, setMe } = useAuth()
  const [showStatus, setShowStatus] = useState(false)

  async function changeStatus(s: (typeof STATUSES)[number]) {
    setShowStatus(false)
    if (!me) return
    setMe({ ...me, status: s })
    await fetch('/api/chat/presence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('nx_token')}`,
      },
      credentials: 'include',
      body: JSON.stringify({ status: s }),
    }).catch(() => undefined)
  }

  return (
    <div className="glass-strong flex h-full w-72 flex-col border-r border-white/10">
      {/* Profile */}
      <div className="relative border-b border-white/10 p-4">
        <div className="flex items-center gap-3">
          {me && <Avatar user={me} size={44} />}
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-white">{me?.display_name}</div>
            <div className="font-mono text-xs text-neon-blue">{me?.unique_id}</div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => setShowStatus(!showStatus)}
            className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs capitalize text-slate-300 hover:bg-white/10"
          >
            <Circle className="h-2.5 w-2.5" fill={statusColor(me?.status)} stroke="none" />
            {me?.status === 'dnd' ? 'Do Not Disturb' : me?.status}
          </button>
        </div>

        {showStatus && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="glass absolute left-4 right-4 top-full z-20 mt-1 rounded-xl p-1">
            {STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => void changeStatus(s)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm capitalize text-slate-300 hover:bg-white/10"
              >
                <Circle className="h-2.5 w-2.5" fill={statusColor(s)} stroke="none" />
                {s === 'dnd' ? 'Do Not Disturb' : s}
              </button>
            ))}
          </motion.div>
        )}
      </div>

      {/* Panels */}
      <div className="flex-1 overflow-y-auto">
        <div className="border-b border-white/10">
          <ServersPanel onOpenChannel={() => undefined} />
        </div>
        <div className="flex-1">
          <FriendsPanel />
        </div>
      </div>

      {/* Footer */}
      <div className="flex gap-1 border-t border-white/10 p-2">
        <button className="btn-ghost flex-1 text-xs" title="Pengaturan">
          <Settings className="h-4 w-4" />
          Pengaturan
        </button>
        <button onClick={() => void logout()} className="btn-ghost flex-1 text-xs text-red-400 hover:bg-red-500/10" title="Keluar">
          <LogOut className="h-4 w-4" />
          Keluar
        </button>
      </div>
    </div>
  )
}

export function UsersIcon() {
  return <Users className="h-4 w-4" />
}
