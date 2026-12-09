import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pkg, { type Client as WAClient, type ClientOptions } from 'whatsapp-web.js'
import qrcode from 'qrcode'
import { config } from '~~/server/config/env'
import { roleDuties } from '~~/server/core/app-role'
import { fetchMessagesSince } from './fetch-back'

const { Client, LocalAuth } = pkg

/** A PDF found in a group chat (base64 data). */
export interface WhatsAppPdf {
  filename: string
  data: string
  sender: string
  source: 'WhatsApp'
  timestamp: Date
}

export interface WhatsAppClientStatus {
  status: string
  qrCodeData: string | null
  phase: string
  lastError: string | null
}

const AUTH_PATH = './whatsapp-auth'
const SESSION_PATH = path.join(AUTH_PATH, 'session')
const CACHE_PATH = path.join(AUTH_PATH, '.wwebjs_cache')
const LAUNCH_TIMEOUT_MS = 180_000
const PROTOCOL_TIMEOUT_MS = 180_000
const AUTH_TIMEOUT_MS = 180_000
const MAX_START_FAILURES = 3

export const WHATSAPP_DISABLED_REASON = 'WhatsApp connector feature is disabled temporarily for low memory servers.'

let client: WAClient | null = null
let qrCodeData: string | null = null
let status = 'disconnected'
let phase = 'idle'
let lastError: string | null = null
let initialized = false
let retryTimer: ReturnType<typeof setTimeout> | null = null
let nudgeTimer: ReturnType<typeof setTimeout> | null = null
let destroying: Promise<void> | null = null
/** Failed starts in a row; reset once WhatsApp gets as far as a QR code, a login, or a manual retry */
let startFailures = 0
let attempt = 0
let attemptStartedAt = 0

const elapsedMs = () => (attemptStartedAt ? Date.now() - attemptStartedAt : 0)

const waLog = (step: string, details?: string): void => {
  console.log(`[WA][attempt=#${attempt}][+${elapsedMs()}ms][${phase}] ${step}${details ? ` | ${details}` : ''}`)
}

const waErr = (step: string, err?: unknown): void => {
  const detail = err instanceof Error ? `${err.name}: ${err.message}` : err ? String(err) : ''
  console.error(`[WA][attempt=#${attempt}][+${elapsedMs()}ms][${phase}] ERROR ${step}${detail ? ` | ${detail}` : ''}`)
}

const memSnapshot = (): string => {
  const freeMiB = Math.round(os.freemem() / (1024 * 1024))
  const totalMiB = Math.round(os.totalmem() / (1024 * 1024))
  const load = os.loadavg().map(n => n.toFixed(2)).join(',')
  return `freeMem=${freeMiB}/${totalMiB}MiB loadAvg=[${load}]`
}

const reapStrayChromium = (): boolean => {
  if (process.platform !== 'linux') return false
  try {
    // Only kill leftover Chromium processes holding this app's WhatsApp session directory
    execFileSync('pkill', ['-9', '-f', 'whatsapp-auth/session'], { stdio: 'ignore' })
    return true
  } catch {
    // pkill exits 1 when no matching process exists
    return false
  }
}

const cleanupLocks = (dir: string): number => {
  if (!fs.existsSync(dir)) return 0
  let removed = 0
  try {
    const files = fs.readdirSync(dir)
    for (const file of files) {
      const fullPath = path.join(dir, file)
      if (fs.lstatSync(fullPath).isDirectory()) {
        removed += cleanupLocks(fullPath)
      } else if (file === 'SingletonLock') {
        try {
          fs.unlinkSync(fullPath)
          removed++
        } catch {
          // lock file already gone or in use; safe to ignore
        }
      }
    }
  } catch {
    // best-effort cleanup; a missing or unreadable dir is not an error
  }
  return removed
}

/** Deletes the stored WhatsApp login (LocalAuth's session folder); the next start asks for a new QR scan. */
const clearSavedLogin = (): void => {
  waLog('Clearing saved WhatsApp login (session folder)')
  try {
    fs.rmSync(SESSION_PATH, { recursive: true, force: true })
    waLog('Saved WhatsApp login cleared')
  } catch (err) {
    waErr('Could not clear saved login', err)
  }
}

