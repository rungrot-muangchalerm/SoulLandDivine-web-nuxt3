<script setup>
import LegacyPage from '~/components/legacy-pages/server/Server.vue'

definePageMeta({ path: '/server/:id?', key: 'server' })
</script>

<template>
  <LegacyPage />
</template>
