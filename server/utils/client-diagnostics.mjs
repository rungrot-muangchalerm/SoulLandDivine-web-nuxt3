const profileCodes = new Set(["perf_manager", "perf_xml", "perf_queue", "perf_phase"])
const codes = new Set(['unity_start', 'login_request', 'enter_world', 'enter_zone', 'world_ui_ready', 'Error', 'Exception', 'Assert'])
const frame = /^[A-Za-z_][A-Za-z0-9_.+`<>]{0,119}$/
const label = /^[\p{L}\p{N} ._()+-]{1,80}$/u
const identifier = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const ownKeys = (value, keys) => value && typeof value === 'object' &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))

export const MAX_BATCH_BYTES = 16 * 1024
export function validBatch(batch) {
  return !!(ownKeys(batch, ['id', 'version', 'model', 'android', 'entries']) &&
    identifier(batch.id) &&
    [batch.version, batch.model, batch.android].every(value => typeof value === 'string' && label.test(value)) &&
    Array.isArray(batch.entries) && whole(batch.entries.length, 1, 32) &&
    batch.entries.every(entry => {
      if (!entry || !identifier(entry.run) || !(codes.has(entry.code) || profileCodes.has(entry.code)) || !whole(entry.ms, 0, 86400000) || !whole(entry.count, entry.code === "perf_queue" ? 0 : 1, 10000)) return false
      if (profileCodes.has(entry.code)) {
        return ownKeys(entry, ['run', 'code', 'ms', 'count', 'frames']) && Array.isArray(entry.frames) &&
          entry.frames.length === 1 && typeof entry.frames[0] === 'string' && /^[A-Za-z_][A-Za-z0-9_.]{0,119}$/.test(entry.frames[0])
      }
      if (['Error', 'Exception', 'Assert'].includes(entry.code)) {
        return ownKeys(entry, ['run', 'code', 'ms', 'count', 'frames']) && Array.isArray(entry.frames) &&
          entry.frames.length <= 3 && entry.frames.every(value => typeof value === 'string' && frame.test(value))
      }
      return ownKeys(entry, ['run', 'code', 'ms', 'count']) ||
        (ownKeys(entry, ['run', 'code', 'ms', 'count', 'frames']) && Array.isArray(entry.frames) && entry.frames.length === 0)
    }))
}

const markers = ['unity_start','login_request','enter_world','enter_zone','world_ui_ready']
const phasePairs = { process_unity:[null,'unity_start'], login_world:['login_request','enter_world'], world_zone:['enter_world','enter_zone'], zone_ui:['enter_zone','world_ui_ready'], login_ui:['login_request','world_ui_ready'] }
function stats(values) {
  const sorted = [...values].sort((a,b)=>a-b), n=sorted.length
  if (!n) return {n:0,median:null,p90:null,max:null,over30:0}
  return {n,median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,p90:sorted[Math.ceil(n*.9)-1],max:sorted[n-1],over30:sorted.filter(v=>v>30000).length}
}
function group() { return {runs:0,attempts:0,complete:0,phases:Object.fromEntries(Object.keys(phasePairs).map(k=>[k,[]])),profiles:new Map(),errors:new Map(),models:new Map()} }
export function summarizeDiagnostics(records) {
  const batches=new Map(), runs=new Map(), versions=new Map(); let invalid=0
  for (const record of records) {
    if (!record || typeof record!=='object') { invalid++;continue }
    const {receivedAt,...batch}=record
    if (!validBatch(batch)||typeof receivedAt!=='string'||!Number.isFinite(Date.parse(receivedAt))) {invalid++;continue}
    if (!batches.has(batch.id)||Date.parse(receivedAt)>Date.parse(batches.get(batch.id).receivedAt)) batches.set(batch.id,record)
  }
  for (const b of batches.values()) for (const e of b.entries) {
    const key=JSON.stringify([b.version,b.model,b.android,e.run]); let r=runs.get(key)
    if (!r) {r={version:b.version,model:b.model,events:new Map(),profiles:[]};runs.set(key,r)}
    if (profileCodes.has(e.code)) r.profiles.push(e)
    else { const k=JSON.stringify([e.code,e.ms,e.frames||[]]); const old=r.events.get(k); if(!old||old.count<e.count)r.events.set(k,e) }
  }
  for (const r of runs.values()) {
    let v=versions.get(r.version);if(!v){v=group();versions.set(r.version,v)}
    let m=v.models.get(r.model);if(!m){m=group();v.models.set(r.model,m)}
    const groups=[v,m]; for(const g of groups)g.runs++
    const events=[...r.events.values()].sort((a,b)=>a.ms-b.ms||markers.indexOf(a.code)-markers.indexOf(b.code));let attempt=null
    function add(key,ms) {if(ms>=0)for(const g of groups)g.phases[key].push(ms)}
    for(const e of events) {
      if(e.code==='unity_start')add('process_unity',e.ms)
      else if(e.code==='login_request'){attempt={login_request:e.ms};for(const g of groups)g.attempts++}
      else if(attempt&&markers.includes(e.code)) {
        const prev=markers[markers.indexOf(e.code)-1];if(!(prev in attempt)||e.code in attempt)continue
        attempt[e.code]=e.ms
        for(const [key,[a,b]] of Object.entries(phasePairs))if(b===e.code&&a&&a in attempt)add(key,e.ms-attempt[a])
        if(e.code==='world_ui_ready'){for(const g of groups)g.complete++;attempt=null}
      } else if(['Error','Exception','Assert'].includes(e.code)) {
        const name=e.code+': '+(e.frames||[]).join(' / ');for(const g of groups)g.errors.set(name,(g.errors.get(name)||0)+e.count)
      }
    }
    for(const e of r.profiles)for(const g of groups){const key=JSON.stringify([e.code,e.frames[0]]);let p=g.profiles.get(key);if(!p){p={values:[],counts:[]};g.profiles.set(key,p)}p.values.push(e.ms);p.counts.push(e.count)}
  }
  function output(g) {return {runs:g.runs,attempts:g.attempts,complete:g.complete,phases:Object.fromEntries(Object.entries(g.phases).map(([k,v])=>[k,stats(v)])),profiles:[...g.profiles].map(([key,p])=>{const [code,name]=JSON.parse(key);return {code,name,...stats(p.values),medianCount:stats(p.counts).median}}).sort((a,b)=>b.p90-a.p90).slice(0,100),errors:[...g.errors].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,20)}}
  const times=[...batches.values()].map(x=>x.receivedAt).sort()
  return {batches:batches.size,invalid,runs:runs.size,firstReceived:times[0]||null,lastReceived:times.at(-1)||null,versions:[...versions].map(([version,g])=>({version,...output(g),models:[...g.models].map(([model,m])=>({model,runs:m.runs,attempts:m.attempts,complete:m.complete,phases:output(m).phases})).sort((a,b)=>b.complete-a.complete)})).sort((a,b)=>a.version.localeCompare(b.version,undefined,{numeric:true}))}
}