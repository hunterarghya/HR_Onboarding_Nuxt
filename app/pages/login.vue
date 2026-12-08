<script setup lang="ts">
definePageMeta({
  layout: false // Don't use the dashboard layout for the landing / login page
})

const loading = ref(false)

// The server sends people back here with ?error=<reason> when sign-in doesn't work out
const ERROR_MESSAGES: Record<string, string> = {
  auth_failed: 'Sign-in with Google failed. Please try again.',
  not_allowed: 'This Google account is not allowed to use this app. Ask an administrator to add it.'
}
const route = useRoute()
const reason = typeof route.query.error === 'string' ? route.query.error : ''
const error = ref(reason ? (ERROR_MESSAGES[reason] ?? 'Sign-in failed. Please try again.') : '')

// Automatically open the sign-in modal if Google OAuth bounced back with an error
const loginOpen = ref(Boolean(error.value))

const handleLogin = async () => {
  loading.value = true
  error.value = ''
  try {
    const data = await $fetch<{ url: string }>(`/api/auth/google`)
    if (data && data.url) {
      window.location.href = data.url
    } else {
      error.value = 'Invalid response from authentication server.'
      loading.value = false
    }
  } catch (err) {
    console.error('Error connecting to auth server:', err)
    error.value = 'Failed to connect to the authentication server.'
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-default text-default">
    <LandingHeader @open-login="loginOpen = true" />

    <UMain>
      <LandingHero @open-login="loginOpen = true" />
      <LandingProblemSection />
      <LandingDemoSimulator />
      <LandingUserManual />
      <LandingWorkflow @open-login="loginOpen = true" />
    </UMain>

    <LandingFooter @open-login="loginOpen = true" />

    <!-- Sign-in modal preserving the existing Google OAuth card -->
    <UModal v-model:open="loginOpen" :ui="{ content: 'max-w-sm' }">
      <template #content>
        <UCard class="w-full text-center" :ui="{ body: 'p-8 space-y-6' }">
          <div>
            <div class="mx-auto size-12 bg-primary/10 rounded-xl flex items-center justify-center mb-4">
              <UIcon name="i-lucide-users" class="size-6 text-primary" />
            </div>
            <h2 class="text-2xl font-bold text-highlighted">
              Hunter HR
            </h2>
            <p class="text-sm text-muted mt-2">
              Sign in to manage jobs, candidates, and interviews.
            </p>
          </div>

          <div v-if="error" class="p-3 bg-error/10 text-error rounded-lg text-sm">
            {{ error }}
          </div>

          <UButton
            size="lg"
            color="neutral"
            variant="outline"
            block
            :loading="loading"
            class="flex items-center justify-center gap-2"
            @click="handleLogin"
          >
            <UIcon name="i-simple-icons-google" class="size-5" />
            Continue with Google
          </UButton>

          <p class="text-xs text-muted">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </UCard>
      </template>
    </UModal>
  </div>
</template>
