<script setup lang="ts">
const emit = defineEmits<{
  'open-login': []
}>()
</script>

<template>
  <UPageHero
    orientation="horizontal"
    :ui="{ container: 'py-14 sm:py-20 lg:py-24' }"
  >
    <template #headline>
      <UBadge
        color="primary"
        variant="subtle"
        size="lg"
        icon="i-lucide-sparkles"
      >
        Recruitment, brought into one place
      </UBadge>
    </template>

    <template #title>
      More applications should mean more opportunities, <span class="text-primary">not more headaches.</span>
    </template>

    <template #description>
      Applications arrive everywhere. Hunter HR brings them together, reads every resume, matches people to roles, seamlessly bridges your interview schedule with Google Calendar, and bulk-mails interview invites and offer letters — all from one place.
    </template>

    <template #links>
      <UButton
        label="Get Started"
        size="xl"
        color="primary"
        trailing-icon="i-lucide-arrow-right"
        @click="emit('open-login')"
      />
      <UButton
        label="See how it works"
        size="xl"
        color="neutral"
        variant="subtle"
        to="#how"
        trailing-icon="i-lucide-arrow-down-right"
      />
      <UButton
        label="Take the product tour"
        size="xl"
        color="neutral"
        variant="outline"
        to="#manual"
      />
    </template>

    <div class="relative">
      <UCard
        variant="outline"
        :ui="{ header: 'py-3 px-4', body: 'p-0', footer: 'py-3 px-4' }"
        class="shadow-xl ring-1 ring-default overflow-hidden"
      >
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-layout-dashboard" class="size-4 text-primary" />
              <span>HUNTER HR · CANDIDATES</span>
            </div>
            <UBadge color="success" variant="subtle" size="sm">
              All sources synced
            </UBadge>
          </div>
        </template>

        <img
          src="/images/landing/candidates.png"
          alt="Hunter HR Candidates dashboard unifying Gmail, WhatsApp, and Google Forms applicants"
          class="w-full h-auto block border-y border-default"
        >

        <template #footer>
          <div class="flex items-center justify-between flex-wrap gap-2 text-xs">
            <div class="flex items-center gap-1.5 text-muted">
              <UIcon name="i-lucide-check-circle-2" class="size-4 text-primary shrink-0" />
              <span>One candidate pipeline across Gmail, WhatsApp &amp; Forms</span>
            </div>
            <UBadge color="neutral" variant="soft" size="sm">
              Private resume PDFs
            </UBadge>
          </div>
        </template>
      </UCard>
    </div>
  </UPageHero>
</template>
