import { MessageCircle } from 'lucide-react'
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
      />

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 px-4 pb-6">
          {contacts.map((contact) => {
            const conv = conversations.find((c) => c.contactId === contact.id)
            const content = (
              <>
                <ContactAvatar contact={contact} size="md" showOnline />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                    {contact.name}
                    {contact.age ? (
                      <span className="font-normal text-foreground/75">
                        , {contact.age}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">
                    {contact.bio}
                  </p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors group-active:bg-accent group-active:text-primary">
                  <MessageCircle className="size-[17px] stroke-[1.8]" />
                </span>
              </>
            )

            return conv ? (
              <Link
                key={contact.id}
                to={`/chat/${conv.id}`}
                className="group flex items-center gap-3.5 rounded-2xl px-2 py-3 transition-colors active:bg-secondary/80"
              >
                {content}
              </Link>
            ) : (
              <div
                key={contact.id}
                className="flex items-center gap-3.5 rounded-2xl px-2 py-3"
              >
                {content}
              </div>
            )
          })}
        </div>
      </ScrollArea>
    </div>
  )
}