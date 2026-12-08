# WhatsApp Chromium Failure — Observations, RCA & Fix Plan

This document analyzes the runtime logs and host telemetry captured after deploying the Part B WhatsApp Chromium adjustments (`server_logs_part_b.txt`), explains why the WhatsApp QR code never appeared and why the entire platform experienced high latency, answers whether WhatsApp initialization should run continuously vs. on-demand, and defines the exact code + diagnostic logging plan to fix it.

> **Scope:** Diagnostic report and implementation plan only — **no application files have been modified yet**.

---

## 1. Observations (From Part B Server Telemetry & Logs)

### 1.1 What Part B Fixed
- **Only 1 Chromium browser instance** attempted to launch instead of multiple overlapping browsers fighting over `/app/whatsapp-auth/session`.
- The Chromium resource flags added in `server/integrations/whatsapp/whatsapp.client.ts` (`--renderer-process-limit=1`, `--js-flags=--max-old-space-size=256`, `--user-data-dir=/app/whatsapp-auth/session`, `--headless=new`) were active in the running process.

### 1.2 What Failed & Degraded Platform Performance

1. **WhatsApp QR code never appeared — Puppeteer timed out at 30,000 ms on every launch**
   - Every attempt logged the same failure:
     ```text
     --- WhatsApp Init Error --- TimeoutError: Timed out after 30000 ms while waiting for the WS endpoint URL to appear in stdout!
         at ChromeLauncher.launch (/app/.output/server/node_modules/puppeteer-core/lib/cjs/puppeteer/node/BrowserLauncher.js:181:23)
     ```
   - `waClient.initialize()` aborted before Chromium even opened its DevTools WebSocket endpoint, so `page.goto(...)`, `loading_screen`, and `qr` events were never reached.

2. **Extreme boot-time CPU spike & complete ZRAM exhaustion**
   - Right after `hr-app` recreated (`docker stats --no-stream`):
     - `hr-app`: **`747.76%` CPU**, `111.1 MiB / 952.1 MiB` RAM (`11.67%`), `130 MB` disk read I/O.
     - `hr-redis`: `65.12%` CPU, `5.344 MiB` RAM.
     - `hr-qdrant`: `0.51%` CPU, `65.66 MiB` RAM.
   - Initial `free -h` / `swapon --show`:
     - RAM: `952 Mi` total (`395 Mi` used, `36 Mi` free, `556 Mi` available)
     - `/dev/zram0`: `176.7 M / 476.1 M` used
     - `/swapfile`: `142.9 M / 4 G` used
   - After ~11 minutes of WhatsApp retry loops:
     - RAM: `952 Mi` total (`516 Mi` used, **`8.0 Mi` free**, `435 Mi` available)
     - `/dev/zram0`: **`476.1 M / 476.1 M` (100% full)**
     - `/swapfile`: **`206.2 M` used** (total swap used: **`663 Mi`**)

3. **Platform-wide latency & downstream timeouts**
   - **`vectors.resyncAll` contention & BullMQ lock loss:**
     - `vectors.resyncAll` started loading `BAAI/bge-small-en-v1.5` at the exact same moment Chromium launched.
     - Model loading took over **2 minutes** while fighting Chromium and ZRAM compression for 2 vCPUs.
     - BullMQ failed to renew the job lock and lost ownership mid-run:
       - `ERROR worker error on queue background: could not renew lock for job vectors.resyncAll`
       - `ERROR worker error on queue background: Lock mismatch for job vectors.resyncAll. Cmd moveToFinished from active`
       - `ERROR worker error on queue background: Lock mismatch for job vectors.resyncAll. Cmd moveToDelayed from active`
   - **Redis client timeouts:**
     - `[hr:tasks] ERROR worker error on queue mail/background/scans: connect ETIMEDOUT`
   - **Nuxt SSR slowness / timeouts:**
     - 49 occurrences of `[Icon] loading icon 'lucide:...' timed out after 1500ms` while serving pages.

