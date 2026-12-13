import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { authRoutes } from './routes/auth'
import { usersRoutes } from './routes/users'
import { friendsRoutes } from './routes/friends'
import { chatRoutes } from './routes/chat'
import { serversRoutes } from './routes/servers'
import { filesRoutes } from './routes/files'
import { authMiddleware } from './middleware/auth'
import { rateLimit } from './middleware/rateLimit'
import { ChatRoom } from './durable-objects/ChatRoom'
import { Presence } from './durable-objects/Presence'
import type { Env } from './types'

export { ChatRoom, Presence }

const app = new Hono<{ Bindings: Env }>()

// CORS ketat — hanya APP_URL yang diizinkan
app.use('/api/*', async (c, next) => {
  const corsMw = cors({
    origin: [c.env.APP_URL],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 86400,
  })
  return corsMw(c, next)
})

app.use('/api/*', logger())

// Auth tanpa login
app.route('/api/auth', authRoutes)

// Semua route di bawah wajib login
app.use('/api/*', async (c, next) => {
  if (c.req.path.startsWith('/api/auth')) return next()
  await authMiddleware(c as never, next)
})

app.use('/api/auth/*', rateLimit(20, 60_000))
app.use('/api/files/*', rateLimit(30, 60_000))

app.route('/api/users', usersRoutes)
app.route('/api/friends', friendsRoutes)
app.route('/api/chat', chatRoutes)
app.route('/api/servers', serversRoutes)
app.route('/api/files', filesRoutes)

// WebSocket endpoint (Durable Objects)
app.get('/api/ws/:conversationId', async (c) => {
  const convId = c.req.param('conversationId')
  const userId = c.get('userId' as never) as string | undefined

  if (c.req.header('Upgrade') !== 'websocket') {
    return c.json({ error: 'WebSocket diperlukan' }, 400)
  }

  const id = c.env.CHAT_ROOM.idFromName(convId)
  const stub = c.env.CHAT_ROOM.get(id)
  const url = new URL(c.req.url)
  url.searchParams.set('conversationId', convId)
  url.searchParams.set('userId', userId ?? '')
  return stub.fetch(url.toString(), c.req.raw)
})

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: 'Not found' }, 404)
  }
  return c.env.ASSETS.fetch(c.req.raw)
})

app.onError((err, c) => {
  console.error('Unhandled error:', err)
  return c.json({ error: 'Terjadi kesalahan internal' }, 500)
})

export default app
