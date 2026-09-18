// API Response wrapper
export type ApiResponse<T> = {
  data: T
  error?: never
} | {
  data?: never
  error: string
}

// Health
export type HealthResponse = {
  status: 'ok'
  environment: string
  database: string
  userCount: number
  timestamp: string
}

// User
export type User = {
  id: number
  email: string
  username: string
  displayName: string | null
  avatarUrl: string | null
  role: 'user' | 'moderator' | 'superadmin'
  createdAt: string
}

// Category
export type Category = {
  id: number
  name: string
  slug: string
  description: string | null
  rules: string | null
  sortOrder: number
}

// Thread
export type Thread = {
  id: number
  categoryId: number
  userId: number
  title: string
  viewCount: number
  isPinned: boolean
  isLocked: boolean
  createdAt: string
  updatedAt: string
}

// Post
export type Post = {
  id: number
  threadId: number
  userId: number
  content: string
  parentPostId: number | null
  createdAt: string
  updatedAt: string
}

// Reaction
export type ReactionType = 'like' | 'dislike'

export type ReactionResponse = {
  action: 'added' | 'removed' | 'switched'
  postId: number
  likes: number
  dislikes: number
}

export type ReactionCounts = {
  postId: number
  likes: number
  dislikes: number
  myReaction: ReactionType | null
}

// Notification
export type NotificationType = 'reply' | 'like' | 'mention'

export type Notification = {
  id: number
  userId: number
  type: NotificationType
  content: string
  isRead: boolean
  createdAt: string
}

// Auth request/response types
export type RegisterRequest = {
  email: string
  username: string
  password: string
}

export type LoginRequest = {
  email: string
  password: string
}

export type AuthResponse = {
  user: User
  token: string
}

export type UpdateProfileRequest = {
  username?: string
  currentPassword?: string
  newPassword?: string
}

export type CreateThreadRequest = {
  categoryId: number
  title: string
  content: string  // first post content
}

export type CreatePostRequest = {
  threadId: number
  content: string
  parentPostId?: number
}

export type ThreadListItem = Thread & {
  authorUsername: string
  authorDisplayName: string | null
  authorAvatarUrl: string | null
  replyCount: number
}

export type ThreadDetail = Thread & {
  authorUsername: string
  authorDisplayName: string | null
  authorAvatarUrl: string | null
  categoryName: string
  categorySlug: string
  replyCount: number
  firstPostContent?: string
}

export type PostWithAuthor = Post & {
  authorUsername: string
  authorDisplayName: string | null
  authorAvatarUrl: string | null
  authorRole: 'user' | 'moderator' | 'superadmin'
}

export type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}