4. **Zombie (`<defunct>`) process accumulation**
   - `ps aux` showed numerous `Z` (`<defunct>`) processes accumulating over the ~11 minutes of retry loops (`[node] <defunct>`, `[chrome_crashpad] <defunct>`, `[exe] <defunct>`), roughly once per minute in step with the 60-second retry cycle.

---

## 2. Root Cause Analysis (RCA)

### RCA-1: `authTimeoutMs` & `protocolTimeout` Do NOT Increase Puppeteer's 30s Browser Launch Timeout
In `server/integrations/whatsapp/whatsapp.client.ts` (lines 126–149), we raised:
- `authTimeoutMs: 180000` (used by `whatsapp-web.js` `Client.inject()` in `Client.js:121–125` *after* the page has already navigated to WhatsApp Web)
- `puppeteer.protocolTimeout: 180000` (used for CDP commands *after* Puppeteer connects to Chromium's WebSocket)

However, `whatsapp-web.js` (`Client.js:502–505`) passes `puppeteerOpts` directly to `puppeteer.launch(...)`, and `puppeteer-core` (`BrowserLauncher.js:76, 147`) defaults the browser launch deadline to:
```js
timeout = 30000
```
Because `puppeteer.timeout` was **not** set in `server/integrations/whatsapp/whatsapp.client.ts`, `ChromeLauncher.launch` still enforced a **hard 30-second deadline** for Chromium to cold-start and print `DevTools listening on ws://...` to stdout/stderr. On a 2-vCPU / 952 MiB ARM64 VM under heavy boot load, Chromium could not reach WebSocket readiness in 30s.

### RCA-2: Boot-Time Resource Collision (`vectors.resyncAll` + Chromium on 2 vCPUs / 952 MiB RAM)
During container startup, three heavy operations execute concurrently:
1. `server/plugins/10.database.ts` runs migrations and calls `jobRolesService.queueResyncAllVectors()`.
2. `server/plugins/30.tasks.ts` starts all BullMQ workers (`scans`, `mail`, `background`) as soon as `databaseReady` resolves — immediately picking up `vectors.resyncAll` and loading the ONNX embedding model `BAAI/bge-small-en-v1.5`.
3. `server/plugins/40.whatsapp.ts` calls `initWhatsApp()` unconditionally at Nitro startup without waiting for database readiness or vector indexing to settle.

Both ONNX Runtime model initialization and headless Chromium cold-start allocate significant RAM and spawn multi-threaded native work simultaneously on 2 vCPUs. That spikes CPU to `747%`, saturates compressed swap (`/dev/zram0` hits `476.1M / 476.1M`), spills `206 MiB` to disk swap, starves the Node.js event loop (triggering BullMQ lock renewal failures, Redis `ETIMEDOUT`, and Nuxt 1500ms icon timeouts), and guarantees Chromium misses the 30s launch timeout.

### RCA-3: Unbounded Retry Loop + `clearSavedLogin()` Turns a Slow Boot Into Permanent Thrashing
In `server/integrations/whatsapp/whatsapp.client.ts` (lines 79–88, 207–217):
- Any `waClient.initialize()` rejection triggers `scheduleRestart(retryInMs, true)` with backoff `10s -> 20s -> 30s -> 40s -> 50s -> 60s` (`Math.min(startFailures, 6) * 10000`) **indefinitely** — even when no user is on `/scanners` or trying to pair WhatsApp.
- Whenever `startFailures >= 2`, `scheduleRestart(..., true)` calls `clearSavedLogin()` (`rm -rf ./whatsapp-auth/session`), even though the failure was a `TimeoutError` during browser launch rather than an actual invalid/revoked WhatsApp session.
- Re-spawning Chromium every 60 seconds keeps CPU, memory, and swap perpetually saturated, which is why the entire platform remains sluggish long after boot finishes.

*(Minor log-ordering note: `console.error('--- WhatsApp Init Error ---', err)` writes to `stderr` while `console.log('--- WhatsApp: Retrying start ...')` writes to `stdout`, causing Docker log lines to occasionally interleave `Retrying start` before `Init Error`.)*

### RCA-4: `<defunct>` Zombie Processes (Node Running as PID 1 Without Process Reaping)
- `Dockerfile` (line 50) starts `CMD ["node", ".output/server/index.mjs"]` directly as **PID 1** inside the container without `tini` or `dumb-init`.
- `docker-compose.yml` does not set `init: true` on `dashboard` (or `worker`).
- On every 30s launch timeout, `destroyWhatsApp()` calls `browserProc.kill('SIGKILL')` and `reapStrayChromium()` runs `execFileSync('pkill', ['-9', '-f', 'whatsapp-auth/session'])`. Abrupt `SIGKILL` termination prevents clean exit handshakes; reparented Chromium/crashpad/child processes become children of PID 1 (`node`), which does not wait on unknown grandchildren — leaving them in `Z` (`<defunct>`) zombie state across every retry cycle.

### RCA-5: Zero Visibility Into Chromium Startup Internals
Because `dumpio` is `false` (default) and no step-level timestamps/phase markers exist inside `initWhatsApp()`, logs cannot tell us *where* inside Chromium's 30s boot window time is being lost (binary exec, shared-library loading, DBus/fontconfig/GPU probing under `--headless=new` vs `shell`, profile initialization, etc.).

---

## 3. Architecture Decision: Continuous Boot Startup vs. Clicking "Connect WhatsApp"

### Short Answer
**No — it is NOT okay as it currently runs on this 952 MiB / 2-vCPU server.**
You do **not** need to start the WhatsApp Chromium initialization sequence on boot (and definitely not in an infinite retry loop) when WhatsApp is not connected.

### Current Code Reality
1. **UI (`app/pages/scanners.vue`, lines 302–307):**
   The button (`View QR Code` / `Connect WhatsApp`) currently only runs `@click="showQR = true"` to open the modal. It does **not** trigger backend initialization because no connect endpoint exists (`server/api/whatsapp/` only has `status.get.ts` and `groups.get.ts`).
2. **Scanner execution (`server/features/ingestion/ingestion.service.ts`, line 69):**
   `runWhatsappScan()` checks `if (isWhatsAppReady())` and skips group scanning if WhatsApp is not `'ready'`.

### Comparison of Approaches

| Approach | How It Works | RAM / CPU Impact on 952 MiB VM | UX & Trade-offs |
| :--- | :--- | :--- | :--- |
| **1. Current (Eager Boot + Infinite Retry)** | Launches Chromium on boot regardless of whether a session exists; retries every 60s forever on error. | **Worst.** ~250–400 MiB spike at boot colliding with ONNX; endless swap thrashing if pairing hasn't happened or fails. | Unusable latency across whole app. |
| **2. Hybrid: On-Demand When Unpaired + Delayed Boot When Paired** | - **No saved session on disk:** Do **nothing** on boot (`status = 'disconnected'`, 0 MB RAM). Start Chromium **only when user clicks "Connect WhatsApp"** (`POST /api/whatsapp/connect`), with capped retries (e.g. max 3 attempts or 5 min QR window).<br>- **Saved session exists on disk:** Auto-start **once** only *after* `databaseReady` + cool-down delay (e.g. 60s) so `vectors.resyncAll` finishes first. | **Great.** Zero Chromium overhead at boot/idle until paired; avoids boot CPU/ZRAM collision even when paired. | Once paired, groups stay ready immediately for scans; unpaired deployments pay zero WhatsApp cost. |
| **3. Pure On-Demand (Launch Only on Click / Scan)** *(Recommended if WhatsApp scans are occasional)* | Never auto-start Chromium on boot — even if a session is saved. Launch Chromium only when:<br>1. User clicks **Connect WhatsApp** (`POST /api/whatsapp/connect`), **or**<br>2. A **Scan WhatsApp** job starts (`ensureWhatsAppReady()`), keeping the browser alive for scans or an idle TTL (e.g. 15 min) / manual **Disconnect**. | **Best.** Keeps Chromium completely shut down (`0 MiB` RAM) 99% of the time when scanning emails/forms or using the dashboard. | Clicking "Connect WhatsApp" or "Scan WhatsApp" waits ~20–45s for Chromium warmup before showing QR / scanning; requires `POST /api/whatsapp/connect` + lazy `ensureWhatsAppReady()` in `runWhatsappScan`. |

### Recommendation
Adopt **On-Demand via "Connect WhatsApp"** (`POST /api/whatsapp/connect`):
- **Minimum safe shift (Option 2):** Never launch Chromium on boot when `./whatsapp-auth/session` does not exist; start it only when the user clicks **Connect WhatsApp**, and if a saved session *does* exist, delay auto-boot until after `vectors.resyncAll` / boot cool-down (or make auto-boot opt-in via env like `WHATSAPP_AUTO_CONNECT=true`).
- **Maximum RAM savings (Option 3):** Keep `WHATSAPP_AUTO_CONNECT=false` by default on small VMs, start Chromium on **Connect WhatsApp** (for pairing) and lazily on **Scan WhatsApp** (if a saved session exists), and optionally shut Chromium down after an idle timeout or **Disconnect** click.

---

## 4. Planned Fixes (Step-by-Step)

### Fix 1: Set `puppeteer.timeout` & Capture Chromium Launch Diagnostics
**File:** `server/integrations/whatsapp/whatsapp.client.ts`
- Add `timeout: 180000` inside `puppeteer: { ... }` (right next to `protocolTimeout: 180000` and `authTimeoutMs: 180000`) so `BrowserLauncher.launch` does not abort at 30,000 ms.
- Add `dumpio: config.whatsapp.dumpio` (or `process.env.WHATSAPP_DUMPIO === 'true'`) so Chromium's own stdout/stderr lines can be surfaced cleanly on demand without recompiling.
- Re-check headless/process flags: keep `--renderer-process-limit=1`, `--js-flags=--max-old-space-size=256`, `--disable-dev-shm-usage`, `--no-sandbox`, `--no-zygote`, `--disable-gpu`, and consider `--disable-software-rasterizer` / `--disable-extensions` / `--mute-audio` / `--no-default-browser-check` to trim launch work.

### Fix 2: Stop Infinite Retry Loops & Preserve Valid Sessions on Launch Timeouts
**File:** `server/integrations/whatsapp/whatsapp.client.ts`
- Introduce explicit `MAX_START_FAILURES = 3`. Once exceeded, stop retrying and set `status = 'error'` with a clear message (`lastError`), instead of spawning Chromium every 60s forever.
- **Do NOT wipe `./whatsapp-auth/session` (`clearSavedLogin()`) on `TimeoutError` / browser launch failure.** Only clear saved auth on actual WhatsApp authentication rejection (`auth_failure` event or repeated `UNPAIRED`/logout failure after Chromium has launched and loaded WhatsApp Web).
- Reset `startFailures = 0` when the user manually clicks **Connect WhatsApp**.

### Fix 3: On-Demand Connection Trigger + Startup Cool-Down
**Files:**
- `server/integrations/whatsapp/whatsapp.client.ts`:
  - Default initial status to `'disconnected'` (not `'initializing'`) when idle.
  - Export `hasSavedSession()` (checks `fs.existsSync(path.join(AUTH_PATH, 'session'))`) and `connectWhatsApp()` (manual trigger that resets `startFailures`, clears any cooldown, and calls `initWhatsApp('manual')`).
  - Track `lastError: string | null` and `phase: string` inside `getWhatsAppStatus()` so the UI can show *what* step is running or failed.
- `server/plugins/40.whatsapp.ts`:
  - Remove unconditional immediate `initWhatsApp()` at Nitro startup.
  - Only schedule auto-init if `hasSavedSession()` is `true` (and optional `WHATSAPP_AUTO_CONNECT !== 'false'`), **and** wait for `databaseReady` + a cool-down delay (e.g., `30_000–45_000 ms`) so `vectors.resyncAll` / `BAAI/bge-small-en-v1.5` finishes before Chromium boots.
- `server/api/whatsapp/connect.post.ts` (new) & `server/api/whatsapp/disconnect.post.ts` (new) via `server/features/whatsapp/whatsapp.controller.ts`:
  - `POST /api/whatsapp/connect` starts `connectWhatsApp()` and returns `{ ok: true, ...getWhatsAppStatus() }`.
  - `POST /api/whatsapp/disconnect` calls `destroyWhatsApp()` (optionally wiping session if `?reset=true`) so the user can free ~250+ MiB RAM anytime.
- `app/pages/scanners.vue`:
  - Update the **Connect WhatsApp** button (`lines 302–307`) to invoke `POST /api/whatsapp/connect` when status is `'disconnected'` or `'error'`, then open the modal (`showQR = true`) showing live progress (`Starting browser…`, QR image once ready, or error details if it fails).
  - Add a **Disconnect** action when `'ready'` if running in on-demand/low-memory mode.
- `server/features/ingestion/ingestion.service.ts` *(optional if adopting Pure On-Demand / Option 3)*:
  - In `runWhatsappScan()`, if `!isWhatsAppReady()` and `hasSavedSession()`, lazily call `ensureWhatsAppReady(timeoutMs)` before scanning groups, and optionally schedule idle teardown afterwards.

### Fix 4: Reap `<defunct>` Zombie Processes Cleanly
**Files:** `docker-compose.yml` (on server) and/or `Dockerfile`
- Add `init: true` to `dashboard` (and `worker`) in `docker-compose.yml` (or install `tini` in `Dockerfile` and wrap `ENTRYPOINT ["/usr/bin/tini", "--"]`). Docker's built-in `tini` PID 1 will automatically reap reparented Chromium/crashpad/node grandchildren.
- In `destroyWhatsApp()`, send `SIGTERM` first with a short wait (~1–2s) before escalating to `SIGKILL` / `pkill -9` so Chromium shuts down cleanly when responsive.

---

## 5. Extensive Diagnostic Logging Plan

Every step in `server/integrations/whatsapp/whatsapp.client.ts` will emit structured, timestamped, elapsed-time logs prefixed with `[WA][attempt=#N][+<elapsed>ms]` (written consistently via `console.log` / `console.error` with a single helper so stdout/stderr interleaving never hides context).

### Milestone Log Points

| Phase | Trigger / Location | Exact Diagnostic Data Logged |
| :--- | :--- | :--- |
| **0. Startup Gate** | `40.whatsapp.ts` | `APP_ROLE`, `runsWhatsApp`, `hasSavedSession` (`true/false`), whether boot auto-connect is skipped (`waiting for user click`) or deferred after `databaseReady` + cool-down delay (`delayMs`). |
| **1. Pre-Launch** | `initWhatsApp(trigger)` | `trigger` (`manual` \| `boot-session` \| `retry`), `attempt=#N`, `hasSavedSession`, free/total memory (`os.freemem()` / `os.totalmem()` in MiB), active lock files found & unlinked (`SingletonLock` count), stray Chromium processes reaped via `pkill` (`killed=true/false`). |
| **2. Config & Spawn** | Before `waClient.initialize()` | `executablePath` (plus `fs.existsSync`), `headless` mode, `timeout` (launch), `protocolTimeout`, `authTimeoutMs`, `webVersionCache` dir existence, Chromium `args` list. |
| **3. Browser Process Watch** | During `initialize()` / `puppeteer` | Log when `waClient.initialize()` promise begins (`phase=browser_launch`), attach `pupBrowser.process()?.pid` & `process.on('exit', code, signal)` once created, and optionally capture Chromium stderr lines (first N lines or errors) if launch stalls or fails. |
| **4. Page & Auth Check** | `waClient` events | Exact elapsed time when:<br>- `loading_screen`: `percent% - message`<br>- `qr`: `QR payload received (len=...) -> QR DataURL generated`<br>- `authenticated`: `Session authenticated; waiting for ready`<br>- `auth_failure`: `Auth failure reason=... (will clear saved login)` |
| **5. Ready & State Nudge** | `ready`, `change_state`, `nudgeTimer` | `change_state` raw state value; `nudgeTimer` firing after 15s (`getState()` result or exception); `Client is READY (+Xms from init start)` + `qrCodeData` cleared. |
| **6. Failure & Classification** | `waClient.initialize().catch(...)` | Error `name`, `message`, `phase` active at failure (`browser_launch` \| `page_load` \| `auth_inject`), `isLaunchTimeout` boolean, `startFailures / MAX_START_FAILURES`, explicit decision: `preserving saved session` vs `clearing saved session`, and either `scheduling retry in Xs` or `halting retries (awaiting manual Connect WhatsApp)`. |
| **7. Disconnected & Teardown** | `disconnected`, `destroyWhatsApp()` | `disconnected` reason argument; `destroyWhatsApp()` start, `browserPid`, `client.destroy()` outcome + elapsed ms, `SIGTERM` -> `SIGKILL` escalation if process remained alive, `reapStrayChromium()` result, and `destroyWhatsApp() complete (+Xms)`. |
| **8. HTTP / UI Actions** | `whatsapp.controller.ts` | `POST /api/whatsapp/connect` (who/when requested, previous status -> new status) and `GET /api/whatsapp/groups` count / skip reason. |

### Expected Healthy Trace vs. Traceable Failure
With these logs, any future issue immediately pinpoints the exact failing step:
- Stuck between **Step 2 (`Config & Spawn`)** and **Step 3 (`Browser Launch`)** -> Chromium binary crash, missing shared library, or OS memory/swap limit.
- Stuck after **`DevTools listening`**, before **`loading_screen`** -> `web.whatsapp.com` network/DNS issue or cached web version load failure.
- Stuck between **`loading_screen`** and **`qr` / `authenticated`** -> WhatsApp Web JS evaluation or `--js-flags=--max-old-space-size` OOM inside renderer (`Target closed` / renderer crash).
- Stuck between **`authenticated`** and **`ready`** -> WhatsApp Web sync/nudge issue (`authTimeoutMs` / `getState()`).

---

## 6. Post-Implementation Verification Checklist

Once the code fixes above are implemented and deployed, verify with these checks:

1. **Idle boot (before clicking "Connect WhatsApp", assuming no saved session):**
   ```bash
   docker logs hr-app --tail 100
   docker stats --no-stream
   ps aux | grep -E "chromium|defunct"
   ```
   - Expected: **Zero** Chromium processes running, `hr-app` stays around ~80–150 MiB, `vectors.resyncAll` finishes cleanly with zero BullMQ `Lock mismatch` or Redis `ETIMEDOUT` errors, and **zero `<defunct>` zombies**.

2. **Clicking "Connect WhatsApp" in the UI (`/scanners`):**
   ```bash
   docker logs -f hr-app | grep -E "\[WA\]|WhatsApp"
   ```
   - Expected: Logs trace `[WA][attempt=#1][+0ms] Pre-Launch ...` -> `Browser launched (pid=...)` -> `loading_screen` -> `QR payload received` within ~20–90s (well under the `180000 ms` launch timeout), and QR image appears in the modal.

3. **Memory, ZRAM, and Zombie Check under active Chromium:**
   ```bash
   free -h
   swapon --show
   ps aux | grep defunct
   curl -s http://127.0.0.1:3001/api/health
   ```
   - Expected: `/dev/zram0` no longer pegs at 100% from endless retries, no `<defunct>` processes pile up, and `/api/health` responds promptly without SSR icon timeouts.
