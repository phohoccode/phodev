# Messenger Admin Demo Data

This is a local DEV/TEST-only fixture for exercising `/admin/messenger`. It is
not production seeding and is never run during NestJS startup, migrations, or
deployment. The standalone script writes directly to Prisma and does not call
Messenger, webhook, AI, notification, email, or storage services.

## Commands

From `codemarket-backend`:

```powershell
npm run seed:messenger-demo
npm run seed:messenger-demo -- --reset
npm run seed:messenger-demo:clear
```

The regular seed command deterministically replaces only the fixture rows; the
`--reset` form is an explicit alias. `--clear` removes the seeded conversations
and messages, and deletes the dedicated fake users only when they have no other
database relations. It never deletes Messenger rows outside the reserved demo
page/ID namespace.

Before writing, the script requires `NODE_ENV=development` or `test`, a MySQL or
MariaDB `DATABASE_URL`, and rejects production deployment markers, production
database names, and ambiguous remote databases. Remote databases must be
explicitly labeled by `APP_ENV`/`ENVIRONMENT` or by a `dev`, `test`, `qa`, or
`local` database name. Review the selected environment before running the
command; the connection URL is never printed.

## Fixture coverage

The seed creates 24 conversations and a bounded history of 190 messages,
including AI-active, human-required, human-active, paused, and closed states;
linked and unlinked accounts; derived unread rows; searchable fake names and
emails; multi-page list data; a 120-message history; a long Vietnamese support
message; a persisted AI fallback response; and recent through week-old
timestamps. HUMAN_ACTIVE rows are assigned to an existing active admin in the
selected DEV/TEST database. Dedicated fake linked users use `@local.invalid`
addresses and have no password hash.

Conversation and message IDs use the reserved `demo-messenger-` prefix and a
synthetic `demo-messenger-page`/PSID namespace. The fixtures do not use a real
Facebook Page ID, PSID, order, storage object, or external message ID. Messages
use the schema's actual direction, role, sender, and delivery enums and are
historical SENT/RECEIVED rows, so they are not eligible for webhook or AI
processing. The schema and admin projection do not currently support Messenger
attachments, so no attachment or image is fabricated.

The inbox list uses a 20-row page size and the conversation detail API loads 50
messages at a time. The six HUMAN_REQUIRED fixtures populate the default inbox
filter. The backend derives the list's unread badge from HUMAN_REQUIRED status;
it does not store an independent unread-message count.

After seeding, refresh `/admin/messenger` to inspect the fixtures. Re-run the
seed to restore the original QA states after testing actions, or run the clear
command to remove the fixture set.
