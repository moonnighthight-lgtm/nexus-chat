import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Hash, Volume2, Crown, Trash2, MessageSquare } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/stores/auth'

type Server = { id: string; name: string; role?: string; owner_id: string }
type Channel = { id: string; name: string; type: 'text' | 'voice' }

export default function ServersPanel({ onOpenChannel }: { onOpenChannel: (conversationId: string, name: string) => void }) {
  const me = useAuth((s) => s.me)
  const [servers, setServers] = useState<Server[]>([])
  const [activeServer, setActiveServer] = useState<string | null>(null)
  const [channels, setChannels] = useState<Channel[]>([])
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newChannel, setNewChannel] = useState('')

  async function load() {
    const data = await api<{ servers: Server[] }>('/api/servers')
    setServers(data.servers)
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (!activeServer) return
    void (async () => {
      const data = await api<{ channels: Channel[] }>(`/api/servers/${activeServer}/channels`)
      setChannels(data.channels)
    })()
  }, [activeServer])

  async function createServer() {
    if (!newName.trim()) return
    const data = await api<{ serverId: string }>('/api/servers', { method: 'POST', json: { name: newName.trim() } })
    setNewName('')
    setCreating(false)
    await load()
    setActiveServer(data.serverId)
  }

  async function createChannel(type: 'text' | 'voice') {
    if (!activeServer || !newChannel.trim()) return
    await api(`/api/servers/${activeServer}/channels`, { method: 'POST', json: { name: newChannel.trim(), type } })
    setNewChannel('')
    const data = await api<{ channels: Channel[] }>(`/api/servers/${activeServer}/channels`)
    setChannels(data.channels)
  }

  return (
    <div className="flex h-full flex-col p-3">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Server Anda</h3>
        <button onClick={() => setCreating(true)} className="btn-ghost p-1.5">
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {creating && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="glass mb-3 rounded-xl p-3">
          <input
            className="input-glass text-xs"
            placeholder="Nama server baru"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createServer()}
            autoFocus
          />
          <div className="mt-2 flex gap-2">
            <button onClick={createServer} className="btn-neon flex-1 px-2 py-1.5 text-xs">Buat</button>
            <button onClick={() => setCreating(false)} className="btn-ghost text-xs">Batal</button>
          </div>
        </motion.div>
      )}

      <div className="mb-3 space-y-1">
        {servers.map((s) => (
          <button
            key={s.id}
            onClick={() => setActiveServer(s.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${
              activeServer === s.id ? 'bg-neon-blue/15 text-neon-blue' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Hash className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">{s.name}</span>
            {s.owner_id === me?.id && <Crown className="ml-auto h-3.5 w-3.5 text-amber-400" />}
          </button>
        ))}
        {servers.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-slate-500">Belum ada server. Buat satu untuk mulai.</p>
        )}
      </div>

      {activeServer && (
        <div className="flex-1 overflow-y-auto border-t border-white/10 pt-3">
          <h4 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Channel</h4>
          {channels.map((ch) => (
            <button
              key={ch.id}
              onClick={() => onOpenChannel(`srv-${activeServer}`, ch.name)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
            >
              {ch.type === 'text' ? <MessageSquare className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="truncate">{ch.name}</span>
            </button>
          ))}

          <div className="mt-3 flex gap-2">
            <input
              className="input-glass text-xs"
              placeholder="Channel baru"
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value)}
            />
            <button onClick={() => createChannel('text')} className="btn-ghost p-1.5" title="Text channel">
              <Hash className="h-4 w-4" />
            </button>
            <button onClick={() => createChannel('voice')} className="btn-ghost p-1.5" title="Voice channel">
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={async () => {
              if (!confirm('Hapus server ini?')) return
              await api(`/api/servers/${activeServer}`, { method: 'DELETE' })
              setActiveServer(null)
              await load()
            }}
            className="mt-4 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-400 hover:bg-red-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus server
          </button>
        </div>
      )}
    </div>
  )
}
