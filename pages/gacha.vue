<script setup lang="ts">

interface GachaPool {
  id: number
  type: string
  name: string
  beginTime: string
  endTime: string
  active: boolean
  slot: number
  godMonthSlot: number
  activities: number[]
  imageUrl?: string
}

const pools = ref<GachaPool[]>([])
interface LinkedActivity { id: number; name: string; imageUrl?: string; configId: string; bannerGroupKey?: string; giftType?: number }
const activities = ref<LinkedActivity[]>([])
const previewError = ref('')
const failedImages = reactive<Record<string, boolean>>({})
function activitiesFor(pool: GachaPool) {
  return pool.activities.map(id => activities.value.find((activity: LinkedActivity) => activity.configId === 'recharge-tabs' && activity.id === id)
  ).filter((activity): activity is LinkedActivity => activity !== undefined)
}
function activityRoute(activity: LinkedActivity) {
  return activity.bannerGroupKey ? `/activities/banner-${activity.bannerGroupKey}`
    : activity.giftType ? `/activities/gift-${activity.giftType}` : '/activities'
}
const loading = ref(false)
const errorMessage = ref('')
async function loadSchedule() {
  loading.value = true
  errorMessage.value = ''
  try {
    const [schedule, linked] = await Promise.all([
      $fetch<GachaPool[]>('/api/gacha/rate-up'),
      $fetch<{ activities: LinkedActivity[] }>('/api/activities').catch(() => null),
    ])
    pools.value = schedule
    if (linked) activities.value = linked.activities
    previewError.value = linked ? '' : 'โหลดภาพกิจกรรมไม่สำเร็จ กดรีเฟรชเพื่อลองใหม่'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'โหลดข้อมูลตู้กาชาไม่สำเร็จ'
  } finally {
    loading.value = false
  }
}
let scheduleRefresh: ReturnType<typeof setInterval> | undefined
async function refreshScheduleSilently() {
  if (loading.value) return
  try {
    pools.value = await $fetch<GachaPool[]>('/api/gacha/rate-up')
    errorMessage.value = ''
  } catch {
    errorMessage.value = 'อัปเดตตารางไม่สำเร็จ กำลังแสดงข้อมูลครั้งล่าสุด'
  }
}
onMounted(() => {
  loadSchedule()
  scheduleRefresh = setInterval(refreshScheduleSilently, 10000)
})
onBeforeUnmount(() => {
  if (scheduleRefresh) clearInterval(scheduleRefresh)
})
</script>

<template>
  <section class="container-fluid">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h1 class="h3 mb-1">ตารางตู้กาชาเรทอัพ</h1>
        <p class="text-body-secondary mb-0">ตู้ปกติ 57 ตู้ หมุนทุก 7 วัน · ตู้เทพ 11 ตู้ เปิดซ้อนวันที่ 1–7 ของทุกเดือน เริ่มวันที่ 1 ครั้งแรกนับจากวันเปิดเซิร์ฟเวอร์ วนต่อเนื่องข้ามปีตามเวลาไทย</p>
      </div>
      <button class="btn btn-outline-secondary" type="button" :disabled="loading" @click="loadSchedule">
        รีเฟรช
      </button>
    </div>

    <div v-if="errorMessage" class="alert alert-danger" role="alert">
      {{ errorMessage }}
    </div>
    <p v-if="previewError" class="small text-warning" role="status">{{ previewError }}</p>

    <p v-if="loading" class="mb-0" role="status">กำลังโหลดข้อมูล...</p>
    <div v-else-if="pools.length" class="row g-3">
      <div v-for="pool in pools" :key="pool.id" class="col-12 col-xl-6 gacha-pool-column">
        <div class="gacha-date-range" :title="`${pool.beginTime || '—'} → ${pool.endTime || '—'} (เวลาไทย)`">
                {{ pool.beginTime || '—' }} <span aria-hidden="true">→</span> {{ pool.endTime || '—' }}
              </div>
        <article class="card gacha-image-card">
          <div class="gacha-cover">
          <img
            v-if="pool.imageUrl && !failedImages[`main-${pool.id}`]"
            :src="pool.imageUrl"
            :alt="`ภาพตู้ ${pool.name}`"
            class="card-img-top gacha-pool-image"
            loading="lazy"
            @error="failedImages[`main-${pool.id}`] = true"
          >
            <div v-if="!pool.imageUrl || failedImages[`main-${pool.id}`]" class="gacha-cover-placeholder" aria-hidden="true"></div>
            <div class="gacha-cover-header">
              <span class="badge" :class="pool.active ? 'bg-success' : 'bg-dark'">
                {{ pool.godMonthSlot ? 'ตู้เทพ ลำดับ ' + pool.godMonthSlot : pool.slot ? 'ลำดับ ' + pool.slot : 'ตู้นอกรอบ' }} · {{ pool.active ? 'เปิดอยู่' : 'ปิดอยู่' }}
              </span>
            </div>
          <div class="card-body gacha-overlay-content">
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
              <div>
                <h2 class="h5 mb-1">{{ pool.name }}</h2>
                <div class="small text-body-secondary">ID {{ pool.id }} · Type {{ pool.type }}</div>
              </div>

            </div>

            <div class="gacha-linked-section mb-2">
              <div class="gacha-linked-previews">
                <div class="linked-group" aria-label="กิจกรรมพ่วง">

                  <div class="d-flex flex-wrap gap-2">
                    <div v-if="!activitiesFor(pool).length" class="linked-thumb linked-activity linked-empty" role="img" aria-label="ยังไม่มีกิจกรรมพ่วง" title="ยังไม่มีกิจกรรมพ่วง"><span aria-hidden="true">＋</span></div>
                    <NuxtLink v-for="activity in activitiesFor(pool)" :key="activity.id" class="linked-thumb linked-activity" :to="activityRoute(activity)" :title="`${activity.name} · ID ${activity.id}`">
                      <img v-if="activity.imageUrl && !failedImages[`activity-${activity.id}`]" :src="activity.imageUrl" :alt="activity.name" loading="lazy" @error="failedImages[`activity-${activity.id}`] = true">
                      <span v-else class="thumb-placeholder" aria-hidden="true">◇</span>

                    </NuxtLink>
                  </div>
                </div>
              </div>
            </div>

            <div class="border-top pt-2 mb-2">
              <NuxtLink
                v-if="pool.id === 10000"
                class="btn btn-sm btn-outline-primary me-2 mb-2"
                to="/gacha-custom-config"
              >
                ตั้งค่ากติกาและน้ำหนักเรท
              </NuxtLink>
              <NuxtLink
                class="btn btn-sm btn-outline-primary"
                :to="{ path: '/page/gacha-characters', query: { drawType: pool.type } }"
              >
                จัดการตัวละครและเรท
              </NuxtLink>
            </div>

          </div>
          </div>
        </article>
      </div>
    </div>
    <div v-else-if="!loading" class="alert alert-info">
      ไม่พบรายการตู้กาชาใน DrawTime.xml
    </div>
  </section>
