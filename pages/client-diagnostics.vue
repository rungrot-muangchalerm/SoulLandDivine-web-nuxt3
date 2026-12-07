<script setup lang="ts">
interface Metric { n:number; median:number|null; p90:number|null; max:number|null; over30:number }
interface Model { model:string; runs:number; attempts:number; complete:number; phases:Record<string,Metric> }
interface Profile extends Metric { code:string; name:string; medianCount:number|null }
interface Version { version:string; runs:number; attempts:number; complete:number; phases:Record<string,Metric>; profiles:Profile[]; errors:{name:string;count:number}[]; models:Model[] }
interface Summary { batches:number; invalid:number; runs:number; firstReceived:string|null; lastReceived:string|null; versions:Version[] }
const {data,error,pending,refresh}=await useFetch<Summary>('/api/client-diagnostics/summary')
const version=ref('')
watch(()=>data.value?.versions, rows=>{if(rows?.length&&!rows.some(x=>x.version===version.value))version.value=rows[rows.length-1]!.version}, {immediate:true})
const selected=computed(()=>data.value?.versions.find(x=>x.version===version.value))
const phaseLabels:Record<string,string>={process_unity:'Process → Unity',login_world:'Gate Login → Enter World',world_zone:'Enter World → Enter Zone',zone_ui:'Enter Zone → HUD พร้อม',login_ui:'Gate Login → HUD พร้อม'}
const profileLabels:Record<string,string>={perf_manager:'Lua Manager',perf_xml:'XML / CSV',perf_queue:'Network queue',perf_phase:'Scene / login phase'}
const seconds=(ms:number|null|undefined)=>ms==null?'—':(ms/1000).toFixed(2)+' s'
const date=(value:string|null|undefined)=>value?new Date(value).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}):'—'
</script>

