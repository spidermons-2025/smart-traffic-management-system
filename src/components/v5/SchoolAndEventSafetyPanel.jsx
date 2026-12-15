import { useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, GraduationCap, Plus } from 'lucide-react'
import { v5CityService } from '../../services/v5CityService'
import { Badge } from '../ui/Badge'

export function SchoolAndEventSafetyPanel({ currentUser = null, readOnly = false }) {
  const [schoolZones, setSchoolZones] = useState([])
  const [events, setEvents] = useState([])
  const [error, setError] = useState('')
  const [schoolForm, setSchoolForm] = useState({
    schoolName: '',
    location: '',
    speedLimitKmph: 25,
    operatingHours: '07:00 - 16:00',
  })
  const [eventForm, setEventForm] = useState({
    eventName: '',
    eventType: 'Durga Puja / Festival',
    location: '',
    expectedCrowd: 5000,
    plannedDiversion: '',
    publishedToPublic: true,
  })

  const loadAll = async () => {
    const [sz, ev] = await Promise.all([
      v5CityService.getSchoolZones(),
      v5CityService.getTrafficEvents(),
    ])
    setSchoolZones(sz)
    setEvents(readOnly ? ev.filter((e) => e.publishedToPublic) : ev)
  }

  useEffect(() => {
    loadAll()
  }, [readOnly])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. School Zone Safety */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-amber-600" />
            School Zone Safety System
          </h3>
          <p className="text-xs text-slate-500">
            Active school-zone speed advisories &amp; pedestrian crossing zones (manual monitoring; no unverified auto-enforcement claimed).
          </p>
        </div>

        {!readOnly && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setError('')
              const res = await v5CityService.createSchoolZone(schoolForm, currentUser)
              if (!res.success) setError(res.error)
              else {
                setSchoolForm({ schoolName: '', location: '', speedLimitKmph: 25, operatingHours: '07:00 - 16:00' })
                loadAll()
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200"
          >
            <input type="text" required placeholder="School Name" value={schoolForm.schoolName} onChange={(e) => setSchoolForm({ ...schoolForm, schoolName: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <input type="text" required placeholder="Location / Road" value={schoolForm.location} onChange={(e) => setSchoolForm({ ...schoolForm, location: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <input type="number" min="10" max="50" value={schoolForm.speedLimitKmph} onChange={(e) => setSchoolForm({ ...schoolForm, speedLimitKmph: Number(e.target.value) })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-1.5 flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Add School Zone
            </button>
          </form>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
          {schoolZones.length === 0 ? (
            <p className="text-slate-500 py-3">No school safety zones published yet.</p>
          ) : schoolZones.map((sz) => (
            <div key={sz.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <strong className="text-[#101B2D]">{sz.schoolName}</strong> — {sz.location}
                <p className="text-slate-500">Hours: {sz.operatingHours} · Max Speed: {sz.speedLimitKmph} km/h</p>
              </div>
              <Badge variant="amber">{sz.speedLimitKmph} km/h</Badge>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Event Traffic Planner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-blue-600" />
            Event Traffic Planner &amp; Festival Notices
          </h3>
          <p className="text-xs text-slate-500">
            Durga Puja, rallies, concerts &amp; sports diversions. Planned diversions are distinct from activated road closures.
          </p>
        </div>

        {!readOnly && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await v5CityService.createTrafficEvent(eventForm, currentUser)
              if (res.success) {
                setEventForm({ eventName: '', eventType: 'Durga Puja / Festival', location: '', expectedCrowd: 5000, plannedDiversion: '', publishedToPublic: true })
                loadAll()
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200"
          >
            <input type="text" required placeholder="Event Name" value={eventForm.eventName} onChange={(e) => setEventForm({ ...eventForm, eventName: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <input type="text" required placeholder="Venue / Corridor" value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <input type="text" placeholder="Planned Diversion Route" value={eventForm.plannedDiversion} onChange={(e) => setEventForm({ ...eventForm, plannedDiversion: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-1.5 flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Create Event Plan
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
          {events.length === 0 ? (
            <p className="text-slate-500 py-3">No public event traffic notices at this time.</p>
          ) : events.map((ev) => (
            <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <strong className="text-[#101B2D]">{ev.eventName}</strong> ({ev.eventType})
                <p className="text-slate-500">{ev.location} · Diversion: {ev.plannedDiversion || 'Standard flow'}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant={ev.publishedToPublic ? 'emerald' : 'neutral'}>
                  {ev.publishedToPublic ? 'Published' : 'Draft'}
                </Badge>
                {!readOnly && !ev.publishedToPublic && (
                  <button
                    type="button"
                    onClick={() => v5CityService.publishTrafficEvent(ev.id, true).then(loadAll)}
                    className="p-1 rounded border border-emerald-200 text-emerald-700"
                    title="Publish to Citizens"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
