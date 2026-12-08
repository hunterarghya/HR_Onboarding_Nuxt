<script setup lang="ts">
interface ManualShot {
  id: string
  label: string
  src: string
  caption: string
}

interface ManualStep {
  navLabel: string
  icon: string
  title: string
  copy: string
  sequence: string[]
  bullets: string[]
  shots: ManualShot[]
}

const steps: ManualStep[] = [
  {
    navLabel: '01 · Create a role',
    icon: 'i-lucide-briefcase',
    title: 'Start with the role.',
    copy: 'Define what a great applicant looks like. Posting a role creates a public Google Form right away and prepares the role for resume matching.',
    sequence: ['Add role details', 'Choose Manual or Auto', 'Post & share form link'],
    bullets: [
      'Enter the role title, annual salary range, minimum experience, required skills, qualifications and location.',
      'Manual mode skips resume filtering and brings all applicants straight in so HR can review everyone directly.',
      'Auto mode matches resumes by meaning against your job role and automatically shortlists candidates who score at or above your threshold.',
      'Optionally adjust weights for Skills, Projects and Experience, then copy the generated Google Form URL from the Job Roles card.'
    ],
    shots: [
      {
        id: 'jobs-overview',
        label: 'Jobs Workspace',
        src: '/images/landing/create_job_page.png',
        caption: 'Create Job Role form alongside posted Job Roles and auto-generated Google Form links.'
      },
      {
        id: 'job-details',
        label: 'Role & Threshold',
        src: '/images/landing/jobform1.png',
        caption: 'Set salary range, experience floor, skills, Manual vs Auto mode and minimum match threshold.'
      },
      {
        id: 'job-weights',
        label: 'Scoring Weights',
        src: '/images/landing/jobform2.png',
        caption: 'Fine-tune Skills, Projects and Experience weights before posting the job.'
      }
    ]
  },
  {
    navLabel: '02 · Plug in your AI key',
    icon: 'i-lucide-key-round',
    title: 'Connect your Groq or Gemini AI key.',
    copy: 'Email filtering and calendar reading rely on your own AI key. Plug one in and test it before running your first scan.',
    sequence: ['Pick Groq or Gemini', 'Paste API key & pick model', 'Click Test to verify'],
    bullets: [
      'Open Settings → AI model and paste your own Groq or Gemini API key (your key stays protected on the server).',
      'Click Load models to browse supported models from your provider and pick the one you prefer.',
      'Use the Test button anytime to confirm the connection works and check response speed.',
      'If a key reaches its quota during a scan, Hunter HR surfaces it immediately so you can paste a fresh key and continue.'
    ],
    shots: [
      {
        id: 'ai-settings',
        label: 'AI Model & Keys',
        src: '/images/landing/plugmodel.png',
        caption: 'Settings → AI model showing saved Groq/Gemini keys, model selector and live Test confirmation.'
      }
    ]
  },
  {
    navLabel: '03 · Collect applications',
    icon: 'i-lucide-zap',
    title: 'Open the doors candidates already use.',
    copy: 'Gather resumes from Gmail, WhatsApp groups and Google Forms into one place. Each channel remembers where the last scan stopped.',
    sequence: ['Pair WhatsApp once', 'Pick sources to scan', 'Collect new resumes'],
    bullets: [
      'Scan Emails checks Gmail messages with PDF attachments and filters out everything that is not a job application.',
      'Link WhatsApp once using the in-app QR code, pick the hiring groups to watch, and collect PDFs shared there.',
      'Scan All Forms gathers Google Form responses and retrieves uploaded resumes or valid PDF links.'
    ],
    shots: [
      {
        id: 'scanners-hub',
        label: 'All Scanners',
        src: '/images/landing/scanners.png',
        caption: 'Email Scanner, WhatsApp Connector, WhatsApp Groups and Google Forms Scanner in one view.'
      },
      {
        id: 'wa-qr',
        label: 'WhatsApp QR Pair',
        src: '/images/landing/whatsapp_connect_qr.png',
        caption: 'Scan the QR code from Linked Devices in WhatsApp once to connect.'
      },
      {
        id: 'wa-groups',
        label: 'Select Groups',
        src: '/images/landing/whatsapp_groups.png',
        caption: 'Pick the specific WhatsApp groups where teammates share referral resumes.'
      }
    ]
  },
  {
    navLabel: '04 · Review candidates',
    icon: 'i-lucide-users',
    title: 'See the whole candidate pool.',
    copy: 'Every resume is matched against your open positions and placed in one searchable table — including general applicants who apply outside listed roles.',
    sequence: ['Search & filter pool', 'Open private PDF', 'Update candidate status'],
    bullets: [
      'View candidate name, source (Gmail, WhatsApp or Google Forms), matched role, match score and current status.',
      'If someone applies to contribute to a role that is not listed yet, Hunter HR welcomes them under the Open pool so great talent is never dropped.',
      'Filter by role, source, score range or status, and open any resume PDF securely from the table.'
    ],
    shots: [
      {
        id: 'candidates-table',
        label: 'Candidates Table',
        src: '/images/landing/candidates.png',
        caption: 'All Candidates and Selected Candidates tables with filters, scores, PDF links and statuses.'
      }
    ]
  },
  {
    navLabel: '05 · Schedule interviews',
    icon: 'i-lucide-calendar-check',
    title: 'Create interview slots & sync Google Calendar.',
    copy: 'Book interview dates inside Hunter HR and keep your schedule automatically synchronized with Google Calendar.',
    sequence: ['Pick date & time', 'Set mode & capacity', 'Sync with Google Calendar'],
    bullets: [
      'Choose a date on the calendar, pick the job role, set start/end times, choose online or in-person mode, and enter the venue or meeting link.',
      'Set Max Candidates and optional Buffer Slots for each interview block.',
      'Events are added to your Google Calendar automatically, and interviews created or edited directly in Google Calendar sync straight back into Hunter HR.'
    ],
    shots: [
      {
        id: 'calendar-scheduler',
        label: 'Interview Scheduler',
        src: '/images/landing/interview_event.png',
        caption: 'Monthly interview calendar, event creation form and automatic Google Calendar sync.'
      }
    ]
  },
  {
    navLabel: '06 · Assign candidates',
    icon: 'i-lucide-user-check',
    title: 'Fill slots without the spreadsheet shuffle.',
    copy: 'Assign shortlisted candidates by hand or let Hunter HR place top scorers into open interview slots cleanly.',
    sequence: ['Open event card', 'Pick manually or Auto Select', 'Review allotted list'],
    bullets: [
      'Choose Candidates Manually lets you pick from eligible applicants sorted from highest score down.',
      'Auto Select fills an interview block up to its Max Candidates and Buffer Slots automatically.',
      'Distribute remaining candidates across all upcoming dates for a role without ever booking the same person twice.'
    ],
    shots: [
      {
        id: 'slot-assignment',
        label: 'Slot Assignment',
        src: '/images/landing/interview_event.png',
        caption: 'Scheduled event panel with manual picker, auto-assign button and unsent invite counter.'
      }
    ]
  },
  {
    navLabel: '07 · Finalize selection',
    icon: 'i-lucide-award',
    title: 'Capture offer details on selection.',
    copy: 'When a candidate clears interviews, marking them as Selected saves their offer details and moves them into the Selected Candidates record.',
    sequence: ['Mark status Selected', 'Enter offer package', 'Track in Selected table'],
    bullets: [
      'Move candidates through applied, shortlisted, hold, rejected or selected right from the Candidates page.',
      'Selecting a candidate opens a quick form for Offered Role, Salary Offered, Location and Joining Date.',
      'Filter the Selected Candidates table by offered role, location, joining date range and offer email status.'
    ],
    shots: [
      {
        id: 'selection-modal',
        label: 'Finalize Selection',
        src: '/images/landing/selection_form.png',
        caption: 'Finalize Selection dialog capturing offered role, salary, location and joining date.'
      },
      {
        id: 'selected-table',
        label: 'Selected Candidates',
        src: '/images/landing/candidates.png',
        caption: 'Selected Candidates table keeping hired records and offer status in one view.'
      }
    ]
  },
  {
    navLabel: '08 · Send bulk emails',
    icon: 'i-lucide-mail-check',
    title: 'Send bulk emails in one click.',
    copy: 'Write reusable email templates once using simple placeholders, then bulk-send personalized interview invites and offer letters straight from your Gmail.',
    sequence: ['Customize template tags', 'Send invites per event', 'Send bulk offer letters'],
    bullets: [
      'Dynamic placeholders fill in real details automatically — for example, "Hello {{name}}, you are invited for {{role_applied}} on {{interview_date}}" turns into each person\'s name, role and date when sent.',
      'To bulk-mail interview invites, open the Interviews page and click the Send button inside each scheduled event card where allotted candidates are listed.',
      'To bulk-mail offer letters, open the Candidates page and click Send Offer Letters above the Selected Candidates table — already-mailed candidates are skipped automatically.'
    ],
    shots: [
      {
        id: 'templates-editor',
        label: 'Templates Editor',
        src: '/images/landing/mail_templates.png',
        caption: 'Email Templates editor with live preview toggle and clickable dynamic placeholders.'
      }
    ]
  },
  {
    navLabel: '09 · Track tasks',
    icon: 'i-lucide-list-checks',
    title: 'Follow progress in plain words.',
    copy: 'Scans, bulk email runs, calendar syncs and job matching run smoothly in the background so your screen never freezes.',
    sequence: ['Start a scan or mail batch', 'Open Tasks page', 'See results & alerts'],
    bullets: [
      'Check the Tasks page anytime to see what is running, waiting, scheduled or finished.',
      'Every item shows a clear plain-English status — such as how many new candidates were found or how many emails went out.',
      'If an AI key runs out of quota or an action needs attention, the exact reason appears right here.'
    ],
    shots: [
      {
        id: 'tasks-monitor',
        label: 'Background Tasks',
        src: '/images/landing/tasks.png',
        caption: 'Tasks page showing resume scans, bulk emails, calendar syncs and job matching progress.'
      }
    ]
  }
]

