# weteng

Telegram-бот на **Cloudflare Workers**: каждое утро присылает прогноз погоды (Open-Meteo) и 3 английских слова с переводом. Настройки — прямо в боте (уровень, город, время).

## Возможности

- 🌤 Погода на сегодня: условие, сейчас / утро / день / вечер, мин–макс, ощущается как, вероятность осадков, ветер
- 📚 Словарь: уровни **A2 / B1 / B2 / C1 / Mix**, встроенный датасет ≥50 слов на уровень (IPA, часть речи, перевод, пример)
- ⏰ Время доставки в **локальном часовом поясе города**
- ⏸ Пауза / возобновление рассылки
- `/now` — сразу прислать дайджест для проверки

## Архитектура

| Часть | Решение |
| --- | --- |
| Runtime | Cloudflare Workers (TypeScript) |
| Хранилище | **D1** — чаты, настройки, `last_sent_date`, отправленные слова |
| Расписание | Cron Trigger `*/5 * * * *` — проверка «пора ли слать» |
| Погода / геокодинг | Open-Meteo (без API-ключа) |
| Telegram | Webhook `POST /webhook` |

D1 выбран вместо KV: удобно выбирать все активные чаты одним SQL-запросом и хранить историю слов с индексом.

## Команды бота

| Команда | Действие |
| --- | --- |
| `/start` | Создать чат (дефолты: Минск / B2 / 08:00), прикрепить нижнее меню и открыть настройки |
| `/settings` | Город, уровень, время, пауза |
| `/now` | Дайджест сразу (без пометки «уже отправлено сегодня») |
| `/help` | Справка |

### Мобильное меню

- **Нижняя клавиатура** (`ReplyKeyboardMarkup`, `resize_keyboard` + `is_persistent`): кнопки `⚙️ Настройки` и `📬 Прислать сейчас`. Автоматически прикрепляется ко всем сообщениям без `inline_keyboard` (welcome, `/help`, дайджесты и т.п.). Нажатие очищает pending-ввод (город/время) и ведёт себя как `/settings` / `/now`.
- **Кнопка Menu** в Telegram (`setMyCommands`): `/settings`, `/now`, `/start`, `/help`. Регистрируется best-effort при `/start` (ошибки rate-limit не ломают старт) и через endpoint:

```bash
curl -X POST "https://weteng.<subdomain>.workers.dev/setup-commands" \
  -H "X-Telegram-Bot-Api-Secret-Token: <TELEGRAM_WEBHOOK_SECRET>"
```

(Если секрет не задан, endpoint открыт без заголовка — только для локалки.)

## Быстрый старт

### 1. Зависимости

```bash
npm install
```

### 2. Secrets

Создай бота у [@BotFather](https://t.me/BotFather), затем:

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
# опционально — секрет для заголовка X-Telegram-Bot-Api-Secret-Token
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

Локально можно положить в `.dev.vars` (не коммитить):

```
TELEGRAM_BOT_TOKEN=123456:ABC...
TELEGRAM_WEBHOOK_SECRET=random-string
```

### 3. D1 база

```bash
npx wrangler d1 create weteng-db
```

Скопируй выданный `database_id` в `wrangler.jsonc` → `d1_databases[0].database_id`.

Применить миграции:

```bash
npm run db:migrate:local   # для wrangler dev
npm run db:migrate:remote  # для продакшена
```

### 4. Деплой

```bash
npm run deploy
```

Запомни URL воркера, например `https://weteng.<subdomain>.workers.dev`.

### 5. Webhook Telegram

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://weteng.<subdomain>.workers.dev/webhook",
    "secret_token": "<тот же TELEGRAM_WEBHOOK_SECRET>"
  }'
```

Проверка здоровья: `GET https://weteng.<subdomain>.workers.dev/` → `{ "ok": true, "service": "weteng" }`.

### 6. Локальная разработка

```bash
npm run db:migrate:local
npm run dev
```

Для webhook с локальной машины нужен туннель (cloudflared / ngrok) на порт Wrangler.

## Разработка

```bash
npm run typecheck
npm test
```

Тесты (Vitest): расписание/таймзоны, антидубликат `last_sent_date`, выбор слов без повторов, формат погоды, команды/callback-действия, persistent reply keyboard, `setMyCommands`.

## Структура

```
src/
  index.ts              # fetch + scheduled
  cron.ts               # fan-out утренних сообщений
  digest.ts             # сборка погода + слова
  db/chats.ts           # D1
  schedule/time.ts      # локальное время / due window
  weather/              # Open-Meteo + форматирование
  vocab/                # датасет + выбор
  telegram/             # API, handlers, keyboards
  messages/ru.ts        # тексты UI
migrations/
  0001_init.sql
tests/
```

## Замечания

- Cron каждые 5 минут; окно доставки — 5 минут от `send_time`, чтобы не промахнуться между тиками.
- Повторная отправка в тот же локальный день блокируется полем `last_sent_date`.
- Когда пул слов уровня исчерпан, история сбрасывается и цикл начинается заново.
