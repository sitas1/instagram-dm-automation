import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/src/db";
import { activityLog, contacts, igAccounts } from "@/src/db/schema";
import { PageHeader } from "../_components/PageHeader";
import { DataCard } from "../_components/DataCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  hideComment,
  removeComment,
  replyToComment,
  replyToDirectMessage,
  unhideComment,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function AppReviewPage({ searchParams }: { searchParams: Promise<{ connected?: string; connect_error?: string; connect_warning?: string; done?: string }> }) {
  const params = await searchParams;
  const db = getDb();
  const rows = await db
    .select({ event: activityLog, account: igAccounts, contact: contacts })
    .from(activityLog)
    .innerJoin(igAccounts, eq(activityLog.igAccountId, igAccounts.id))
    .leftJoin(contacts, eq(activityLog.contactId, contacts.id))
    .where(inArray(activityLog.eventType, ["comment_received", "dm_received"]))
    .orderBy(desc(activityLog.createdAt))
    .limit(30);
  const comments = rows.filter((row) => row.event.eventType === "comment_received");
  const messages = rows.filter((row) => row.event.eventType === "dm_received");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="App Review"
        description="Review real Instagram comments and direct messages received by the connected professional account."
      />

      <DataCard title="Connect Instagram">
        <div className="flex flex-col gap-3 p-5">
          <p className="text-sm text-muted-foreground">Connect the Instagram professional account with Facebook Login and grant access to profile and media, comments, and messages.</p>
          {params.connected ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Connected @{params.connected}. {params.connect_warning ? "The account is connected, but webhook subscription needs attention." : "Comment and message webhooks are subscribed."}</p> : null}
          {params.connect_error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Instagram connection was not completed ({params.connect_error.replaceAll("_", " ")}). Check the app configuration and try again.</p> : null}
          <div><Button asChild><a href="/api/instagram/connect">Connect Instagram</a></Button></div>
        </div>
      </DataCard>

      <DataCard title="Direct messages inbox">
        <div className="flex flex-col divide-y">
          {messages.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No direct message received yet. Send a DM to the connected professional account and refresh this page.</p>
          ) : messages.map(({ event, account, contact }) => (
            <article key={event.id} className="flex flex-col gap-3 p-5">
              <p className="text-sm"><strong>@{contact?.igUsername ?? "Instagram customer"}</strong> to @{account.username ?? "connected account"}</p>
              <p className="rounded-lg bg-muted p-3 text-sm">{event.commentText}</p>
              <form action={replyToDirectMessage} className="flex gap-2">
                <input type="hidden" name="eventId" value={event.id} />
                <Input name="message" required placeholder="Type a reply to this customer" />
                <Button type="submit">Send reply</Button>
              </form>
            </article>
          ))}
        </div>
      </DataCard>

      <DataCard title="Comment moderation">
        <div className="flex flex-col divide-y">
          {comments.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No comment received yet. Comment on a post from a second account and refresh this page.</p>
          ) : comments.map(({ event, account, contact }) => (
            <article key={event.id} className="flex flex-col gap-3 p-5">
              <p className="text-sm"><strong>@{contact?.igUsername ?? "Instagram customer"}</strong> commented on @{account.username ?? "connected account"}</p>
              <p className="rounded-lg bg-muted p-3 text-sm">{event.commentText}</p>
              <form action={replyToComment} className="flex gap-2">
                <input type="hidden" name="eventId" value={event.id} />
                <Input name="message" required placeholder="Type a public reply" />
                <Button type="submit">Reply</Button>
              </form>
              <div className="flex flex-wrap gap-2">
                <form action={hideComment}><input type="hidden" name="eventId" value={event.id} /><Button type="submit" variant="outline">Hide comment</Button></form>
                <form action={unhideComment}><input type="hidden" name="eventId" value={event.id} /><Button type="submit" variant="outline">Unhide comment</Button></form>
                <form action={removeComment}><input type="hidden" name="eventId" value={event.id} /><Button type="submit" variant="destructive">Delete comment</Button></form>
              </div>
            </article>
          ))}
        </div>
      </DataCard>
    </div>
  );
}
