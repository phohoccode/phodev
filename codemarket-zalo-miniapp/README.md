# PHODEV.STORE Zalo Mini App

Mobile-first Zalo Mini App foundation for CodeMarket. Phase 2 adds
server-verified Zalo authentication and secure linking to an existing CodeMarket
account; marketplace business flows remain incremental.

## Development

### Using Zalo Mini App Extension

1. Install [Visual Studio Code](https://code.visualstudio.com/download) and [Zalo Mini App Extension](https://mini.zalo.me/docs/dev-tools).
1. In the **Home** tab, process **Config App ID** and **Install Dependencies**.
1. Navigate to the **Run** tab, select the suitable launcher, and click **Start**.

### Using Zalo Mini App CLI

1. [Install Node JS](https://nodejs.org/en/download/).
1. [Install Zalo Mini App CLI](https://mini.zalo.me/docs/dev-tools/cli/intro/).
1. **Install dependencies**:
   ```bash
   npm install
   ```
1. **Create local configuration** (the file is ignored by git):
   ```bash
   cp .env.example .env
   ```
   Set `VITE_API_BASE_URL` to the CodeMarket API origin. Only `VITE_*` values
   that are safe for a client bundle belong in this file.
1. **Start** the dev server:
   ```bash
   zmp start
   ```
1. **Open** `localhost:3000` in your browser.

## Verification scripts

```bash
npm run typecheck
npm run build
```

`npm run build` uses Vite and does not deploy the Mini App. Do not put Zalo App
Secrets, access tokens, or backend credentials in `VITE_*` variables.

### Authentication

The Mini App obtains a short-lived access token through the ZMP SDK and sends it
to the backend for verification. Linked CodeMarket sessions use access and
refresh tokens kept in Zalo `nativeStorage` and sent as bearer headers. An
unlinked Zalo account is prompted for the existing CodeMarket email, password,
and verified-email ownership before an identity link is created.

For browser-simulator development only, copy `.env.example` and set
`VITE_ENABLE_DEV_AUTH=true`. The backend must have `NODE_ENV=development` and a
server-side `DEV_AUTH_USER_EMAIL` pointing to an existing test account. The
development adapter is compile-time gated by Vite's `import.meta.env.DEV`; it is
never selected by a production Zalo build and is never a fallback for a real
Zalo authentication error.

## Deployment

1. **Create** a mini program. For instructions on how to create a mini program, please refer to the [Coffee Shop Tutorial](https://mini.zalo.me/tutorial/coffee-shop/step-1/)

1. **Deploy** your mini program to Zalo using the mini app ID created.

   - **Using Zalo Mini App Extension**: navigate to the **Deploy** panel > **Login** > **Deploy**.
   - **Using Zalo Mini App CLI**:
     ```bash
     zmp login
     zmp deploy
     ```

1. Open the mini app in Zalo by scanning the QR code.

## Resources

- [Zalo Mini App Official Website](https://mini.zalo.me/)
- [ZaUI Documentation](https://mini.zalo.me/documents/zaui/)
- [ZMP SDK Documentation](https://mini.zalo.me/documents/api/)
- [DevTools Documentation](https://mini.zalo.me/docs/dev-tools/)
- [Ready-made Mini App Templates](https://mini.zalo.me/zaui-templates)
- [Community Support](https://mini.zalo.me/community)
