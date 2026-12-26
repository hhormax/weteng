import { runScheduledDigests } from "./cron";
import { handleUpdate } from "./telegram/handlers";
import {
  BOT_COMMANDS,
  ensureBotCommands,
  TelegramClient,
  timingSafeEqual,
  type TelegramUpdate,
} from "./telegram/api";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        ok: true,
        service: "weteng",
        version: "1.0.0",
      });
    }

    // Idempotent registration of the native Telegram Menu button (setMyCommands).
    // Also called best-effort from /start. Protect with webhook secret when set.
    if (
      (request.method === "POST" || request.method === "GET") &&
      url.pathname === "/setup-commands"
    ) {
      if (!env.TELEGRAM_BOT_TOKEN) {
        return new Response("Bot token not configured", { status: 500 });
      }
      const secret = env.TELEGRAM_WEBHOOK_SECRET;
      if (secret) {
        const header =
          request.headers.get("X-Telegram-Bot-Api-Secret-Token") ??
          url.searchParams.get("secret") ??
          "";
        if (!timingSafeEqual(header, secret)) {
          return new Response("Unauthorized", { status: 401 });
        }
      }
      const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
      const ok = await ensureBotCommands(tg);
      return Response.json({ ok, commands: BOT_COMMANDS });
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      if (!env.TELEGRAM_BOT_TOKEN) {
        return new Response("Bot token not configured", { status: 500 });
      }

      const secret = env.TELEGRAM_WEBHOOK_SECRET;
      if (secret) {
        const header = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!timingSafeEqual(header, secret)) {
          return new Response("Unauthorized", { status: 401 });
        }
      }

      let update: TelegramUpdate;
      try {
        update = (await request.json()) as TelegramUpdate;
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      try {
        await handleUpdate(env, update);
      } catch (err) {
        console.error(
          JSON.stringify({
            msg: "webhook_error",
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }

      // Always 200 so Telegram doesn't retry endlessly on handler bugs
      return new Response("ok");
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(runScheduledDigests(env));
  },
} satisfies ExportedHandler<Env>;
