# Workout music

Open the music note beside the workout title or choose Music in Profile. Connect one provider at a time. The last successfully selected service is remembered for that Bootcamp account on this device. Opening a workout never starts playback.

The strip above the rest timer provides previous, pause or resume, and next. Tap the title for Refresh or Disconnect. Track details refresh on commands and return to the foreground. Use Refresh after external changes or automatic track advances. Music actions are independent of training sync and the workout timer.

## Spotify in Safari

1. Register a Web API application in the [Spotify developer dashboard](https://developer.spotify.com/dashboard). Follow the current personal access and user eligibility requirements. Add the eligible Premium listener to the user list if required.
2. Register the exact callback `https://blackbeltbootcamp.netlify.app/spotify-callback.html`. For staging, add the equivalent exact callback on the stable staging host.
3. Set `VITE_SPOTIFY_CLIENT_ID` in Netlify for the build and rebuild. This is a public client ID. No Spotify secret is needed.
4. Start music on the intended device. Connect Spotify from Bootcamp and approve playback access. Check which device is active before sending commands. The controls target the active Spotify Connect device, which may be a speaker.
5. If sign-in loses its popup in standalone mode or the native wrapper, open Bootcamp in Safari. The wrapper has no Spotify sign-in flow of its own.

The popup uses PKCE with read and modify playback scopes only. Credentials stay in memory and a full reload requires reconnection. Disconnect drops the remote session and leaves the external player running. Revoke app access at Spotify to withdraw the grant.

## Apple Music in Safari

1. In [Apple Developer](https://developer.apple.com/musickit/), register a MusicKit media identifier and a matching private key.
2. In Netlify, set server-side Functions variables `APPLE_TEAM_ID`, `APPLE_MUSIC_KEY_ID` and `APPLE_MUSIC_PRIVATE_KEY` (the full p8 PEM with actual or escaped line breaks). Keep the signing key out of chat, Git and all VITE variables. Restrict it to trusted deployment contexts. The default token origin is https://blackbeltbootcamp.netlify.app. For a trusted staging deploy set `MUSIC_WEB_ORIGIN` to its exact HTTPS origin without a trailing slash.
3. Deploy with Netlify Functions enabled. Connect, then tap Authorise Apple Music and approve access with an eligible subscription. Choose from the first 100 library playlists and tap Play playlist. Verify playback with a real library playlist in Safari. The browser player has its own queue.
4. Disconnect pauses the web player and requests MusicKit sign-out. Apple manages its own browser session. Confirm the provider account on shared devices. Bootcamp sends no library or playback data to Supabase.

## Existing Music app queue on iPhone

Regenerate the Xcode project from native/project.yml, set signing and build the phone companion on macOS. A Netlify deploy alone cannot update the installed binary. The companion loads the production host. Start a track in Music first, connect Apple Music, allow media access and check previous, pause, resume and next. Disconnect leaves the system player running. Check the denial path under Settings and retry after allowing access.

## Release checks

- Run `npm run check` and `node tests/music_token.mjs`. The token test uses a temporary signing key.
- For the mobile simulation start Vite on 127.0.0.1 port 5183 with VITE_SUPABASE_URL=https://example.supabase.co, VITE_SUPABASE_ANON_KEY=test and VITE_SPOTIFY_CLIENT_ID=mock-client. Run `VITE_SPOTIFY_CLIENT_ID=mock-client python tests/mobile_v5.py` with Playwright Chromium installed. The simulation intercepts provider requests and uses fake tracks.
- On physical iPhones test lock and resume, Bluetooth changes, loss of connectivity, absent players, denied consent, account changes, and continued set logging with the keyboard open. Verify controls in Safari and home-screen mode separately. Use Control Centre if playback access is unavailable.
