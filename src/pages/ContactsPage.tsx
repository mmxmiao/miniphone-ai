import { MessageCircle, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { PageHeader } from '@/components/shell/PageHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useChatStore } from '@/stores/chatStore'

export function ContactsPage() {
  const contacts = useChatStore((s) => s.contacts)
  const conversations = useChatStore((s) => s.conversations)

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
          <Link
            to="/contacts/new"
            aria-label="新建角色"
            title="新建角色"
            className="flex size-9 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-secondary active:scale-95"
          >
            <Plus className="size-5 stroke-[1.9]" />
          </Link>
        }
      />

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 px-4 pb-6">
          {contacts.map((contact) => {
            const conv = conversations.find((c) => c.contactId === contact.id)
            const target = conv ? `/chat/${conv.id}` : `/chat/${contact.id}`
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
