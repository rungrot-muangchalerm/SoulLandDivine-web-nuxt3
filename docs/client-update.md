# Client updates

The Nuxt app publishes update manifests and serves the Windows installer and Android APK.
After the player accepts an update, the client downloads the artifact and verifies its SHA-256
and size. Android opens the downloaded APK in Android's installer, where the player confirms
installation. Windows runs the downloaded installer silently, closes the game, installs the
update, and restarts the game.

## Local development

The default storage directory is `.data/client-updates` in the Nuxt working directory. It is
git-ignored. Start Nuxt on port 8081 and build client config with one of these manifest URLs:

- Windows on the same PC: `http://127.0.0.1:8081/api/client-update/manifest`
- Android emulator: `http://10.0.2.2:8081/api/client-update/manifest`
- Android device on the same LAN: `http://<development-PC-LAN-IP>:8081/api/client-update/manifest`

The Android emulator/device must be able to reach the development PC. Plain HTTP is only for
local testing; use HTTPS through a public hostname/tunnel for releases.

Put release files under the Nuxt data directory with these exact names:

```text
.data/client-updates/
  windows/SoulLandDivine-Setup.exe
  android/SoulLandDivine.apk
```

Successful Windows installer and Android builds automatically stage the artifact and
publish its manifest, including version, SHA-256, size and Android `versionCode`. No admin
action is required. Android builds also publish when development signing is enabled;
updates to an existing installation require the same signing key.
The first release uses its client version as the minimum supported version; later releases
preserve the previous minimum. The admin page remains available for changing release metadata.
Changed artifacts require a higher client version; Android `versionCode` must also increase.

The Windows installer and Android build scripts stage successful builds to these locations
automatically. Use `-NuxtDirectory` to target another Nuxt checkout or `-SkipNuxtStage` to
disable staging. Manual staging also publishes: pass `-ClientVersion` and, for Android,
`-AndroidVersionCode`. Windows can read its version from the installer metadata.
Use `-MinimumVersion` or `-ReleaseNotes` to set metadata, or `-SkipPublish` to stage only.
By default, the scripts use `CLIENT_UPDATE_DIR` when set, otherwise they use
`.data/client-updates` inside the Nuxt project. The scripts default the update manifest URL to
`https://soul-land-advent-of-the-gods.aoatheallrandom.com/api/client-update/manifest`; override
it with `-UpdateManifestUrl` when building for another environment.

## Production

Set `CLIENT_UPDATE_DIR` to a persistent directory on the Nuxt host and preserve its files
between deployments. Pass the same path to the build script with `-ClientUpdateDirectory`,
or run `stage-client-updates.ps1` with that directory. Publish artifact metadata from the admin
page only when manually overriding the automatically published metadata. Put Nuxt behind HTTPS before releasing clients.

Set the client `updateManifestUrl` in the build's `StreamingAssets/client-config.json` to
`https://<public-host>/api/client-update/manifest`. Keep the same host for subsequent builds
so previously installed clients continue checking the same endpoint.

Every APK update must use the same Android application ID and signing key as the installed
APK, and its `versionCode` must increase. Keep the signing key private and back it up.
Do not publish an APK signed with a development/debug key to existing players.

## Update behavior

`version` controls whether a client is offered an update. A client older than
`minimumVersion` receives a mandatory prompt; newer clients below `version` receive an
optional prompt. The download API uses a fixed filename per platform, streams the file, and
requires no admin login. Manifest publishing and status are restricted to administrators.

Automatic package downloads and installation are available only in client builds that include
the updater. Older installed clients continue to use their existing update behavior and need
one manually installed client update before they can use this flow.

## VPS 105 download routing

Cloudflare Tunnel connects to localhost:8081. Nginx proxies HTTP and WebSocket
traffic to Nuxt on 127.0.0.1:18081. On Linux use ecosystem.config.cjs with
PM2 and set CLIENT_UPDATE_DIR=/home/website/client-updates in the local .env.
After verifying the Git checkout and running npm run build, back up the active
configuration and deploy with the following commands.

```sh
install -m 644 scripts/soulland-nginx.conf /etc/nginx/conf.d/soulland.conf
nginx -t
pm2 startOrRestart ecosystem.config.cjs --update-env
systemctl reload nginx
pm2 save
```

Keep the tunnel on 8081. Nuxt validates the manifest and selects the asset
before issuing an internal redirect. Only installers share the limit of four
connections per address and 4 MiB/s per connection. Verify 206 responses
with X-SLD-Delivery: nginx, both manifests, Lua catalogs, and /live/online.
The private /_sld/ routes must return 404 to external requests.