<template>
  <section aria-labelledby="diagnostics-title">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
      <div><h1 id="diagnostics-title" class="h3 mb-1">ประสิทธิภาพ Client</h1><p class="text-secondary mb-0">ระยะเวลาเข้าเกมจาก Android Diagnostics ที่ได้รับจริง</p></div>
      <button class="btn btn-outline-primary" type="button" :disabled="pending" @click="refresh()">{{pending?'กำลังอ่านข้อมูล…':'รีเฟรช'}}</button>
    </div>
    <div v-if="error" class="alert alert-danger" role="alert">{{error.statusCode===403?'เฉพาะผู้ดูแลระบบเท่านั้น':'ไม่สามารถอ่านข้อมูลวินิจฉัยได้'}}</div>
    <div v-else-if="data">
      <div class="row g-3 mb-3">
        <div v-for="item in [{label:'ชุดข้อมูล',value:data.batches},{label:'รอบเปิดแอป',value:data.runs},{label:'เวอร์ชัน',value:data.versions.length},{label:'ไฟล์อ่านไม่ได้',value:data.invalid}]" :key="item.label" class="col-6 col-lg-3"><div class="card h-100"><div class="card-body"><div class="text-secondary small">{{item.label}}</div><div class="fs-3 fw-semibold">{{item.value.toLocaleString()}}</div></div></div></div>
      </div>
      <p class="small text-secondary">ข้อมูลที่ได้รับ {{date(data.firstReceived)}} – {{date(data.lastReceived)}} (เวลาไทย) · รอบเปิดแอปไม่ใช่จำนวนผู้เล่น</p>
      <div class="card mb-3"><div class="card-body"><h2 class="h5">เปรียบเทียบเวอร์ชัน</h2><div class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>เวอร์ชัน</th><th>Login ที่พบ</th><th>ครบขั้นตอน</th><th>Median</th><th>P90</th><th>มากกว่า 30 s</th></tr></thead><tbody><tr v-for="v in data.versions" :key="v.version"><td>{{v.version}}</td><td>{{v.attempts}}</td><td>{{v.complete}}</td><td>{{seconds(v.phases.login_ui?.median)}}</td><td>{{seconds(v.phases.login_ui?.p90)}}</td><td>{{v.phases.login_ui?.over30 ?? 0}}</td></tr></tbody></table></div><p class="small text-secondary mb-0">จำนวนครบขั้นตอนไม่ใช่อัตราความสำเร็จ: บางรอบอาจยังส่งข้อมูลไม่ครบ หรือข้อมูลเก่าถูกเขียนทับ</p></div></div>
      <div v-if="data.versions.length" class="mb-3"><label for="diagnostics-version" class="form-label">เวอร์ชันที่วิเคราะห์</label><select id="diagnostics-version" v-model="version" class="form-select w-auto"><option v-for="v in data.versions" :key="v.version" :value="v.version">{{v.version}}</option></select></div>
      <template v-if="selected">
        <div class="card mb-3"><div class="card-body"><h2 class="h5">ระยะเวลาแต่ละขั้นตอน</h2><div class="table-responsive"><table class="table align-middle"><thead><tr><th>ขั้นตอน</th><th>ตัวอย่าง</th><th>Median</th><th>P90</th><th>สูงสุด</th></tr></thead><tbody><tr v-for="(p,k) in selected.phases" :key="k"><td>{{phaseLabels[k] || k}}</td><td>{{p.n}}</td><td>{{seconds(p.median)}}</td><td>{{seconds(p.p90)}}</td><td>{{seconds(p.max)}}</td></tr></tbody></table></div></div></div>
        <div class="card mb-3"><div class="card-body"><h2 class="h5">คอขวดจาก Profiling</h2><p class="small text-secondary">ส่งเฉพาะจุดที่ใช้เวลาสูงสุดในแต่ละรอบ ระยะเวลาของ Manager และ XML อาจซ้อนกัน ไม่ควรนำมาบวกเป็นเวลารวม</p><div v-if="!selected.profiles.length" class="alert alert-secondary mb-0">ยังไม่มีข้อมูล Profiling จาก Client รุ่นใหม่</div><div v-else class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>ประเภท</th><th>ขั้นตอน</th><th>ตัวอย่าง</th><th>Median</th><th>P90</th><th>สูงสุด</th><th>จำนวน/รอบ (Median)</th></tr></thead><tbody><tr v-for="p in selected.profiles" :key="p.code+':'+p.name"><td>{{profileLabels[p.code]}}</td><td class="text-break">{{p.name}}</td><td>{{p.n}}</td><td>{{seconds(p.median)}}</td><td>{{seconds(p.p90)}}</td><td>{{seconds(p.max)}}</td><td>{{p.medianCount}}</td></tr></tbody></table></div></div></div>
        <div class="card mb-3"><div class="card-body"><h2 class="h5">เปรียบเทียบรุ่นมือถือ</h2><div class="table-responsive"><table class="table table-sm align-middle"><thead><tr><th>รุ่น</th><th>ครบขั้นตอน</th><th>Login → HUD Median</th><th>P90</th><th>World → Zone P90</th></tr></thead><tbody><tr v-for="m in selected.models" :key="m.model"><td>{{m.model}}</td><td>{{m.complete}}</td><td>{{seconds(m.phases.login_ui?.median)}}</td><td>{{seconds(m.phases.login_ui?.p90)}}</td><td>{{seconds(m.phases.world_zone?.p90)}}</td></tr></tbody></table></div></div></div>
        <div class="card"><div class="card-body"><h2 class="h5">Error ที่พบบ่อย</h2><div class="table-responsive"><table class="table table-sm"><thead><tr><th>ประเภทและฟังก์ชัน</th><th>จำนวนที่รายงาน</th></tr></thead><tbody><tr v-for="e in selected.errors" :key="e.name"><td class="text-break">{{e.name}}</td><td>{{e.count}}</td></tr></tbody></table></div></div></div>
      </template>
      <p v-else class="alert alert-secondary">ยังไม่มีชุดข้อมูล Client Diagnostics</p>
    </div>
    <p v-else class="text-secondary">กำลังโหลดข้อมูล…</p>
  </section>
</template>