"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/src/db";
import { activityLog, contacts, igAccounts } from "@/src/db/schema";
import {
  deleteComment,
  postPublicReply,
  sendDirectMessage,
  setCommentHidden,
} from "@/src/lib/instagram";

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

async function accountForEvent(eventId: string) {
  const db = getDb();
  const [row] = await db
    .select({ event: activityLog, account: igAccounts, contact: contacts })
    .from(activityLog)
    .innerJoin(igAccounts, eq(activityLog.igAccountId, igAccounts.id))
    .leftJoin(contacts, eq(activityLog.contactId, contacts.id))
    .where(eq(activityLog.id, eventId))
    .limit(1);
  if (!row?.account.accessToken) throw new Error("Connected account or access token not found.");
  return { db, ...row, accessToken: row.account.accessToken };
}

async function finish(eventType: string, source: Awaited<ReturnType<typeof accountForEvent>>, detail: string) {
  await source.db.insert(activityLog).values({
    igAccountId: source.account.id,
    contactId: source.contact?.id,
    eventType,
    igCommentId: source.event.igCommentId,
    commentText: source.event.commentText,
    detail,
  });
  revalidatePath("/app-review");
  revalidatePath("/activity");
  redirect("/app-review?done=1");
}

export async function replyToComment(formData: FormData) {
  const source = await accountForEvent(value(formData, "eventId"));
  const message = value(formData, "message");
  if (!source.event.igCommentId || !message) throw new Error("Comment and reply are required.");
  await postPublicReply(source.accessToken, source.event.igCommentId, message);
  await finish("reply_posted", source, message);
}

export async function hideComment(formData: FormData) {
  const source = await accountForEvent(value(formData, "eventId"));
  if (!source.event.igCommentId) throw new Error("Comment not found.");
  await setCommentHidden(source.accessToken, source.event.igCommentId, true);
  await finish("comment_hidden", source, "Hidden from the App Review screen");
}

export async function unhideComment(formData: FormData) {
  const source = await accountForEvent(value(formData, "eventId"));
  if (!source.event.igCommentId) throw new Error("Comment not found.");
  await setCommentHidden(source.accessToken, source.event.igCommentId, false);
  await finish("comment_unhidden", source, "Unhidden from the App Review screen");
}

export async function removeComment(formData: FormData) {
  const source = await accountForEvent(value(formData, "eventId"));
  if (!source.event.igCommentId) throw new Error("Comment not found.");
  await deleteComment(source.accessToken, source.event.igCommentId);
  await finish("comment_deleted", source, "Deleted from the App Review screen");
}

export async function replyToDirectMessage(formData: FormData) {
  const source = await accountForEvent(value(formData, "eventId"));
  const message = value(formData, "message");
  const recipientId = source.contact?.igUserId;
  if (!recipientId || !message) throw new Error("Conversation and reply are required.");
  await sendDirectMessage(source.accessToken, source.account.igUserId, recipientId, message);
  await source.db
    .update(contacts)
    .set({ lastContactedAt: new Date() })
    .where(and(eq(contacts.id, source.contact!.id), eq(contacts.igAccountId, source.account.id)));
  await finish("dm_sent", source, message);
}
