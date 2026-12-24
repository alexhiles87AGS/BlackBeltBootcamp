# Apple Music

Open Workout music beside the session title or from Profile. Connecting never starts playback.

## Apple Music in Safari

1. In [Apple Developer](https://developer.apple.com/musickit/), register a MusicKit media identifier and a matching private key.
2. In Netlify, set server-side Functions variables `APPLE_TEAM_ID`, `APPLE_MUSIC_KEY_ID` and `APPLE_MUSIC_PRIVATE_KEY` (the full p8 PEM with actual or escaped line breaks). Keep the signing key out of chat, Git and all VITE variables. Restrict it to trusted deployment contexts. The default token origin is https://blackbeltbootcamp.netlify.app. For a trusted staging deploy set `MUSIC_WEB_ORIGIN` to its exact HTTPS origin without a trailing slash.
3. Deploy with Netlify Functions enabled. Connect, then tap Authorise Apple Music and approve access with an eligible subscription. Choose from the first 100 library playlists and tap Play playlist. Verify playback with a real library playlist in Safari. The browser player has its own queue.
4. Disconnect pauses the web player and requests MusicKit sign-out. Apple manages its own browser session. Confirm the provider account on shared devices. Bootcamp sends no library or playback data to Supabase.

## Existing Music app queue on iPhone

Regenerate the Xcode project from native/project.yml, set signing and build the phone companion on macOS. A Netlify deploy alone cannot update the installed binary. The companion loads the production host. Start a track in Music first, connect Apple Music, allow media access and check previous, pause, resume and next. Disconnect leaves the system player running. Check the denial path under Settings and retry after allowing access.

## Release checks

- Run `npm run check` and `node tests/music_token.mjs`. The token test uses a temporary signing key.
- For the mobile simulation start Vite on 127.0.0.1 port 5183 with VITE_SUPABASE_URL=https://example.supabase.co, VITE_SUPABASE_ANON_KEY=test. Run `python tests/mobile_v5.py` with Playwright Chromium installed. The simulation intercepts provider requests and uses fake tracks.
- On physical iPhones test lock and resume, Bluetooth changes, loss of connectivity, absent players, denied consent, account changes, and continued set logging with the keyboard open. Verify controls in Safari and home-screen mode separately. Use Control Centre if playback access is unavailable.
