# Server Memory Optimization, WhatsApp Chromium Leak & Neon Recovery Guide

> **Target Server Spec:** 2 vCPUs · `952 MiB` physical RAM · `4.0 GiB` disk swap (`Ubuntu`)  
> **Primary Application File Reviewed:** [`server/integrations/whatsapp/whatsapp.client.ts`](./server/integrations/whatsapp/whatsapp.client.ts)  
> **Database Pool File Reviewed:** [`server/core/db/pool.ts`](./server/core/db/pool.ts)  
> **Status:** Part A applied on server · **Part B implemented in code** (ready to commit & push)

---

## 1. Issues Observed on the Server

When running the full stack (`hr-app`, `hr-redis`, `hr-qdrant`, connected to Neon Postgres) on a `952 MiB` RAM cloud VM, the server started cleanly, ran migrations, synced Qdrant vectors, and completed an initial Gmail scan. Minutes later, four symptoms appeared in sequence:

1. **WhatsApp Browser Hang & Crash Loop (`auth timeout`)**
   ```text
   [unhandledRejection] auth timeout
   [hr] ERROR (no request) failed auth timeout
   --- WhatsApp Init Error --- TimeoutError: Waiting failed: 60000ms exceeded
       at Client.inject (whatsapp-web.js/src/Client.js:139:55)
   ```
2. **Severe Disk Swap Thrashing & Process Explosion (`docker stats` & `free -h`)**
   ```text
   CONTAINER   CPU %    MEM USAGE / LIMIT     MEM %    NET I/O         BLOCK I/O         PIDS
   hr-app      31.62%   252.7MiB / 952.1MiB   26.54%   174MB / 39.2MB  35.4GB / 7.42GB   491
   hr-redis    0.40%    7.047MiB / 952.1MiB   0.74%    5.56MB / 2.48MB 111MB / 14.1MB    6
   hr-qdrant   0.01%    6.777MiB / 952.1MiB   0.71%    325kB / 328kB   668MB / 21.9MB    17

   Mem:  952Mi total · 512Mi used · 33Mi free · 445Mi buff/cache · 439Mi available
   Swap: 4.0Gi total · 1.3Gi used · 2.7Gi free
   ```
   - `hr-app` accumulated **`491` PIDs/threads** and **`35.4 GB` of block read I/O** (`7.42 GB` written) in under 25 minutes.
   - `ps aux --sort=-%mem` revealed **4 separate main Chromium browser processes** + **multiple renderer processes** running simultaneously against the exact same `--user-data-dir=/app/whatsapp-auth/session`.
3. **Neon Postgres Connection & TLS Timeouts (`pg-pool`)**
   ```text
   ERROR POST /api/candidates/scan-forms failed Authentication timed out
       at .output/server/node_modules/pg-pool/index.js:45:11
   ERROR GET /api/candidates?limit=10 failed Authentication timed out
       at .output/server/node_modules/pg-pool/index.js:45:11
   ERROR GET /api/jobs failed Client network socket disconnected before secure TLS connection was established
       at .output/server/node_modules/pg-pool/index.js:45:11
   ```
4. **Loopback & SSR Latency Spikes**
   - Local Qdrant `GET /collections` jumped from `0.2 ms` to `800–980 ms`.
   - SSR icon resolution logged `[Icon] loading icon 'lucide:...' timed out after 1500ms`.
   - Redis logged `WARNING Memory overcommit must be enabled!`.

---

## 2. Root Cause Analysis (RCA)

### Finding 1: Redis & Qdrant Are NOT the RAM Problem
`docker stats` proved that **`hr-redis` (`7.0 MiB`)** and **`hr-qdrant` (`6.8 MiB`)** consume less than **`14 MiB` combined**. Keep both in local Docker.

### Finding 2: `whatsapp.client.ts` Leaked 4 Concurrent Chromium Browsers
Inspection of [`server/integrations/whatsapp/whatsapp.client.ts`](./server/integrations/whatsapp/whatsapp.client.ts) alongside `ps aux` showed why `hr-app` exploded to `491` PIDs and `1.3 GiB` swap:

