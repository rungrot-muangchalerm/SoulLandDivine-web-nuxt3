<script setup lang="ts">
import { verifyInstaller } from '../utils/verify-installer'

const props = defineProps<{ manifest: {
  platform: 'android' | 'windows', version: string, size: number, sha256: string
} }>()
const picker = ref<HTMLInputElement>()
const busy = ref(false)
const bytes = ref(0)
const result = ref('')
const passed = ref(false)
let active: AbortController | undefined
const mb = (n: number) => (n / 1e6).toFixed(1)

function cancel() {
  active?.abort()
  active = undefined
  busy.value = false
  result.value = ''
}
onBeforeUnmount(cancel)
watch(() => props.manifest, cancel)

async function check() {
  const file = picker.value?.files?.[0]
  if (!file || !picker.value) return
  picker.value.value = ''
  cancel()
  const controller = active = new AbortController()
  const manifest = props.manifest
  busy.value = true
  passed.value = false
  bytes.value = 0
  try {
    const status = await verifyInstaller(file, manifest, controller.signal, n => { bytes.value = n })
    if (controller.signal.aborted) return
    passed.value = status === 'ok'
    const messages = {
      ok: 'ไฟล์ตรงกับต้นฉบับเวอร์ชัน ' + manifest.version + ' (SHA-256)',
      size: 'ขนาดไฟล์ไม่ตรงกับรุ่นนี้ ตรวจว่าเลือกไฟล์ถูกและดาวน์โหลดเสร็จแล้ว',
      mismatch: 'SHA-256 ไม่ตรงกับรุ่นนี้ อย่าเพิ่งติดตั้ง โปรดดาวน์โหลดใหม่',
    }
    result.value = file.name + ' — ' + messages[status]
  } catch {
    if (!controller.signal.aborted) result.value = 'ตรวจไฟล์ไม่ได้ ลองเปิดหน้านี้ใน Chrome แล้วเลือกไฟล์อีกครั้ง'
  } finally {
    if (active === controller) {
      active = undefined
      busy.value = false
    }
  }
}
</script>

<template>
  <div class="installer-check">
    <input ref="picker" type="file" hidden
      :accept="manifest.platform === 'android' ? '.apk,application/vnd.android.package-archive' : '.exe'"
      @change="check">
    <button v-if="!busy" type="button" @click="picker?.click()">
      <i class="fa-solid fa-shield-halved" aria-hidden="true"></i> เลือกไฟล์ที่โหลดแล้วเพื่อตรวจสอบ
    </button>
    <button v-else type="button" @click="cancel">ยกเลิกการตรวจ</button>
    <div v-if="busy">
      <progress :value="bytes" :max="manifest.size" aria-label="กำลังตรวจไฟล์"></progress>
      {{ mb(bytes) }} / {{ mb(manifest.size) }} MB
    </div>
    <div role="status" :class="{ passed, failed: result && !passed }">{{ result }}</div>
    <small v-if="!busy && !result">ขนาด {{ mb(manifest.size) }} MB · ตรวจในเครื่องโดยไม่อัปโหลด</small>
  </div>
</template>

<style scoped>
.installer-check { margin-top: 14px; padding-top: 12px; border-top: 1px solid #ffffff20; font-size: 14px; color: #bfcde0; overflow-wrap: anywhere; }
button { background: transparent; border: 0; color: #78e2d2; font: inherit; cursor: pointer; padding: 8px 0; }
button:hover { text-decoration: underline; }
progress { width: 100%; accent-color: #78e2d2; display: block; }
.passed { color: #78e2d2; }
.failed { color: #ffc17d; }
</style>
