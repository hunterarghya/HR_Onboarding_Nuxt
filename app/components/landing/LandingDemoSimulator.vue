<script setup lang="ts">
type SourceKey = 'email' | 'form' | 'whatsapp'

interface Scenario {
  title: string
  copy: string
  steps: string[]
  summary: string
  screenshot: string
  screenshotLabel: string
}

const scenarios: Record<SourceKey, Scenario> = {
  email: {
    title: 'From Gmail inbox to offer letter.',
    copy: 'Every email attachment is filtered, scored, scheduled and ready for bulk invitations without leaving Hunter HR.',
    steps: [
      'Gmail inbox',
      'Filters job applications',
      'Screens & shortlists',
      'Books Google Calendar slot',
      'Bulk-mails invites & offers'
    ],
    summary: 'Only real job applications enter your candidate list, matched to your open roles and ready for interview scheduling.',
    screenshot: '/images/landing/scanners.png',
    screenshotLabel: 'Scanners · Email Scanner'
  },
  form: {
    title: 'From Google Form submission to selection.',
    copy: 'Applicants fill the form you posted with your role. Hunter HR pulls every response and carries it all the way to hiring.',
    steps: [
      'Google Form link',
      'Collects resume PDF',
      'Screens & shortlists',
      'Assigns interview date',
      'Bulk-mails invites & offers'
    ],
    summary: 'Uploaded files and public resume links flow directly into the same scored candidate pool.',
    screenshot: '/images/landing/scanners.png',
    screenshotLabel: 'Scanners · Google Forms Scanner'
  },
  whatsapp: {
    title: 'From WhatsApp group referral to hired record.',
    copy: 'Resumes shared in your hiring groups are picked up in one click and follow the exact same shortlisting and interview flow.',
    steps: [
      'WhatsApp groups',
      'Picks up shared PDFs',
      'Screens & shortlists',
      'Assigns interview date',
      'Bulk-mails invites & offers'
    ],
    summary: 'No manual forwarding chains — referred candidates appear alongside email and form applicants with scores and status.',
    screenshot: '/images/landing/whatsapp_groups.png',
    screenshotLabel: 'Scanners · WhatsApp'
  }
}

const sourceOptions: { key: SourceKey, label: string, icon: string }[] = [
  { key: 'email', label: 'Email', icon: 'i-lucide-mail' },
  { key: 'form', label: 'Google Form', icon: 'i-lucide-file-text' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'i-lucide-message-circle' }
]

const activeSource = ref<SourceKey>('email')
const current = computed(() => scenarios[activeSource.value])
</script>

<template>
  <UPageSection
    id="how"
    headline="Try the story"
    title="One connected path from application to hire."
    description="Collect applications in one click, screen and shortlist resumes automatically, schedule interviews alongside Google Calendar, bulk-mail invites, and finalize hires with offer letters."
    class="border-t border-default"
  >
    <UCard variant="subtle" :ui="{ body: 'p-6 sm:p-8' }">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div class="lg:col-span-5 space-y-4">
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="src in sourceOptions"
              :key="src.key"
              :label="src.label"
              :icon="src.icon"
              :color="activeSource === src.key ? 'primary' : 'neutral'"
              :variant="activeSource === src.key ? 'solid' : 'outline'"
              size="sm"
              @click="activeSource = src.key"
            />
          </div>

          <div class="rounded-lg border border-default bg-default overflow-hidden">
            <div class="flex items-center justify-between px-3 py-2 border-b border-default bg-elevated/50 text-xs text-muted">
              <span>{{ current.screenshotLabel }}</span>
              <UBadge color="neutral" variant="outline" size="xs">
                Workspace screen
              </UBadge>
            </div>
            <img
              :src="current.screenshot"
              :alt="current.screenshotLabel"
              class="w-full h-auto block"
            >
          </div>
        </div>

        <div class="lg:col-span-7">
          <UCard variant="outline" :ui="{ body: 'p-6 space-y-6' }" class="bg-default">
            <div>
              <h3 class="text-xl font-semibold text-highlighted">
                {{ current.title }}
              </h3>
              <p class="text-sm text-muted mt-1.5">
                {{ current.copy }}
              </p>
            </div>

            <div class="flex items-center flex-wrap gap-2">
              <template v-for="(step, idx) in current.steps" :key="step">
                <UIcon
                  v-if="idx > 0"
                  name="i-lucide-chevron-right"
                  class="size-4 text-primary shrink-0"
                />
                <div class="rounded-md border border-default bg-elevated/50 px-3 py-2 text-xs font-semibold text-highlighted">
                  {{ step }}
                </div>
              </template>
            </div>

            <UAlert
              color="success"
              variant="subtle"
              icon="i-lucide-check-circle-2"
              title="All in one pipeline"
              :description="current.summary"
            />
          </UCard>
        </div>
      </div>
    </UCard>
  </UPageSection>
</template>
