# BlackBelt Bootcamp 5.2

## First workout

Install the iOS build labelled 5.2 and update the BlackBelt Watch app if used. From Profile, open Connected devices. Sensor choices are private to the signed-in account on this phone, off by default. Neither an Apple Watch nor a WHOOP account link is required to use a broadcasting WHOOP.

1. Enable WHOOP for a Bluetooth session. In WHOOP Device Settings switch on HR Broadcast. Start a strength workout in Bootcamp, tap Start live tracking and select your sensor. Keep the phone app open. Only choose a sensor you recognise. Nearby heart-rate monitors can also appear.
2. For Watch only, enable Apple Watch and disable WHOOP. Start live tracking, open BlackBelt on the Watch and choose Start strength. Allow workout writes, heart rate and active energy. The workout uses the indoor strength category. Keep the iPhone nearby.
3. For both, enable both and select the preferred pulse source. Only fresh measurements count. The other sensor takes over after 15 seconds of silence. Calories come from the Watch alone. A dash means no usable reading. Tap the pulse strip for controls and rescanning.
4. End the workout. Leaving the workout stops tracking and requests a Watch save. If disconnected, end it on the Watch. Check Health for one workout. Phone export is suppressed once Watch tracking is selected, even if Watch setup was unsuccessful. Other apps independently writing to Health can still produce duplicates.
5. Optional local history keeps up to 30 reports on this device. Clear these in Profile. Only tracked time contributes to heart rate statistics. Rest change compares readings from the same source at the start and end of rests lasting at least ten seconds. Exercise attribution follows the selected exercise. Max HR is optional. The zone cutoffs are 60%, 70%, 80% and 90%. Reports do not change training targets.

Apple Health readings on Home are on demand and use the latest samples within 24 hours across Health sources. Apple HRV uses SDNN and WHOOP HRV uses RMSSD. They remain separate. Local data can be accessible to someone with access to the unlocked device. Use the app lock on shared devices.

## Optional WHOOP scores

Register a WHOOP developer app with the exact redirect URI
`https://blackbeltbootcamp.netlify.app/.netlify/functions/whoop`.
Request offline, read:cycles, read:sleep, read:recovery and read:workout. Use development access for the initial account. Apply supabase/migration_v52.sql once per database. In Netlify production Functions only, configure WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET, WHOOP_TOKEN_KEY (32 random bytes encoded as base64), SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Never use a VITE_ prefix for secrets. Store the encryption key separately from the database. Redeploy after configuration. Deploy previews are denied by the function.

In Profile, select Connect WHOOP and then Authorise on WHOOP. Return to the original account and enter the short-lived code from the callback page. Use Home to refresh. The function retrieves the latest records on demand, never receives the live BLE feed, and stores encrypted credentials bound to the authenticated user. Sleep, recovery, strain and recent workouts depend on WHOOP processing. Time overlaps are indications, not automatic merges. Disconnect in Profile. If revocation fails, remove the authorisation in WHOOP too.

## QA

Run npm ci and npm run check. For the simulated mobile test start Vite on 127.0.0.1 port 5183 with VITE_SUPABASE_URL=https://example.supabase.co and VITE_SUPABASE_ANON_KEY=local-test. Use CHROMIUM pointing to the Chromium executable and run python tests/mobile52.py with Playwright installed. This mocks Auth, database responses and the WebKit bridge. Real sensors, permissions, account consent, offline Watch behaviour and saved Health records require physical-device tests. Test WHOOP alone first, then Watch alone and finally both. Disable HR broadcast during combined mode and check fallback and recovery. Verify a different signed-in user cannot see the first user's readings or preferences.
