<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const emit = defineEmits<{
  'open-login': []
}>()

const navItems: NavigationMenuItem[] = [
  { label: 'The Problem', to: '#problem' },
  { label: 'How It Works', to: '#how' },
  { label: 'User Manual', to: '#manual' },
  { label: 'Workflow', to: '#workflow' }
]
</script>

<template>
  <UHeader to="/login">
    <template #title>
      <div class="flex items-center gap-2.5">
        <div class="size-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
          <UIcon name="i-lucide-users" class="size-4" />
        </div>
        <span class="font-bold tracking-tight text-highlighted">
          Hunter HR
        </span>
      </div>
    </template>

    <UNavigationMenu :items="navItems" variant="link" />

    <template #right>
      <UColorModeButton />

      <UButton
        label="Login / Sign up"
        color="neutral"
        variant="outline"
        class="hidden sm:inline-flex"
        @click="emit('open-login')"
      />

      <UButton
        label="Get Started"
        color="primary"
        trailing-icon="i-lucide-arrow-right"
        @click="emit('open-login')"
      />
    </template>

    <template #body>
      <UNavigationMenu
        :items="navItems"
        orientation="vertical"
        class="-mx-2.5"
      />

      <USeparator class="my-4" />

      <div class="flex flex-col gap-2">
        <UButton
          label="Login / Sign up"
          color="neutral"
          variant="outline"
          block
          @click="emit('open-login')"
        />
        <UButton
          label="Get Started"
          color="primary"
          block
          trailing-icon="i-lucide-arrow-right"
          @click="emit('open-login')"
        />
      </div>
    </template>
  </UHeader>
</template>
