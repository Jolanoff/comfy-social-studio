export type Draft = {
  id: number
  title: string
  caption: string
  hashtags: string
  tone: string
  status: string
  target_platforms: string[]
  scheduled_for: string | null
  image_url?: string | null
  generation_mode?: string | null
  generation_reason?: string | null
  raw_prompt?: string | null
  enhanced_prompt?: string | null
  negative_prompt?: string | null
  is_favorite?: boolean
  requires_review?: boolean
  created_at?: string
  updated_at?: string
}
+
+export type PlatformConnection = {
+  platform: string
+  connected: boolean
+  account_label?: string | null
+  account_handle?: string | null
+  last_synced_at?: string | null
+  message?: string | null
+}
 
 export type SavedCharacter = {
@@
 export type PersistedPromptState = {
   selectedThemeId: string
   rawPrompt: string
   negativePrompt: string
 }
 
-export type ActiveView = 'gallery' | 'favorites' | 'characters'
+export type ActiveView = 'gallery' | 'favorites' | 'characters' | 'schedule'

export type SavedCharacter = {
  id: number
  name: string
  positive_prompt: string
  negative_prompt?: string | null
  notes?: string | null
  preview_image_url?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export type PersistedPromptState = {
  selectedThemeId: string
  rawPrompt: string
  negativePrompt: string
}

export type ActiveView = 'gallery' | 'favorites' | 'characters'
