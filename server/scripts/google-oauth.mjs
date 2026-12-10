#!/usr/bin/env node
/**
 * One-time helper to obtain a Gmail API refresh token for the
 * server's verification emails.
 *
 * Prerequisites (Google Cloud Console):
 *   1. Create a project and enable the Gmail API.
 *   2. Configure the OAuth consent screen (external or internal Workspace).
 *   3. Create an OAuth client ID of type "Desktop app".
 *   4. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment,
 *      then run: node server/scripts/google-oauth.mjs
 *
 * The script starts a temporary loopback server, prints a consent URL,
 * and exchanges the returned code for a refresh token. Paste the refresh
 * token into GOOGLE_REFRESH_TOKEN. The refresh token does not expire unless
 * access is revoked.
 */
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
  if (existsSync(candidate)) {
    process.loadEnvFile(candidate);
    break;
  }
}

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const port = Number(process.env.OAUTH_PORT || 53682);
const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
const scope = 'https://www.googleapis.com/auth/gmail.send';

if (!clientId || !clientSecret) {
  console.error('Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET.');
  console.error('Set them in .env (project root) or your shell, then run this script again.');
  process.exit(1);
}

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authUrl.searchParams.set('client_id', clientId);
authUrl.searchParams.set('redirect_uri', redirectUri);
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', scope);
authUrl.searchParams.set('access_type', 'offline');
authUrl.searchParams.set('prompt', 'consent');
authUrl.searchParams.set('include_granted_scopes', 'true');

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', redirectUri);
  if (url.pathname !== '/oauth2callback') {
    response.writeHead(404).end('Not found');
    return;
  }

  const error = url.searchParams.get('error');
  const code = url.searchParams.get('code');

  if (error || !code) {
    response.writeHead(400, { 'Content-Type': 'text/plain' });
    response.end(`Authorization failed: ${error ?? 'missing code'}`);
    console.error(`\nAuthorization failed: ${error ?? 'missing code'}`);
    server.close();
    process.exit(1);
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const data = await tokenResponse.json();
    if (!tokenResponse.ok || !data.refresh_token) {
      throw new Error(JSON.stringify(data));
    }

    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('Refresh token created. You can close this tab and return to the terminal.');
    console.log('\nAdd this to your .env:\n');
    console.log(`GOOGLE_REFRESH_TOKEN=${data.refresh_token}\n`);
    console.log('Keep EMAIL_FROM set to the Gmail/Workspace address that granted access.');
  } catch (cause) {
    response.writeHead(500, { 'Content-Type': 'text/plain' });
    response.end('Token exchange failed. Check the terminal.');
    console.error('\nToken exchange failed:', cause instanceof Error ? cause.message : cause);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Open this URL in your browser and grant Gmail send access:\n');
  console.log(authUrl.toString());
  console.log(`\nWaiting for the loopback redirect on ${redirectUri} ...`);
});
