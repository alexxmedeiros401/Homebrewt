# Homebrewt sign-in

The sign-in and registration screens share one button per enabled provider. A new member chooses a public username after verifying with the provider. Returning members go back to the page they started on, including Following.

## Configuration

Set `HOMEBREWT_ORIGIN=https://homebrewt.com` and each provider's values in the server process. On Netlify use the Functions scope for the intended deploy context. Keep secrets out of the repository, build logs and `VITE_*` variables. Configure each provider independently. Leave its values unset until ready to show its button.

### Google

Create a [Google web application OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server) and configure its audience. Register this exact authorized redirect URI.

```text
https://homebrewt.com/api/auth/social/google/callback
```

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. For local Google testing, use a separate client with `HOMEBREWT_ORIGIN=http://localhost:5173` and the same callback path on that origin. The Vite proxy serves the API.

### Apple

Follow [Apple's web configuration steps](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/) to associate a Services ID with a primary App ID enabled for Sign in with Apple. Register the domain `homebrewt.com` and this exact return URL.

```text
https://homebrewt.com/api/auth/social/apple/callback
```

Set `APPLE_CLIENT_ID` to the Services ID, `APPLE_TEAM_ID` to the developer team ID and `APPLE_KEY_ID` to the Sign in with Apple key ID. Store the full `.p8` key in `APPLE_PRIVATE_KEY` using literal newlines or escaped `\n`. The server signs the client secret as needed. Apple uses an HTTPS form POST. For staging, use an explicitly registered HTTPS domain and a separate configuration.

## Verification

After applying the environment and restarting or redeploying, open the configured origin in a private window. Check that `/api/auth/me` lists the intended names in `site.social_providers`. Open Following, use each provider with a separate test account, choose a username, follow a developer and sign out. Signing back in with the same provider should restore the same profile and feed. Check cancellation and Apple's Hide My Email flow.

If a verified address already belongs to a password account, Homebrewt requires that account's password to connect the provider. A provider-only account must use its original sign-in method. A private relay address is treated as a distinct email. Registration settings and account suspensions apply.

`npm test` uses disposable SQLite data and locally signed tokens. It does not contact either provider.
