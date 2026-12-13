export type PublicUser = {
  id: string
  unique_id: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  status: 'online' | 'idle' | 'dnd' | 'offline'
  friendshipStatus?: 'pending' | 'accepted'
  direction?: 'incoming' | 'outgoing'
  friendshipId?: string
}

export type SerializedMessage = {
  id: string
  conversationId: string
  senderId: string
  senderName: string
  senderAvatar: string | null
  replyToId: string | null
  replyPreview: string | null
  type: 'text' | 'image' | 'video' | 'file' | 'voice' | 'system' | 'call'
  content: string
  file: { id: string; name: string; mimeType: string; size: number } | null
  editedAt: number | null
  deletedAt: number | null
  createdAt: number
  reactions: { emoji: string; users: string[] }[]
}

export type FriendWithMeta = PublicUser & {
  friendshipId: string
  friendshipStatus: 'pending' | 'accepted'
  direction: 'incoming' | 'outgoing'
}
