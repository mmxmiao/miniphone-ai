import { FileUp, MessageCircle, Plus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { PageHeader } from '@/components/shell/PageHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useChatStore } from '@/stores/chatStore'

export function ContactsPage() {
  const navigate = useNavigate()
  const cardInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const contacts = useChatStore((s) => s.contacts)
  const conversations = useChatStore((s) => s.conversations)
  const importCharacterFromCard = useChatStore((s) => s.importCharacterFromCard)

  const latestConvByContact = useMemo(() => {
    const map = new Map<string, string>()
    const byRecent = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)
    for (const conv of byRecent) {
      if (!map.has(conv.contactId)) {
        map.set(conv.contactId, conv.id)
      }
    }
    return map
  }, [conversations])

  async function handleCardFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportError(null)
    try {
      const { conversationId } = await importCharacterFromCard(file)
      navigate(`/chat/${conversationId}`)
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '导入角色卡失败')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <PageHeader
        title="联系人"
        badge={
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[12px] leading-none font-medium text-muted-foreground">
            {contacts.length} 位
          </span>
        }
        trailing={
          <div className="flex items-center gap-1">
            <input
              ref={cardInputRef}
              type="file"
              accept=".png,.json,image/png,application/json"
              className="hidden"
              onChange={handleCardFileChange}
            />
            <button
              type="button"
              onClick={() => cardInputRef.current?.click()}
              aria-label="导入酒馆角色卡"
              title="导入酒馆 PNG / JSON 角色卡"
              className="flex h-8 items-center gap-1 rounded-full bg-secondary px-3 text-[12.5px] font-medium text-foreground/85 transition-colors hover:bg-secondary/80 active:scale-95"
            >
              <FileUp className="size-3.5 stroke-[2]" />
              导卡
            </button>
            <Link
              to="/contacts/new"
              aria-label="新建角色"
              title="新建角色"
              className="flex size-9 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-secondary active:scale-95"
            >
              <Plus className="size-5 stroke-[1.9]" />
            </Link>
          </div>
        }
      />

      {importError ? (
        <div className="mx-6 mb-2 rounded-2xl bg-destructive/[0.08] px-4 py-2.5 text-[12.5px] text-destructive">
          {importError}
        </div>
      ) : null}

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 px-4 pb-6">
          {contacts.map((contact) => {
            const latestConvId = latestConvByContact.get(contact.id)
            const target = contact.isAssistant
              ? '/chat/assistant/new'
              : latestConvId
                ? `/chat/${latestConvId}`
                : `/chat/${contact.id}`
            return (
              <Link
                key={contact.id}
                to={target}
                className="group flex items-center gap-3.5 rounded-2xl px-2 py-3 transition-colors active:bg-secondary/80"
              >
                <ContactAvatar contact={contact} size="md" showOnline />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                      {contact.name}
                    </p>
                    {contact.isAssistant ? (
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        助手
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">
                    {contact.bio}
                  </p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors group-active:bg-accent group-active:text-primary">
                  <MessageCircle className="size-[17px] stroke-[1.8]" />
                </span>
              </Link>
            )
          })}
        </div>
      </ScrollArea>
    </div>
  )
}