const currentStep = ref(0)
const selectedShotId = ref(steps[0]!.shots[0]!.id)
const zoomOpen = ref(false)

const activeStep = computed(() => steps[currentStep.value]!)
const activeShot = computed(() => activeStep.value.shots.find(s => s.id === selectedShotId.value) ?? activeStep.value.shots[0]!)
const stepBadge = computed(() => `STEP ${String(currentStep.value + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`)

const shotTabItems = computed(() => activeStep.value.shots.map(s => ({
  label: s.label,
  value: s.id
})))

watch(currentStep, (idx) => {
  selectedShotId.value = steps[idx]!.shots[0]!.id
})

const goPrevious = () => {
  currentStep.value = Math.max(0, currentStep.value - 1)
}

const goNext = () => {
  currentStep.value = currentStep.value === steps.length - 1 ? 0 : currentStep.value + 1
}
</script>

<template>
  <UPageSection
    id="manual"
    headline="A guided product manual"
    title="From “we're hiring” to “you're hired”."
    description="A step-by-step tour of Hunter HR using real workspace screens. Jump to any stage, or walk through the full workflow from posting a role to tracking tasks."
    class="border-t border-default bg-elevated/30"
  >
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-1.5">
        <UButton
          v-for="(step, idx) in steps"
          :key="step.navLabel"
          :label="step.navLabel"
          :icon="step.icon"
          :color="currentStep === idx ? 'primary' : 'neutral'"
          :variant="currentStep === idx ? 'soft' : 'ghost'"
          block
          class="justify-start"
          @click="currentStep = idx"
        />
      </div>

      <UCard class="lg:col-span-8" :ui="{ body: 'p-6 sm:p-8 space-y-6' }">
        <div class="space-y-4">
          <UBadge color="primary" variant="subtle" size="sm">
            {{ stepBadge }}
          </UBadge>

          <h3 class="text-2xl font-bold text-highlighted">
            {{ activeStep.title }}
          </h3>

          <p class="text-muted">
            {{ activeStep.copy }}
          </p>

          <div class="flex items-center flex-wrap gap-2 py-1">
            <template v-for="(item, idx) in activeStep.sequence" :key="item">
              <UIcon
                v-if="idx > 0"
                name="i-lucide-chevron-right"
                class="size-4 text-primary shrink-0"
              />
              <span class="rounded-md border border-default bg-elevated/60 px-2.5 py-1 text-xs font-semibold text-highlighted">
                {{ item }}
              </span>
            </template>
          </div>

          <ul class="space-y-2 pt-1">
            <li
              v-for="bullet in activeStep.bullets"
              :key="bullet"
              class="flex items-start gap-2.5 text-sm text-default"
            >
              <UIcon name="i-lucide-check" class="size-4 text-primary shrink-0 mt-0.5" />
              <span>{{ bullet }}</span>
            </li>
          </ul>
        </div>

        <div class="space-y-3">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <UTabs
              v-if="activeStep.shots.length > 1"
              v-model="selectedShotId"
              :items="shotTabItems"
              :content="false"
              size="xs"
              variant="pill"
            />
            <UBadge
              v-else
              color="neutral"
              variant="outline"
              size="sm"
            >
              {{ activeShot.label }}
            </UBadge>

            <UButton
              label="Expand"
              icon="i-lucide-maximize-2"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="zoomOpen = true"
            />
          </div>

          <div class="rounded-lg border border-default overflow-hidden bg-default">
            <img
              :src="activeShot.src"
              :alt="activeShot.caption"
              class="w-full h-auto block cursor-pointer"
              @click="zoomOpen = true"
            >
            <p class="px-3 py-2 text-xs text-muted border-t border-default bg-elevated/40">
              {{ activeShot.caption }}
            </p>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-default">
          <UButton
            label="Previous"
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="ghost"
            :disabled="currentStep === 0"
            @click="goPrevious"
          />

          <UButton
            :label="currentStep === steps.length - 1 ? 'Back to step 1' : 'Next step'"
            :trailing-icon="currentStep === steps.length - 1 ? 'i-lucide-rotate-ccw' : 'i-lucide-chevron-right'"
            color="primary"
            variant="soft"
            @click="goNext"
          />
        </div>
      </UCard>
    </div>

    <UModal
      v-model:open="zoomOpen"
      :title="activeShot.label"
      :description="activeShot.caption"
      :ui="{ content: 'max-w-5xl' }"
    >
      <template #body>
        <img
          :src="activeShot.src"
          :alt="activeShot.caption"
          class="w-full h-auto rounded-lg border border-default"
        >
      </template>
    </UModal>
  </UPageSection>
</template>
