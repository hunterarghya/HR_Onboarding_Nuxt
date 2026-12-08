<script setup lang="ts">
const screeningProblems = [
  {
    icon: 'i-lucide-mail',
    title: 'Email overload',
    description: 'Dozens — sometimes hundreds — of emails arrive in the inbox. HR has to open every thread, separate real applications from noise, download PDFs and figure out which role each person fits.',
    tag: 'Channel 01 · Gmail inbox'
  },
  {
    icon: 'i-lucide-file-spreadsheet',
    title: 'Fragmented intake',
    description: 'Applicants who submit the official form land in a separate spreadsheet. Someone still has to open each link, download their resume and bring them into the same review list.',
    tag: 'Channel 02 · Google Forms'
  },
  {
    icon: 'i-lucide-forward',
    title: 'The referral forwarding chain',
    description: 'A teammate receives a resume on WhatsApp and forwards it to another colleague, who forwards it to HR. Context gets buried and strong candidates wait too long.',
    tag: 'Channel 03 · WhatsApp groups'
  }
]

const workflowProblems = [
  {
    icon: 'i-lucide-calendar-x',
    title: 'Scheduling & slot allocation chaos',
    description: 'Interviews are booked in one calendar tool while shortlisted names sit in another sheet. Matching top scorers to available dates without double-booking turns into manual guesswork.',
    tag: 'Bottleneck 01 · Interviews & slots'
  },
  {
    icon: 'i-lucide-mail-warning',
    title: 'Mailing invites & offers one by one',
    description: 'Copying names, timings and meeting links into individual emails — and later typing offer letters by hand after selection — wastes hours and invites costly typos.',
    tag: 'Bottleneck 02 · Repetitive mailing'
  },
  {
    icon: 'i-lucide-folder-x',
    title: 'Hired records scattered everywhere',
    description: 'Offered roles, compensation packages, joining dates and offer status end up buried across old email threads and separate spreadsheets instead of one searchable record.',
    tag: 'Bottleneck 03 · Post-selection tracking'
  }
]
</script>

<template>
  <UPageSection
    id="problem"
    headline="The hiring day, as it happens"
    title="Why hiring feels harder than it should."
    description="Collecting resumes is only half the battle — coordinating dates, emails and offer records across disconnected tools slows the whole team down."
    class="border-t border-default bg-elevated/30"
  >
    <div class="space-y-12">
      <div class="space-y-5">
        <div class="space-y-1">
          <h3 class="text-2xl sm:text-3xl font-bold tracking-tight text-highlighted">
            1. Candidate Screening &amp; Accumulation
          </h3>
          <p class="text-sm sm:text-base text-muted">
            Three doors open at once, leaving HR to chase attachments across separate channels.
          </p>
        </div>

        <UPageGrid>
          <UPageCard
            v-for="item in screeningProblems"
            :key="item.tag"
            :icon="item.icon"
            :title="item.title"
            :description="item.description"
            variant="outline"
          >
            <template #footer>
              <UBadge color="primary" variant="subtle" size="sm">
                {{ item.tag }}
              </UBadge>
            </template>
          </UPageCard>
        </UPageGrid>
      </div>

      <div class="space-y-5">
        <div class="space-y-1">
          <h3 class="text-2xl sm:text-3xl font-bold tracking-tight text-highlighted">
            2. Scheduling, Mailing &amp; Hired Records
          </h3>
          <p class="text-sm sm:text-base text-muted">
            Even after finding good candidates, manual coordination stalls interviews and offers.
          </p>
        </div>

        <UPageGrid>
          <UPageCard
            v-for="item in workflowProblems"
            :key="item.tag"
            :icon="item.icon"
            :title="item.title"
            :description="item.description"
            variant="outline"
          >
            <template #footer>
              <UBadge color="neutral" variant="subtle" size="sm">
                {{ item.tag }}
              </UBadge>
            </template>
          </UPageCard>
        </UPageGrid>
      </div>
    </div>
  </UPageSection>
</template>
