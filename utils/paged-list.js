import { BsMessage } from './bootstrap-message.ts'

// Only list filters belong in a URL. Never serialize dialogs, selections or action fields.
export function pagedList({ fields = [], required = [], server, range, dateOnly = false, page = 'cur_page',
                            total = 'total_size', size = 'page_size', load }) {
  const text = value => typeof value === 'string' ? value : ''
  const has = value => value !== undefined && value !== null && value !== ''
  function valid(vm) {
    if ((server && !vm[server]) || !required.every(name => has(vm[name]))) return false
    if (!range) return true
    const dates = vm[range]
    if (!dates.some(Boolean)) return !required.includes(range)
    const format = dateOnly ? /^\d{4}-\d\d-\d\d$/ : /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/
    return dates.length === 2 && dates[0] <= dates[1] &&
      dates.every(value => format.test(value) && Number.isFinite(Date.parse(value.replace(' ', 'T'))))
  }
  function filters(vm) {
    const query = {}
    if (server && vm[server]) query.serverId = String(vm[server])
    for (const name of fields) {
      if (has(vm[name])) query[name] = String(vm[name])
    }
    if (range && vm[range][0]) [query.from, query.to] = vm[range]
    return query
  }
  return {
    mounted() {
      this.restoreList()
    },
    watch: {
      '$route.fullPath'(path, previous) {
        if (path === previous || this.$route.name !== this.listRouteName) return
        this.restoreList()
      },
      ...(server ? {
        [server](value) {
          if (!this.listRouteName || this.$route.name !== this.listRouteName ||
              String(value || '') === this.listServer) return
          const query = { ...this.$route.query }
          if (value) query.serverId = String(value)
          else delete query.serverId
          this.$router.push({ name: this.listRouteName, params: { id: '1' }, query })
        },
      } : {}),
      [total](count) {
        if (count == null || !this.listRouteName || this.$route.name !== this.listRouteName) return
        const last = Math.max(1, Math.ceil(count / this[size]))
        if (this[page] > last) this.goToPage(last, true)
      },
    },
    data() {
      return { listRouteName: null, listServer: '', listRequest: 0 }
    },
    methods: {
      restoreList() {
        const { name, params, query } = this.$route
        this.listRouteName = name
        const id = text(params.id)
        if (id && (!/^[1-9]\d*$/.test(id) || Number(id) > 100000)) {
          this.goToPage(1, true)
          return
        }
        if (server) {
          const target = text(query.serverId)
          if (target && (!/^[1-9]\d*$/.test(target) || Number(target) > 21474)) {
            const { serverId, ...rest } = query
            this.$router.replace({ name, params, query: rest })
            return
          }
          const next = target || String(this[server] || '')
          if (next !== this.listServer && this.opt_params) this.opt_params = []
          this.listServer = next
          if (target && String(this[server]) !== target) this[server] = target
        }
        for (const field of fields) {
          const value = text(query[field])
          if (field === 'order') this.order = value !== 'false'
          else if (field === 'type') this.type = /^[0-6]$/.test(value) ? Number(value) : ''
          else if (field === 'startServerId' || field === 'endServerId') this[field] = value || this.selectedServer || ''
          else this[field] = value
        }
        if (range) this[range] = query.from || query.to ? [text(query.from), text(query.to)] : []
        this[page] = Number(id || 1)
        this.listRequest++
        this.tableData = []
        if (valid(this)) {
          if (server && !query.serverId) {
            this.$router.replace({ name, params: { id: String(this[page]) }, query: filters(this) })
            return
          }
          // Reset before fetching so an unchanged total still clamps an out-of-range URL.
          this[total] = null
          load(this)
        } else {
          if (!fields.length && server) load(this) // invalidate any pending player or inventory request
          this[total] = 0
        }
      },
      searchList() {
        if (!valid(this)) return BsMessage.error('กรุณากรอกเงื่อนไขการค้นหาให้ครบถ้วน')
        const target = { name: this.listRouteName, params: { id: '1' }, query: filters(this) }
        if (this.$router.resolve(target).fullPath === this.$route.fullPath) {
          load(this)
        } else this.$router.push(target)
      },
      goToPage(number, replace = false) {
        const target = { name: this.listRouteName, params: { id: String(number) }, query: this.$route.query }
        return replace ? this.$router.replace(target) : this.$router.push(target)
      },
    },
  }
}
