<script setup lang="ts">
const emit = defineEmits<{
  'open-login': []
}>()
</script>

<template>
  <UFooter class="border-t border-default">
    <template #left>
      <p class="text-sm text-muted">
        Hunter HR · Recruitment workflow, simplified.
      </p>
    </template>

    <div class="flex items-center gap-4 text-sm text-muted">
      <ULink to="#problem" class="hover:text-highlighted">
        Problem
      </ULink>
      <ULink to="#how" class="hover:text-highlighted">
        Demo
      </ULink>
      <ULink to="#manual" class="hover:text-highlighted">
        User Manual
      </ULink>
      <ULink to="#workflow" class="hover:text-highlighted">
        Workflow
      </ULink>
    </div>

    <template #right>
      <UButton
        label="Sign in with Google"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="emit('open-login')"
      />
    </template>
  </UFooter>
</template>