export const destroyWhatsApp = async (nextStatus = 'disconnected'): Promise<void> => {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
  if (nudgeTimer) {
    clearTimeout(nudgeTimer)
    nudgeTimer = null
  }
  if (destroying) return destroying

  destroying = (async () => {
    const teardownStart = Date.now()
    const current = client
    client = null
    qrCodeData = null

    const browserProc = current?.pupBrowser?.process() ?? null
    waLog('destroyWhatsApp() started', `hasClient=${Boolean(current)} browserPid=${browserProc?.pid ?? 'none'} nextStatus=${nextStatus}`)

    if (current) {
      try {
        await current.destroy()
        waLog('client.destroy() finished', `took=${Date.now() - teardownStart}ms`)
      } catch (err) {
        waErr('client.destroy() threw (browser may already be gone)', err)
      }

      if (browserProc && browserProc.exitCode === null && !browserProc.killed) {
        try {
          browserProc.kill('SIGTERM')
          waLog('Sent SIGTERM to browser process', `pid=${browserProc.pid}`)
          await new Promise(resolve => setTimeout(resolve, 1000))
          if (browserProc.exitCode === null && !browserProc.killed) {
            browserProc.kill('SIGKILL')
            waLog('Escalated to SIGKILL on browser process', `pid=${browserProc.pid}`)
          }
        } catch (err) {
          waErr('Failed killing browser process', err)
        }
      }
    }

    const reaped = reapStrayChromium()
    initialized = false
    status = nextStatus
    if (nextStatus !== 'error') phase = 'idle'
    waLog('destroyWhatsApp() complete', `strayReaped=${reaped} took=${Date.now() - teardownStart}ms`)
  })().finally(() => {
    destroying = null
  })

  return destroying
}

const scheduleRestart = async (delayMs: number): Promise<void> => {
  if (retryTimer || destroying) return
  waLog('Scheduling restart', `delayMs=${delayMs} preserveSession=true`)
  await destroyWhatsApp('error')
  retryTimer = setTimeout(() => {
    retryTimer = null
    initWhatsApp('retry')
  }, delayMs)
}

