ALTER TABLE public.priorities ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.pawn_items ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.vault_notes ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_priorities_user_deleted ON public.priorities(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_tasks_user_deleted ON public.tasks(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_pawn_user_deleted ON public.pawn_items(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_vault_notes_user_deleted ON public.vault_notes(user_id, deleted_at);