import { listActiveChats } from "./db/chats";
import { sendDigest } from "./digest";
import { isDueForDelivery } from "./schedule/time";
import { TelegramClient } from "./telegram/api";

export async function runScheduledDigests(
  env: Env,
  now: Date = new Date(),
): Promise<{ due: number; sent: number; errors: number }> {
  const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
  const chats = await listActiveChats(env.DB);
  let due = 0;
  let sent = 0;
  let errors = 0;

  for (const chat of chats) {
    const shouldSend = isDueForDelivery({
      now,
      timeZone: chat.timezone,
      sendTime: chat.send_time,
      lastSentDate: chat.last_sent_date,
      windowMinutes: 5,
    });

    if (!shouldSend) continue;
    due += 1;

    try {
      await sendDigest(env, tg, chat, { markSentDate: true });
      sent += 1;
    } catch (err) {
      errors += 1;
      console.error(
        JSON.stringify({
          msg: "digest_failed",
          chat_id: chat.chat_id,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  console.log(
    JSON.stringify({ msg: "cron_done", due, sent, errors, total: chats.length }),
  );
  return { due, sent, errors };
}