export const initWhatsApp = (trigger: 'manual' | 'retry' = 'manual'): void => {
  if (config.app.lowMemory) {
    status = 'disabled'
    phase = 'disabled'
    lastError = WHATSAPP_DISABLED_REASON
    waLog('initWhatsApp() blocked', 'SRV_LOW_MEMORY=true')
    return
  }
  if (initialized || destroying) {
    waLog('initWhatsApp() skipped', `initialized=${initialized} destroying=${Boolean(destroying)} status=${status}`)
    return
  }
  if (!roleDuties(config.app.role).runsWhatsApp) {
    waLog('initWhatsApp() skipped', `APP_ROLE=${config.app.role} does not run WhatsApp`)
    return
  }

  initialized = true
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }

  attempt++
  attemptStartedAt = Date.now()
  status = 'initializing'
  phase = 'pre_launch'
  lastError = null
  qrCodeData = null

  const hasSession = fs.existsSync(SESSION_PATH)
  const reaped = reapStrayChromium()
  const locksRemoved = cleanupLocks(AUTH_PATH)
  waLog('Pre-launch checks complete', `trigger=${trigger} hasSession=${hasSession} reapedStray=${reaped} locksRemoved=${locksRemoved} ${memSnapshot()}`)

  const chromiumArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--no-zygote',
    '--disable-gpu',
    '--renderer-process-limit=1',
    '--js-flags=--max-old-space-size=256'
  ]
  const execPath = config.whatsapp.executablePath
  const execExists = execPath ? fs.existsSync(execPath) : false
  const cacheExists = fs.existsSync(CACHE_PATH)

  phase = 'spawning_browser'
  waLog(
    'Constructing WhatsApp Client',
    `executablePath=${execPath ?? 'puppeteer-default'} exists=${execExists} cacheExists=${cacheExists} launchTimeoutMs=${LAUNCH_TIMEOUT_MS} protocolTimeoutMs=${PROTOCOL_TIMEOUT_MS} authTimeoutMs=${AUTH_TIMEOUT_MS}`
  )

  const waClient = new Client({
    authStrategy: new LocalAuth({ dataPath: AUTH_PATH }),
    // Generous timeout for low-CPU / low-RAM servers so Client.inject doesn't abort prematurely
    authTimeoutMs: AUTH_TIMEOUT_MS,
    // The current WhatsApp Web, cached next to the session (a volume in Docker). The remote copy this
    // used to load from no longer exists (404), and WhatsApp couldn't start with it.
    webVersionCache: { type: 'local', path: CACHE_PATH },
    puppeteer: {
      args: chromiumArgs,
      executablePath: execPath,
      headless: true,
      timeout: LAUNCH_TIMEOUT_MS,
      protocolTimeout: PROTOCOL_TIMEOUT_MS
    }
  } as ClientOptions)
  client = waClient

  waClient.on('qr', (qr: string) => {
    if (client !== waClient) return
    const firstQr = status !== 'qr'
    phase = 'awaiting_qr_scan'
    status = 'qr'
    startFailures = 0
    lastError = null
    if (firstQr) waLog('QR payload received', `len=${qr.length} ${memSnapshot()}`)
    qrcode.toDataURL(qr, (err: Error | null | undefined, url: string) => {
      if (client !== waClient) return
      if (err) {
        waErr('qrcode.toDataURL failed', err)
        return
      }
      qrCodeData = url
      if (firstQr) waLog('QR DataURL generated; ready for UI scan', `dataUrlBytes=${url.length}`)
    })
  })

  waClient.on('ready', () => {
    if (client !== waClient) return
    phase = 'ready'
    status = 'ready'
    startFailures = 0
    lastError = null
    qrCodeData = null
    const pid = waClient.pupBrowser?.process()?.pid ?? 'unknown'
    waLog('Client is READY', `pupPid=${pid} ${memSnapshot()}`)
  })

  waClient.on('authenticated', () => {
    if (client !== waClient) return
    phase = 'authenticated_syncing'
    if (status !== 'ready') status = 'authenticated'
    qrCodeData = null
    waLog('Authenticated! Waiting for ready event', `pupPid=${waClient.pupBrowser?.process()?.pid ?? 'unknown'}`)

    if (nudgeTimer) clearTimeout(nudgeTimer)
    nudgeTimer = setTimeout(async () => {
      nudgeTimer = null
      if (client === waClient && status === 'authenticated') {
        waLog('Nudging browser state after 15s (calling getState)')
        try {
          const isReady = await waClient.getState()
          waLog('Nudge getState() returned', `state=${String(isReady)}`)
          if (client === waClient && isReady === 'CONNECTED') {
            phase = 'ready'
            status = 'ready'
            waLog('Nudge successful; promoted state to READY')
          }
        } catch (err) {
          waErr('Nudge getState() failed (waiting on ready event)', err)
        }
      }
    }, 15000)
  })

  waClient.on('auth_failure', (msg: string) => {
    if (client !== waClient) return
    phase = 'auth_failure'
    status = 'error'
    lastError = msg || 'WhatsApp authentication failed'
    waErr('WhatsApp auth_failure event; clearing saved session', msg)
    clearSavedLogin()
    void destroyWhatsApp('error')
  })

  waClient.on('loading_screen', (percent: number, message: string) => {
    if (client !== waClient) return
    phase = 'loading_whatsapp_web'
    waLog(`Loading screen: ${percent}% - ${message}`, `pupPid=${waClient.pupBrowser?.process()?.pid ?? 'unknown'}`)
  })

  waClient.on('change_state', (state: string) => {
    if (client !== waClient) return
    waLog('WhatsApp state change', `state=${state}`)
  })

  waClient.on('disconnected', (reason: string) => {
    if (client !== waClient) return
    phase = 'disconnected'
    waLog('Disconnected event received; tearing down browser', `reason=${String(reason)}`)
    if (String(reason).toUpperCase() === 'LOGOUT') {
      clearSavedLogin()
    }
    void destroyWhatsApp('disconnected')
  })

  waLog('Calling waClient.initialize()...')
  waClient.initialize()
    .then(() => {
      if (client !== waClient) return
      waLog('waClient.initialize() resolved (browser launched & page injected)', `pupPid=${waClient.pupBrowser?.process()?.pid ?? 'unknown'}`)
    })
    .catch(async (err: unknown) => {
      if (client !== waClient) return
      const errMsg = err instanceof Error ? err.message : String(err)
      const isLaunchTimeout = (err instanceof Error && err.name === 'TimeoutError') || errMsg.includes('WS endpoint URL')
      const failedPhase = phase

      startFailures++
      status = 'error'
      phase = 'failed'
      lastError = errMsg
      waErr(`waClient.initialize() failed during phase=${failedPhase} (attempt ${startFailures}/${MAX_START_FAILURES}, launchTimeout=${isLaunchTimeout})`, err)

      if (startFailures < MAX_START_FAILURES) {
        const retryInMs = startFailures * 15_000
        waLog(`Retrying in ${retryInMs / 1000}s`, `preservingSession=true ${memSnapshot()}`)
        await scheduleRestart(retryInMs)
      } else {
        waLog(`Reached MAX_START_FAILURES (${MAX_START_FAILURES}); halting auto-retries`, `preservingSession=true ${memSnapshot()}`)
        await destroyWhatsApp('error')
      }
    })
}

