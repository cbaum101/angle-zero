# Cloudflare deployment · ANGLE ZERO 0.9

Use a dedicated Worker and D1 database on your Cloudflare account. The static HTML works separately for guest play.

Install Node.js 24. From the project root run **node publish.mjs cloud** to test, build, sign in through your browser and deploy. This creates the angle-zero D1 database if missing, applies the schema and deploys the Worker. Check for a Worker with that name before deploying to avoid replacing another project. Open the HTTPS address printed by Wrangler.

## Development

Run npm ci, npm test and npm run build. Use npx wrangler d1 execute angle-zero --local --file cloud/schema.sql and npx wrangler dev for local development. Set CHROMIUM to your Chromium executable path and run node tests/accounts.mjs against the local server. To deploy manually, create D1 with npx wrangler d1 create angle-zero, put its UUID in wrangler.jsonc, then run npx wrangler d1 execute angle-zero --remote --file cloud/schema.sql and npx wrangler deploy. Keep the same hostname for returning passkeys. Keep .wrangler, .env and any credentials out of Git.

## Profile data

Register copies the guest save in this browser and origin to D1. Sign in restores it using the same passkey. Guest saves remain local. The server stores a random profile name, public passkey credential, session data and the game profile including progress, latest match, settings and cosmetics. Use a backed-up passkey. There is no email recovery. Sign out on shared devices. Wait until Save pending clears before closing. If two devices conflict, sign in again to reload the server version. Client-reported XP is suitable for personal progress only. No real-money purchases, trading or competitive leaderboards. Set a retention and deletion process before inviting a wider audience.

Third-party notices are included in the HTML and dist/NOTICE.txt.