</template>

<style scoped>

.gacha-pool-column { display: flex; flex-direction: column; }
.gacha-image-card { flex: 1; overflow: hidden; border-color: rgb(240 191 61 / 25%); background: #10151e; }
.gacha-cover { position: relative; isolation: isolate; display: flex; flex-direction: column; min-height: 540px; height: 100%; overflow: hidden; border-radius: inherit; color: #fff; }
.gacha-cover::after { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: linear-gradient(180deg, rgb(5 9 16 / 12%) 0%, rgb(5 9 16 / 15%) 22%, rgb(5 9 16 / 70%) 48%, rgb(5 9 16 / 96%) 100%); }
.gacha-cover .gacha-pool-image { position: absolute; inset: 0; z-index: -2; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
.gacha-cover-placeholder { position: absolute; inset: 0; z-index: -2; background: radial-gradient(ellipse at top right, #48415d, #10151e 75%); }
.gacha-cover-header { display: flex; justify-content: flex-end; align-items: center; gap: 0.5rem; margin: 0.75rem; }
.gacha-date-range { min-width: 0; margin: 0 0.2rem 0.4rem; font-size: 0.72rem; font-variant-numeric: tabular-nums; text-shadow: 0 1px 4px #000, 0 0 8px #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gacha-date-range span { margin: 0 0.35rem; color: #f0bf3d; }
.gacha-overlay-content { display: flex; flex-direction: column; justify-content: flex-end; flex: 1; padding: 7rem 1rem 1rem; min-width: 0; text-shadow: 0 1px 3px rgb(0 0 0 / 60%); }
.gacha-overlay-content .text-body-secondary, .gacha-overlay-content .form-text { color: #c6cdd7 !important; }
.gacha-overlay-content .border-top { border-color: rgb(255 255 255 / 22%) !important; }
.gacha-overlay-content .form-control { background-color: rgb(10 16 25 / 85%); color: #fff; border-color: rgb(255 255 255 / 30%); }
.gacha-overlay-content .btn { background-color: rgb(10 16 25 / 75%); text-shadow: none; }
.gacha-overlay-content .btn:hover { background-color: rgb(62 53 25 / 95%); }
@media (max-width: 575.98px) { .gacha-cover { min-height: 520px; } .gacha-overlay-content { padding: 5rem 0.85rem 0.85rem; } }
.gacha-linked-previews { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.75rem; }
.linked-thumb { position: relative; display: block; flex: 0 0 auto; overflow: hidden; border: 1px solid var(--bs-border-color); border-radius: 0.5rem; background: rgb(10 16 25 / 80%); color: #fff; text-decoration: none; }
.linked-thumb:hover { border-color: var(--bs-primary); }
.linked-thumb:focus-visible { outline: 2px solid var(--bs-primary); outline-offset: 3px; }
.linked-activity { width: 144px; height: 64px; }
.linked-thumb img { width: 100%; height: 100%; object-fit: cover; }
.linked-activity img { object-fit: contain; }
.linked-empty { display: grid; place-items: center; border-style: dashed; color: var(--bs-secondary-color); font-size: 1.35rem; }
.thumb-caption { position: absolute; right: 0; bottom: 0; padding: 0.05rem 0.3rem; border-radius: 0.3rem 0 0 0; background: rgb(0 0 0 / 80%); color: #fff; font-size: 0.65rem; }
.thumb-placeholder { display: grid; place-items: center; height: 100%; padding: 0.35rem; font-size: 0.7rem; text-align: center; }

.gacha-pool-image {
  aspect-ratio: 16 / 9;
  object-fit: cover;
  background-color: var(--bs-tertiary-bg);
}
</style>