export const connectWhatsApp = (): WhatsAppClientStatus => {
  if (config.app.lowMemory) {
    waLog('connectWhatsApp() blocked', 'SRV_LOW_MEMORY=true')
    return getWhatsAppStatus()
  }
  if (status === 'ready' || status === 'authenticated') {
    waLog('connectWhatsApp() ignored; already active', `status=${status}`)
    return getWhatsAppStatus()
  }
  if (initialized && !destroying) {
    waLog('connectWhatsApp() joined in-progress initialization', `status=${status}`)
    return getWhatsAppStatus()
  }

  startFailures = 0
  lastError = null
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }

  if (destroying) {
    waLog('connectWhatsApp() waiting for active teardown before starting')
    status = 'initializing'
    phase = 'waiting_teardown'
    void destroying.then(() => initWhatsApp('manual'))
  } else {
    initWhatsApp('manual')
  }

  return getWhatsAppStatus()
}

export const disconnectWhatsApp = async (): Promise<WhatsAppClientStatus> => {
  waLog('disconnectWhatsApp() requested manually')
  startFailures = 0
  lastError = null
  await destroyWhatsApp('disconnected')
  return getWhatsAppStatus()
}

export const getWhatsAppStatus = (): WhatsAppClientStatus => {
  if (config.app.lowMemory) {
    return { status: 'disabled', qrCodeData: null, phase: 'disabled', lastError: WHATSAPP_DISABLED_REASON }
  }
  return { status, qrCodeData, phase, lastError }
}

export const getGroups = async () => {
  if (status !== 'ready') {
    console.log(`--- WhatsApp: Group fetch skipped (Status: ${status}) ---`)
    return []
  }

  // A failure is thrown, not turned into [] — an empty list reads as "you're in no groups"
  console.log('--- WhatsApp: Fetching groups... ---')
  let chats = await client!.getChats()
  let groups = chats.filter(chat => chat.isGroup)

  if (groups.length === 0) {
    console.log('--- WhatsApp: No groups in memory, waiting 3s to retry... ---')
    await new Promise(r => setTimeout(r, 3000))
    chats = await client!.getChats()
    groups = chats.filter(chat => chat.isGroup)
  }

  console.log(`--- WhatsApp: Found ${groups.length} groups ---`)
  return groups.map(chat => ({ id: chat.id._serialized, name: chat.name }))
}

export const fetchPDFsFromGroup = async (groupId: string, sinceDate: Date | null = null) => {
  if (status !== 'ready') return []
  console.log(`--- WhatsApp: Scanning Group ${groupId} (Doc-Based) ---`)

  try {
    const chat = await client!.getChatById(groupId)
    console.log(`--- WhatsApp: Fetching messages for ${chat.name} ---`)

    // everything since the last scan, not just the last 100 messages
    const messages = await fetchMessagesSince(limit => chat.fetchMessages({ limit }), sinceDate)
    console.log(`--- WhatsApp: Found ${messages.length} messages. Checking media... ---`)

    const attachments: WhatsAppPdf[] = []

    for (const msg of messages) {
      if (sinceDate) {
        const msgDate = new Date(msg.timestamp * 1000)
        if (msgDate <= sinceDate) {
          console.log(`--- WhatsApp: Skipping msg from ${msgDate.toISOString()} (before sinceDate: ${sinceDate.toISOString()}) ---`)
          continue
        }
      }

      if (msg.hasMedia) {
        console.log(`--- WhatsApp: Message has media. Type: ${msg.type}, Timestamp: ${new Date(msg.timestamp * 1000).toISOString()} ---`)
        try {
          const media = await msg.downloadMedia()

          if (media && media.data) {
            console.log(`--- WhatsApp: Media downloaded successfully. Mimetype: ${media.mimetype}, Filename: ${media.filename} ---`)
            if (media.mimetype === 'application/pdf' || (media.filename && media.filename.toLowerCase().endsWith('.pdf'))) {
              console.log(`--- WhatsApp: ✅ PDF Identified: ${media.filename || 'PDF'} ---`)
              attachments.push({
                filename: media.filename || 'resume.pdf',
                data: media.data,
                sender: msg.author || msg.from,
                source: 'WhatsApp',
                timestamp: new Date(msg.timestamp * 1000)
              })
            } else {
              console.log(`--- WhatsApp: Media is not a PDF (skipped) ---`)
            }
          } else {
            console.log(`--- WhatsApp: downloadMedia returned null or no data ---`)
          }
        } catch (downloadErr) {
          console.error(`--- WhatsApp: ❌ downloadMedia Error: ${(downloadErr as Error).message} ---`)
        }
      } else {
        // console.log(`--- WhatsApp: Message has no media ---`)
      }
    }

    console.log(`--- WhatsApp: ${attachments.length} new PDFs from ${chat.name} ---`)
    return attachments
  } catch (err) {
    console.error('--- WhatsApp Global Error ---', err)
    return []
  }
}
