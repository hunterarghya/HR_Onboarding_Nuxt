import { config } from '~~/server/config/env'
import { roleDuties } from '~~/server/core/app-role'
import { destroyWhatsApp } from '~~/server/integrations/whatsapp/whatsapp.client'

// The WhatsApp browser session lives with the workers (it is what the WhatsApp scan task reads).
// On-demand mode: Chromium is NOT launched at boot to avoid CPU/RAM contention; clicking
// "Connect WhatsApp" in the UI starts it on demand.
export default defineNitroPlugin((nitroApp) => {
  if (!roleDuties(config.app.role).runsWhatsApp) return
  if (config.app.lowMemory) {
    console.log('[Plugin] WhatsApp disabled (SRV_LOW_MEMORY=true)')
    return
  }
  console.log(`[Plugin] WhatsApp standing by (on-demand mode; APP_ROLE=${config.app.role})`)
  nitroApp.hooks.hook('close', () => destroyWhatsApp())
})