1. **Missing teardown on `disconnected` ([`L121–L125`](./server/integrations/whatsapp/whatsapp.client.ts#L121-L125)):**
   ```ts
   client.on('disconnected', () => {
     status = 'initializing'
     initialized = false
     setTimeout(() => initWhatsApp(), 5000)
   })
   ```
   When WhatsApp Web disconnects, the listener resets `initialized = false` and schedules `initWhatsApp()` **without calling `await client?.destroy()`**. The previous Chromium browser and all of its renderers remain alive in memory permanently.
2. **Orphaned Chromium children + premature `SingletonLock` deletion ([`L28–L54`](./server/integrations/whatsapp/whatsapp.client.ts#L28-L54), [`L127–L143`](./server/integrations/whatsapp/whatsapp.client.ts#L127-L143)):**
   - When `authTimeoutMs: 60000` fires on a slow 2-vCPU boot (`[unhandledRejection] auth timeout` + `Client.inject` 60s `TimeoutError`), child renderer/crashpad processes can outlive `client.destroy()`.
   - On retry, `cleanupLocks(AUTH_PATH)` unconditionally deletes Chromium's `SingletonLock` file on disk even if an earlier Chromium process is still alive, allowing **2, 3, and 4 Chromium instances** to run side-by-side on the same session directory.
3. **Unbounded renderer spawning:** Without `--renderer-process-limit=1`, each Chromium instance also spawns multiple heavy renderer processes (`~30–93 MiB` RSS each before swapping).

### Finding 3: Slow Disk Swap Thrashing + Neon Cold Wakeups
```text
  4 leaked Chromium browsers + Node/ONNX embeddings (~1.8+ GiB demand)
        │
        ▼ (952 MiB physical RAM exhausted)
  Linux pushes 1.3 GiB into slow block-storage disk swap (35.4 GB read I/O)
        │
        ├──► Node.js event loop stalls for seconds under I/O wait
        ├──► Chromium misses 60s authTimeoutMs -> spawns another leaked browser
        └──► After 5 min DB idle, Neon auto-suspends compute; when requests hit,
             Neon wakes up while Node's event loop is stalled mid-TLS + SCRAM
             handshake ──► "Authentication timed out" / TLS socket drop
```

**Why this is fixable on `952 MiB` RAM:**  
One healthy Chromium (`~180–240 MiB`) + Node (`~200–250 MiB`) + Redis (`7 MiB`) + Qdrant (`7 MiB`) totals **~420–500 MiB** — which **fits inside `952 MiB` RAM** once the Chromium leak is stopped and OS/V8 memory handling is tuned.

---

## 3. Step-by-Step Solutions

Apply **Part A** (server, OS, Docker & `.env` optimizations — zero code changes) first, then apply **Part B** (targeted WhatsApp client fixes in code) so the Chromium leak never recurs.

---

### Part A — Server, OS, V8 Heap & Neon Optimizations *(No Code Changes)*

#### Step A1: Immediately Clear the Existing Leaked Chromium Processes
Restart `hr-app` so the 4 stacked Chromium browsers are terminated cleanly:

```bash
docker compose restart dashboard
```

**Check:**
```bash
docker stats --no-stream
# Expect hr-app PIDS to drop from ~491 down to ~25–50 immediately.
```

---

#### Step A2: Enable `zram` (Compressed In-Memory Swap)
Oracle's `4.0 GiB` disk swap resides on network block storage (`35.4 GB` read thrashing). Adding **`zram`** gives the kernel ~`475 MiB` of ultra-fast LZ4-compressed in-RAM swap at higher priority (`100`) than disk swap, preventing event-loop freezes during temporary memory spikes (such as ONNX embedding load + WhatsApp Web startup).

```bash
sudo apt-get update && sudo apt-get install -y zram-tools

cat << 'EOF' | sudo tee /etc/default/zramswap
ALGO=lz4
PERCENT=50
PRIORITY=100
EOF

sudo systemctl restart zramswap
```

**Check:**
```bash
swapon --show
# Expect /dev/zram0 listed with PRIO 100 (higher than your disk swap file's priority, e.g. -2).
```

---

#### Step A3: Tune Ubuntu Kernel (`vm.overcommit_memory` & `vm.swappiness`)
- `vm.overcommit_memory = 1`: Eliminates Redis's `WARNING Memory overcommit must be enabled!` and ensures Redis `BGSAVE` forks succeed cleanly.
- `vm.swappiness = 10` (down from default `60`): Instructs Linux to keep active Node/Chromium heap pages in physical RAM instead of prematurely swapping them out.

```bash
cat << 'EOF' | sudo tee /etc/sysctl.d/99-hunterhr.conf
vm.overcommit_memory = 1
vm.swappiness = 10
EOF

sudo sysctl --system
```

**Check:**
```bash
sysctl vm.overcommit_memory vm.swappiness
# Expect:
# vm.overcommit_memory = 1
# vm.swappiness = 10
```

---

#### Step A4: Cap Node.js V8 Heap in Server `docker-compose.yml`
Without an explicit cap, Node.js V8 lets its heap grow well past `1 GB` before triggering full garbage collection. Adding `NODE_OPTIONS: --max-old-space-size=384` forces V8 to collect garbage aggressively within the VM's RAM budget while leaving headroom for ONNX (`@xenova/transformers`) native buffers and 1 Chromium process.

**File to edit on server:** `docker-compose.yml` → under `services.dashboard.environment:`
```yaml
    environment: &app-environment
      REDIS_URL: redis://redis:6379
      QDRANT_URL: http://qdrant:6333
      APP_ROLE: ${APP_ROLE_DASHBOARD:-all}
      HOST: 0.0.0.0
      PORT: "3000"
      NODE_ENV: production
      PUPPETEER_EXECUTABLE_PATH: /usr/bin/chromium
      EMBEDDINGS_CACHE_DIR: /app/data/models
      NODE_OPTIONS: --max-old-space-size=384
```

Recreate the app container:
```bash
docker compose up -d --force-recreate dashboard
```

**Check:**
```bash
docker exec hr-app node -e "console.log(Math.round(require('v8').getHeapStatistics().heap_size_limit / 1024 / 1024), 'MB')"
# Expect: ~400-420 MB (capped V8 heap)
```

---

#### Step A5: Neon Postgres `DATABASE_URL` Query-Parameter Change
Remove `&channel_binding=require` and change `sslmode=require` to `sslmode=verify-full` in your server `.env` (keep your existing host, user, password, and database name unchanged):

```text
Change ONLY the query string at the end of DATABASE_URL:

Before: .../<db_name>?sslmode=require&channel_binding=require
After:  .../<db_name>?sslmode=verify-full
```

**Why this helps:**
1. Removes the `SECURITY WARNING: The SSL modes 'prefer', 'require'...` startup warning from `pg-connection-string`.
2. Avoids extra SCRAM-SHA-256-PLUS channel-binding round-trips during TLS handshakes when Neon's compute wakes up from 5-minute auto-suspend.

Apply and restart:
```bash
docker compose up -d --force-recreate dashboard
```

**Check:**
```bash
docker compose logs --tail=30 dashboard | grep -iE "SECURITY WARNING|migrations|Database"
# Expect NO "SECURITY WARNING" lines.
```

---

### Part B — Code Fixes for WhatsApp Chromium Leak & Memory Cap *(Implemented)*

Part A kept the VM responsive (`hr-app` dropped from `491` PIDS / `252.7 MiB` to `19` PIDS / `75.14 MiB`, `/dev/zram0` is active at `476.1 MiB` priority `100`, V8 heap is capped at `396 MB`, and the Neon SSL warning is gone). Part B prevents `whatsapp.client.ts` from spawning duplicate Chromium browsers on disconnect or timeout.

#### Exact Files Changed
1. [`server/integrations/whatsapp/whatsapp.client.ts`](./server/integrations/whatsapp/whatsapp.client.ts)
2. [`server/plugins/40.whatsapp.ts`](./server/plugins/40.whatsapp.ts)

#### Exact Implementation Details

1. **Single-instance teardown & orphaned process sweep (`destroyWhatsApp()`, `reapStrayChromium()`, `scheduleRestart()` in `whatsapp.client.ts`):**
   - Added `retryTimer`, `nudgeTimer`, and serialized `destroying` promise locks so overlapping `disconnected` / error events cannot launch two browsers concurrently.
   - `destroyWhatsApp()` cancels pending timers, calls `await current.destroy()`, force-kills `current.pupBrowser?.process()` with `SIGKILL` if still alive, and on Linux runs `pkill -9 -f whatsapp-auth/session` (`reapStrayChromium()`) before `cleanupLocks(AUTH_PATH)` runs.
   - Wired `disconnected` and `initialize().catch(...)` through `scheduleRestart()` so the previous Chromium browser is completely torn down before any restart attempt.
   - Captured local `waClient` and ignored events (`if (client !== waClient) return`) from stale clients during teardown.

2. **Graceful Shutdown Hook ([`server/plugins/40.whatsapp.ts`](./server/plugins/40.whatsapp.ts)):**
   - Added `nitroApp.hooks.hook('close', () => destroyWhatsApp())` so container restarts and dev reloads cleanly stop Chromium.

3. **Higher `authTimeoutMs` (`60000` → `180000` in `whatsapp.client.ts`):**
   ```ts
   authTimeoutMs: 180000,
   ```
   Gives low-CPU / low-RAM servers 3 full minutes (matching `protocolTimeout: 180000`) for `Client.inject` and WhatsApp Web socket startup without timing out prematurely.

4. **Low-Memory Chromium Renderer Caps in `puppeteer.args` (`whatsapp.client.ts`):**
   Keep all existing flags (`--no-sandbox`, `--disable-setuid-sandbox`, `--disable-dev-shm-usage`, `--disable-accelerated-2d-canvas`, `--no-first-run`, `--no-zygote`, `--disable-gpu`) and appended:
   ```ts
   '--renderer-process-limit=1',
   '--js-flags=--max-old-space-size=256'
   ```
   - `--renderer-process-limit=1`: Stops Chromium from spawning 2–4 renderer processes per browser.
   - `--js-flags=--max-old-space-size=256`: Caps V8 memory inside WhatsApp Web's JavaScript page context.

*(Commit and push to `main` so GitHub Actions publishes the updated GHCR image, then run `docker compose pull && docker compose up -d` on the server.)*

---

## 4. End-to-End Verification Checklist (After Part A + Part B)

Run these checks in order on the server after `docker compose pull && docker compose up -d`:

1. **Single Chromium Instance Check:**
   ```bash
   docker stats --no-stream
   docker exec hr-app ps aux | grep -i chromium
   ```
   *Pass criteria:* `hr-app` `PIDS` stays around **`15–45`** (never `200+` or `491`), and `ps aux` shows only **1** main `--user-data-dir=/app/whatsapp-auth/session` browser + **1** renderer process.

2. **Swap & `zram` Health Check:**
   ```bash
   free -h && swapon --show
   ```
   *Pass criteria:* `/dev/zram0` handles minor bursts cleanly; slow disk swap usage remains near `0` / flat instead of climbing to `1.3 GiB`.

3. **WhatsApp Disconnect / Reconnect Stability Test:**
   - Check logs while linking via QR on `/scanners`, or restart container once (`docker compose restart dashboard`).
   *Pass criteria:* `--- WhatsApp: QR code ready` or `--- WhatsApp: Client is READY ---` appears within `120s` with **zero** `auth timeout` unhandled rejections and **zero** duplicate browser PIDs.

4. **Neon 5-Minute Idle Wakeup Check:**
   - Leave the app idle for **6 minutes** (letting Neon Free Tier auto-suspend).
   - Open `/jobs`, `/candidates`, and click **Scan All Forms** / **Scan WhatsApp**.
   *Pass criteria:* Requests complete after Neon's 1–3s cold start with **zero** `Authentication timed out` or `Client network socket disconnected` errors in `docker compose logs dashboard`.

5. **Full Health Endpoint Check:**
   ```bash
   curl -s http://127.0.0.1:3001/api/health
   ```
   *Pass criteria:* Returns HTTP `200` with `database: "ok"`, `queue: "ok"`, `vectorStore: "ok"`, `llm: "ok"`.
