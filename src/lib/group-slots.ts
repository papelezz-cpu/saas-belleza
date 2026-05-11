import { parseISO } from 'date-fns'

/* ── Internal helpers ─────────────────────────────────────── */
function toMin(t: string): number { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number): string { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

/* ── Types ────────────────────────────────────────────────── */
type RawAppt    = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type RawSvc     = { id: string; duration_minutes: number }
type RawSchedule = {
  staff_id: string; day_of_week: number
  start_time: string; end_time: string; is_working: boolean
  break_start: string | null; break_end: string | null
}

export type GroupSlotOption = {
  key:            string
  startTime:      string   // earliest appointment time
  type:           'parallel' | 'sequential'
  maxWaitMinutes: number   // 0 = parallel
  assignments:    { staffId: string; time: string }[]  // one per person
}

/* ── Available slots for one staff member ─────────────────── */
function staffAvailableSlots(
  staffId:   string,
  dur:       number,
  appts:     RawAppt[],
  date:      Date,
  svcs:      RawSvc[],
  schedules: RawSchedule[],
): string[] {
  const dow   = date.getDay()
  const sched = schedules.find(s => s.staff_id === staffId && s.day_of_week === dow)
  if (!sched || !sched.is_working) return []

  const dayStart   = toMin(sched.start_time)
  const dayEnd     = toMin(sched.end_time)
  const breakStart = sched.break_start ? toMin(sched.break_start) : null
  const breakEnd   = sched.break_end   ? toMin(sched.break_end)   : null

  const busy = appts
    .filter(x => {
      const d = parseISO(x.scheduled_at)
      return d.getUTCFullYear() === date.getFullYear() && d.getUTCMonth() === date.getMonth() && d.getUTCDate() === date.getDate() &&
        x.staff_id === staffId
    })
    .map(x => {
      const d = parseISO(x.scheduled_at)
      const s = d.getUTCHours() * 60 + d.getUTCMinutes()
      return { s, e: s + (svcs.find(v => v.id === x.service_id)?.duration_minutes ?? 30) }
    })

  const out: string[] = []
  for (let t = dayStart; t + dur <= dayEnd; t += 30) {
    if (busy.some(b => t < b.e && t + dur > b.s)) continue
    if (breakStart !== null && breakEnd !== null && t < breakEnd && t + dur > breakStart) continue
    out.push(padTime(t))
  }
  return out
}

/* ── Main: find group slot options ────────────────────────── */
export function findGroupSlots(
  groupSize:        number,
  dur:              number,
  appts:            RawAppt[],
  date:             Date,
  svcs:             RawSvc[],
  eligibleStaffIds: string[],
  schedules:        RawSchedule[],
): GroupSlotOption[] {
  if (eligibleStaffIds.length === 0) return []

  // Build per-staff availability
  const staffSlots = new Map<string, string[]>()
  for (const sid of eligibleStaffIds)
    staffSlots.set(sid, staffAvailableSlots(sid, dur, appts, date, svcs, schedules))

  // Build reverse map: time → available staffIds
  const staffByTime = new Map<string, string[]>()
  for (const [sid, times] of staffSlots) {
    for (const t of times) {
      if (!staffByTime.has(t)) staffByTime.set(t, [])
      staffByTime.get(t)!.push(sid)
    }
  }

  const allTimes = [...staffByTime.keys()].sort((a, b) => toMin(a) - toMin(b))
  if (allTimes.length === 0) return []

  const MAX_WAIT = Math.min(groupSize * 45, 120) // max window in minutes
  const options: GroupSlotOption[] = []
  const seenKeys = new Set<string>()

  for (const startTime of allTimes) {
    const startMin = toMin(startTime)

    // Greedy: assign each person to the earliest slot not overlapping with already-assigned ones
    const assignments: { staffId: string; time: string }[] = []
    // Track occupied intervals per staff (considering service duration)
    const occupied: { staffId: string; start: number; end: number }[] = []

    for (let p = 0; p < groupSize; p++) {
      let found = false
      for (const t of allTimes) {
        const tMin = toMin(t)
        if (tMin < startMin) continue
        if (tMin > startMin + MAX_WAIT) break

        // A staff member is available at time t only if no occupied interval overlaps [tMin, tMin+dur)
        const avail = (staffByTime.get(t) ?? []).filter(s =>
          !occupied.some(iv => iv.staffId === s && tMin < iv.end && tMin + dur > iv.start)
        )
        if (avail.length > 0) {
          const sid = avail[0]
          assignments.push({ staffId: sid, time: t })
          occupied.push({ staffId: sid, start: tMin, end: tMin + dur })
          found = true
          break
        }
      }
      if (!found) break
    }

    if (assignments.length < groupSize) continue

    const mins     = assignments.map(a => toMin(a.time))
    const maxWait  = Math.max(...mins) - Math.min(...mins)
    if (maxWait > MAX_WAIT) continue

    const type = maxWait === 0 ? 'parallel' : 'sequential'
    const keyParts = assignments.map(a => `${a.staffId}@${a.time}`).sort().join(',')
    const key  = `${type}|${keyParts}`

    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      const sorted = [...assignments].sort((a, b) => toMin(a.time) - toMin(b.time))
      options.push({ key, startTime: sorted[0].time, type, maxWaitMinutes: maxWait, assignments: sorted })
    }
  }

  // Parallel first, then sequential by maxWait, then by startTime
  return options.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'parallel' ? -1 : 1
    if (a.maxWaitMinutes !== b.maxWaitMinutes) return a.maxWaitMinutes - b.maxWaitMinutes
    return toMin(a.startTime) - toMin(b.startTime)
  })
}
