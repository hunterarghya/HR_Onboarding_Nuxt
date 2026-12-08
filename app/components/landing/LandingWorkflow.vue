<script setup lang="ts">
const emit = defineEmits<{
  'open-login': []
}>()

const stages = [
  {
    code: '01 / COLLECT',
    title: 'Bring every source in.',
    description: 'Scan Gmail PDFs, selected WhatsApp groups and Google Form responses. Each scan remembers where it stopped.'
  },
  {
    code: '02 / UNDERSTAND',
    title: 'Read and match.',
    description: 'Extract candidate details, compare resume meaning against your job descriptions, and calculate a match score.'
  },
  {
    code: '03 / DECIDE',
    title: 'Keep HR in control.',
    description: 'Review the candidate pool, filter by role, source or score, and move people through applied, shortlisted, hold, rejected or selected.'
  },
  {
    code: '04 / COORDINATE',
    title: 'Make the next step happen.',
    description: 'Create interview events, stay synced with Google Calendar, assign candidates and bulk-send invites or offer letters.'
  }
]

const capabilities = [
  {
    icon: 'i-lucide-sparkles',
    title: 'Screen candidates with a single click',
    description: 'Bring applicants from Gmail, WhatsApp groups and Google Forms together into one unified candidate list in one click.'
  },
  {
    icon: 'i-lucide-key-round',
    title: 'Plug in your own Groq or Gemini key',
    description: 'Flexible AI plugins — connect your own Groq or Gemini API key in Settings, test the connection live, and swap keys anytime usage limits are reached.'
  },
  {
    icon: 'i-lucide-file-text',
    title: 'Reusable email templates with placeholders',
    description: 'Write "Hello {{name}}, welcome to {{company_name}}" once — every candidate\'s name, interview time and offer package fill in automatically when bulk-sent via Gmail.'
  },
  {
    icon: 'i-lucide-calendar-sync',
    title: 'Seamless Google Calendar bridge',
    description: 'Create interview slots in Hunter HR or bring in events created directly in Google Calendar so schedules stay aligned.'
  },
  {
    icon: 'i-lucide-list-checks',
    title: 'Visible progress on every background task',
    description: 'Scans, candidate matching and bulk mail batches run without freezing your screen — track every outcome on the Tasks page.'
  },
  {
    icon: 'i-lucide-shield-check',
    title: 'Safe resume links & private access',
    description: 'Resumes are checked before download and kept private inside your workspace so only signed-in team members can view them.'
  }
]
</script>

<template>
  <UPageSection
    id="workflow"
    headline="One connected workflow"
    title="Less chasing. More moving forward."
    description="Once the candidate enters Hunter HR, every downstream stage stays connected automatically."
    class="border-t border-default"
  >
    <UPageGrid class="lg:grid-cols-4">
      <UCard v-for="stage in stages" :key="stage.code" variant="outline">
        <div class="space-y-2.5">
          <UBadge color="primary" variant="subtle" size="sm">
            {{ stage.code }}
          </UBadge>
          <h3 class="text-lg font-semibold text-highlighted">
            {{ stage.title }}
          </h3>
          <p class="text-sm text-muted">
            {{ stage.description }}
          </p>
        </div>
      </UCard>
    </UPageGrid>
  </UPageSection>

  <UPageSection
    headline="Designed for the real workflow"
    title="Automation for repetitive work. Decisions stay with HR."
    class="border-t border-default bg-elevated/30"
  >
    <UPageGrid>
      <UPageCard
        v-for="cap in capabilities"
        :key="cap.title"
        :icon="cap.icon"
        :title="cap.title"
        :description="cap.description"
        variant="outline"
      />
    </UPageGrid>
  </UPageSection>

  <section class="py-16 sm:py-24 border-t border-default">
    <UContainer>
      <UPageCTA
        title="Let people apply from anywhere. Let HR focus on the right people."
        description="One intake pipeline. One candidate view. A clearer path from application to offer."
        variant="subtle"
      >
        <template #links>
          <UButton
            label="Get Started"
            size="xl"
            color="primary"
            trailing-icon="i-lucide-arrow-right"
            @click="emit('open-login')"
          />
          <UButton
            label="Explore the product tour"
            size="xl"
            color="neutral"
            variant="outline"
            to="#manual"
          />
        </template>
      </UPageCTA>
    </UContainer>
  </section>
</template>
