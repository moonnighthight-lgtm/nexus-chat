export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  FILES: R2Bucket;
  CHAT_ROOM: DurableObjectNamespace;
  PRESENCE: DurableObjectNamespace;
  JWT_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  TURN_SECRET?: string;
  APP_URL: string;
  GOOGLE_REDIRECT_URI: string;
}

export type UserRow = {
  id: string
  unique_id: string
  email: string
  password_hash: string | null
  google_sub: string | null
  display_name: string
  avatar_url: string | null
  bio: string | null
  status: PresenceStatus
  last_seen_at: number | null
  created_at: number
}

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline'

export type PublicUser = {
  id: string
  unique_id: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  status: PresenceStatus
}

export type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  status: 'pending' | 'accepted' | 'blocked'
  created_at: number
}

export type ConversationRow = {
  id: string
  type: 'dm' | 'group' | 'server'
  name: string | null
  icon_url: string | null
  owner_id: string | null
  server_id: string | null
  created_at: number
}

export type MessageRow = {
  id: string
  conversation_id: string
  sender_id: string
  reply_to_id: string | null
  type: 'text' | 'image' | 'video' | 'file' | 'voice' | 'system' | 'call'
  content: string
  file_id: string | null
  edited_at: number | null
  deleted_at: number | null
  created_at: number
}

export type FileRow = {
  id: string
  r2_key: string
  owner_id: string
  name: string
  mime_type: string
  size: number
  created_at: number
}

export type ServerRow = {
  id: string
  name: string
  icon_url: string | null
  owner_id: string
  created_at: number
}

export type ChannelRow = {
  id: string
  server_id: string
  name: string
  type: 'text' | 'voice'
  position: number
  created_at: number
}

// Real-time messages (Durable Objects)
// RTCIceCandidateInit ada di lib DOM; deklarasikan minimal untuk Workers env
type RTCIceCandidateInitShim = { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null }

export type WSInbound =
  | { type: 'typing'; conversationId: string }
  | { type: 'join'; conversationId: string }
  | { type: 'leave'; conversationId: string }
  | { type: 'presence'; status: PresenceStatus }
  | { type: 'signal'; conversationId: string; payload: SignalPayload }
  | { type: 'call'; conversationId: string; call: CallSignal }
  | { type: 'ping' }

export type SignalPayload =
  | { kind: 'offer'; sdp: string; from: string }
  | { kind: 'answer'; sdp: string; from: string }
  | { kind: 'candidate'; candidate: RTCIceCandidateInitShim; from: string }
  | { kind: 'end'; from: string }

export type CallSignal = {
  action: 'ringing' | 'accept' | 'decline' | 'end'
  callId: string
  video: boolean
  from?: string
}

export type WSOutbound =
  | { type: 'message'; message: SerializedMessage }
  | { type: 'message_updated'; message: SerializedMessage }
  | { type: 'message_deleted'; conversationId: string; messageId: string }
  | { type: 'reaction'; conversationId: string; messageId: string; emojis: string[] }
  | { type: 'typing'; conversationId: string; userId: string; displayName: string }
  | { type: 'presence'; userId: string; status: PresenceStatus }
  | { type: 'signal'; conversationId: string; payload: SignalPayload }
  | { type: 'call'; conversationId: string; call: CallSignal }
  | { type: 'pong' }

export type SerializedMessage = {
  id: string
  conversationId: string
  senderId: string
  senderName: string
  senderAvatar: string | null
  replyToId: string | null
  replyPreview: string | null
  type: MessageRow['type']
  content: string
  file: { id: string; name: string; mimeType: string; size: number } | null
  editedAt: number | null
  deletedAt: number | null
  createdAt: number
  reactions: { emoji: string; users: string[] }[]
}
