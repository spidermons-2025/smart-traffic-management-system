import { useCallback, useEffect, useState } from 'react'
import {
  Accessibility,
  Award,
  BookOpen,
  Bus,
  Calendar,
  FileText,
  Leaf,
  MessageSquareWarning,
  Star,
  ThumbsUp,
  Trash2,
  Wrench,
} from 'lucide-react'
import { citizenMobilityService } from '../../services/citizenMobilityService'
import {
  classifyDocumentExpiry,
  computeEcoDrivingMetrics,
  evaluateAccessibleRouteSupport,
  evaluateSafetyQuiz,
  INDIA_ROAD_SAFETY_QUIZ,
  WALLET_DOC_TYPES,
} from '../../services/citizenMobilityEngine'
import { Badge } from '../ui/Badge'

const TABS = [
  { key: 'wallet', label: 'Vehicle Wallet', icon: FileText },
  { key: 'assistance', label: 'Roadside Assistance', icon: Wrench },
  { key: 'transport', label: 'Public Transport', icon: Bus },
  { key: 'community', label: 'Community Issues', icon: MessageSquareWarning },
  { key: 'eco', label: 'Eco Driving', icon: Leaf },
  { key: 'learning', label: 'Safety Learning Hub', icon: BookOpen },
  { key: 'appointments', label: 'Office Appointments', icon: Calendar },
  { key: 'accessible', label: 'Accessible Routes', icon: Accessibility },
]

const SAMPLE_TRANSIT_ROUTES = [
  { id: 'RT-S12', name: 'S-12 Howrah ↔ Salt Lake Sector V', schedule: 'Every 15 mins (Scheduled)', status: 'On Schedule', liveGps: false },
  { id: 'RT-AC39', name: 'AC-39 Airport ↔ Esplanade', schedule: 'Every 20 mins (Scheduled)', status: 'Minor Diversion at Ultadanga', liveGps: false },
  { id: 'RT-E1', name: 'E-1 Jadavpur ↔ BBD Bagh', schedule: 'Every 12 mins (Scheduled)', status: 'On Schedule', liveGps: false },
]

export function CitizenMobilityHubPanel({ currentUser = null }) {
  const [activeTab, setActiveTab] = useState('wallet')
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Wallet
  const [walletDocs, setWalletDocs] = useState([])
  const [walletForm, setWalletForm] = useState({
    registrationNumber: '',
    docType: WALLET_DOC_TYPES[0],
    documentRefNumber: '',
    validUntil: '',
  })

  // Roadside Assistance
  const [assistList, setAssistList] = useState([])
  const [assistForm, setAssistForm] = useState({
    issueType: 'Vehicle Breakdown',
    registrationNumber: '',
    location: '',
    contactPhone: '',
    shareLocation: false,
  })

  // Public Transport
  const [transitSearch, setTransitSearch] = useState('')
  const [favoriteRoutes, setFavoriteRoutes] = useState(['RT-S12'])

  // Community Issues
  const [issues, setIssues] = useState([])
  const [issueForm, setIssueForm] = useState({
    category: 'Pothole',
    location: '',
    description: '',
  })

  // Eco Driving
  const [ecoLogs, setEcoLogs] = useState([])
  const [ecoForm, setEcoForm] = useState({ distanceKm: 25, fuelType: 'Petrol', avgSpeedKmph: 42 })
  const [ecoPreview, setEcoPreview] = useState(null)

  // Learning Hub
  const [quizAnswers, setQuizAnswers] = useState({})
  const [quizResult, setQuizResult] = useState(null)

  // Appointments
  const [appointments, setAppointments] = useState([])
  const [apptForm, setApptForm] = useState({
    officeId: 'HQ-TRAFFIC',
    serviceType: 'Challan Hearing / Verification',
    date: '',
    slot: '10:00 AM',
  })

  // Accessible Routes
  const [routeQuery, setRouteQuery] = useState({
    corridor: 'Park Street Pedestrian Corridor',
    verifiedCrossings: 0,
    activeBarrierReports: false,
    verifiedAuditDate: '',
  })

  const refreshTabData = useCallback(async () => {
    if (!currentUser?.uid) return
    const [w, a, c, e, ap] = await Promise.all([
      citizenMobilityService.getWalletDocs(currentUser.uid),
      citizenMobilityService.getAssistanceRequests(currentUser.uid, false),
      citizenMobilityService.getCommunityIssues(),
      citizenMobilityService.getEcoLogs(currentUser.uid),
      citizenMobilityService.getAppointments(currentUser.uid, false),
    ])
    setWalletDocs(w)
    setAssistList(a)
    setIssues(c)
    setEcoLogs(e)
    setAppointments(ap)
  }, [currentUser?.uid])

  useEffect(() => {
    refreshTabData()
  }, [refreshTabData])

  const accessibleEval = evaluateAccessibleRouteSupport(routeQuery)

  return (
    <div className="space-y-5">
      {/* Navigation Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-2 flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key)
                setStatusMsg('')
                setErrorMsg('')
              }}
              className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                activeTab === t.key
                  ? 'bg-[#101B2D] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {(statusMsg || errorMsg) && (
        <div className={`rounded-xl border p-3 text-xs font-medium ${errorMsg ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {errorMsg || statusMsg}
        </div>
      )}

      {/* 1. Digital Vehicle Wallet */}
      {activeTab === 'wallet' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">Digital Vehicle Document Wallet</h3>
            <p className="text-xs text-slate-500">Private owner-only RC, Driving Licence, Insurance &amp; PUC references with expiry reminders.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await citizenMobilityService.saveWalletDoc(walletForm, currentUser)
              if (res.success) {
                setStatusMsg('Document saved to your private wallet.')
                setWalletForm({ registrationNumber: '', docType: 'RC', documentRefNumber: '', validUntil: '' })
                refreshTabData()
              } else setErrorMsg(res.error)
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
          >
            <input type="text" required placeholder="Reg No (WB06AB1234)" value={walletForm.registrationNumber} onChange={(e) => setWalletForm({ ...walletForm, registrationNumber: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
            <select value={walletForm.docType} onChange={(e) => setWalletForm({ ...walletForm, docType: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              {WALLET_DOC_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input type="text" required placeholder="Document Ref / Policy #" value={walletForm.documentRefNumber} onChange={(e) => setWalletForm({ ...walletForm, documentRefNumber: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="date" required value={walletForm.validUntil} onChange={(e) => setWalletForm({ ...walletForm, validUntil: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-2 hover:bg-[#182A46]">Add Document</button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {walletDocs.length === 0 ? (
              <p className="text-slate-500 py-3">No wallet documents added yet.</p>
            ) : walletDocs.map((docItem) => {
              const exp = classifyDocumentExpiry(docItem.validUntil)
              return (
                <div key={docItem.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#101B2D]">{docItem.registrationNumber}</span> · <strong>{docItem.docType}</strong> ({docItem.documentRefNumber})
                    <p className="text-slate-500">Valid until: {docItem.validUntil || '—'} · {docItem.verificationStatus}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={exp.status === 'Expired' ? 'red' : exp.status === 'Expiring Soon' ? 'amber' : 'emerald'}>{exp.status}</Badge>
                    <button type="button" onClick={() => citizenMobilityService.deleteWalletDoc(docItem.id).then(refreshTabData)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 2. Roadside Assistance */}
      {activeTab === 'assistance' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#101B2D]">Roadside Assistance Request</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await citizenMobilityService.createAssistanceRequest(assistForm, currentUser)
              if (res.success) {
                setStatusMsg(`Assistance request ${res.id} logged (awaiting verified provider).`)
                setAssistForm({ issueType: 'Vehicle Breakdown', registrationNumber: '', location: '', contactPhone: '', shareLocation: false })
                refreshTabData()
              } else setErrorMsg(res.error)
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
          >
            <select value={assistForm.issueType} onChange={(e) => setAssistForm({ ...assistForm, issueType: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option>Vehicle Breakdown</option>
              <option>Battery Failure</option>
              <option>Flat Tyre</option>
              <option>Towing Request</option>
            </select>
            <input type="text" required placeholder="Vehicle Reg (WB06AB1234)" value={assistForm.registrationNumber} onChange={(e) => setAssistForm({ ...assistForm, registrationNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 font-mono" />
            <input type="text" required placeholder="Location / Landmark" value={assistForm.location} onChange={(e) => setAssistForm({ ...assistForm, location: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input type="tel" required placeholder="Contact Number" value={assistForm.contactPhone} onChange={(e) => setAssistForm({ ...assistForm, contactPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            <label className="flex items-center gap-2 text-slate-600">
              <input type="checkbox" checked={assistForm.shareLocation} onChange={(e) => setAssistForm({ ...assistForm, shareLocation: e.target.checked })} />
              I consent to share location with verified assistance providers
            </label>
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-4 py-2 hover:bg-[#182A46]">Request Assistance</button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {assistList.map((r) => (
              <div key={r.id} className="py-2 flex justify-between">
                <span><strong>{r.issueType}</strong> · {r.registrationNumber} ({r.location})</span>
                <Badge variant="amber">{r.status}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Public Transport Tracker */}
      {activeTab === 'transport' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">Public Transport Schedule &amp; Route Directory</h3>
            <p className="text-slate-500">Timetable information below shows published schedules (live GPS feed is not connected).</p>
          </div>
          <input type="text" value={transitSearch} onChange={(e) => setTransitSearch(e.target.value)} placeholder="Search bus route or stop..." className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <div className="divide-y divide-slate-100">
            {SAMPLE_TRANSIT_ROUTES.filter((r) => r.name.toLowerCase().includes(transitSearch.toLowerCase())).map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#101B2D]">{r.name}</p>
                  <p className="text-slate-500">{r.schedule} · {r.status}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFavoriteRoutes((prev) => prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id])}
                  className={`p-1.5 rounded-lg border ${favoriteRoutes.includes(r.id) ? 'border-amber-300 bg-amber-50 text-amber-600' : 'border-slate-200 text-slate-400'}`}
                >
                  <Star className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Community Road Issue Voting */}
      {activeTab === 'community' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <h3 className="text-base font-semibold text-[#101B2D]">Community Road Issues &amp; Voting</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await citizenMobilityService.reportCommunityIssue(issueForm, currentUser)
              if (res.success) {
                setStatusMsg(`Issue ${res.id} submitted.`)
                setIssueForm({ category: 'Pothole', location: '', description: '' })
                refreshTabData()
              } else setErrorMsg(res.error)
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <select value={issueForm.category} onChange={(e) => setIssueForm({ ...issueForm, category: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              <option>Pothole</option>
              <option>Damaged Road</option>
              <option>Broken Traffic Signal</option>
              <option>Streetlight Failure</option>
              <option>Waterlogging</option>
              <option>Dangerous Intersection</option>
            </select>
            <input type="text" required placeholder="Location" value={issueForm.location} onChange={(e) => setIssueForm({ ...issueForm, location: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="text" required placeholder="Description" value={issueForm.description} onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-2">Submit Issue</button>
          </form>
          <div className="divide-y divide-slate-100">
            {issues.map((iss) => {
              const voted = Array.isArray(iss.upvoterUids) && iss.upvoterUids.includes(currentUser?.uid)
              return (
                <div key={iss.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#101B2D]">{iss.category} — {iss.location}</p>
                    <p className="text-slate-600">{iss.description}</p>
                    {iss.authorityResponse && <p className="text-emerald-700 mt-0.5">Authority: {iss.authorityResponse}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="cyan">{iss.status}</Badge>
                    <button
                      type="button"
                      onClick={() => citizenMobilityService.toggleIssueUpvote(iss, currentUser).then(refreshTabData)}
                      className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 ${voted ? 'border-blue-300 bg-blue-50 text-blue-700 font-semibold' : 'border-slate-200 text-slate-600'}`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {iss.upvoteCount || 0}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 5. Eco Driving Score */}
      {activeTab === 'eco' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">Eco Driving Score &amp; Emissions Estimator</h3>
            <p className="text-slate-500">Calculated from your entered trip distance &amp; speed (estimated values, not OBD-II telemetry).</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="number" min="1" value={ecoForm.distanceKm} onChange={(e) => setEcoForm({ ...ecoForm, distanceKm: Number(e.target.value) })} placeholder="Distance (km)" className="rounded-lg border border-slate-300 px-3 py-2" />
            <select value={ecoForm.fuelType} onChange={(e) => setEcoForm({ ...ecoForm, fuelType: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option>Petrol</option>
              <option>Diesel</option>
              <option>Electric</option>
            </select>
            <input type="number" min="5" value={ecoForm.avgSpeedKmph} onChange={(e) => setEcoForm({ ...ecoForm, avgSpeedKmph: Number(e.target.value) })} placeholder="Avg Speed (km/h)" className="rounded-lg border border-slate-300 px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                const metrics = computeEcoDrivingMetrics(ecoForm)
                setEcoPreview(metrics)
                await citizenMobilityService.saveEcoLog(metrics, currentUser)
                refreshTabData()
              }}
              className="rounded-lg bg-emerald-600 text-white font-medium px-3 py-2 hover:bg-emerald-700"
            >
              Calculate &amp; Log Trip
            </button>
          </div>
          {ecoPreview && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-1">
              <p className="font-semibold text-emerald-900">Eco Score: {ecoPreview.ecoScore}/100 · Est. Fuel: {ecoPreview.estimatedFuelLiters} L · Est. CO₂: {ecoPreview.estimatedCo2Kg} kg</p>
              <p className="text-emerald-800">{ecoPreview.disclaimer}</p>
            </div>
          )}
          <p className="text-slate-500">Logged trips on file: {ecoLogs.length}</p>
        </div>
      )}

      {/* 6. Road Safety Learning Hub */}
      {activeTab === 'learning' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <h3 className="text-base font-semibold text-[#101B2D]">Road Safety Learning Hub (India Traffic Rules)</h3>
          <div className="space-y-3">
            {INDIA_ROAD_SAFETY_QUIZ.map((q, idx) => (
              <div key={q.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                <p className="font-semibold text-[#101B2D]">{idx + 1}. [{q.topic}] {q.question}</p>
                {q.options.map((opt, optIdx) => (
                  <label key={opt} className="flex items-center gap-2 text-slate-700">
                    <input
                      type="radio"
                      name={q.id}
                      checked={Number(quizAnswers[q.id]) === optIdx}
                      onChange={() => setQuizAnswers({ ...quizAnswers, [q.id]: optIdx })}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setQuizResult(evaluateSafetyQuiz(quizAnswers))}
            className="rounded-lg bg-[#101B2D] text-white font-medium px-4 py-2"
          >
            Submit Safety Quiz
          </button>
          {quizResult && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-600" />
              <span className="font-semibold text-[#101B2D]">
                Score: {quizResult.correct}/{quizResult.total} ({quizResult.percentage}%) — Badge Earned: {quizResult.badge}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 7. Online Traffic Office Appointment */}
      {activeTab === 'appointments' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <h3 className="text-base font-semibold text-[#101B2D]">Online Traffic Office Appointment</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setErrorMsg('')
              setStatusMsg('')
              try {
                const res = await citizenMobilityService.bookAppointmentServer(apptForm)
                setStatusMsg(`Appointment ${res.appointmentId} confirmed for ${apptForm.date} at ${apptForm.slot}.`)
                refreshTabData()
              } catch (err) {
                setErrorMsg(err?.message || 'Unable to book appointment.')
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <select value={apptForm.serviceType} onChange={(e) => setApptForm({ ...apptForm, serviceType: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              <option>Challan Hearing / Verification</option>
              <option>Vehicle Document Verification</option>
              <option>Lost Vehicle Case Follow-up</option>
            </select>
            <input type="date" required value={apptForm.date} onChange={(e) => setApptForm({ ...apptForm, date: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
            <select value={apptForm.slot} onChange={(e) => setApptForm({ ...apptForm, slot: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
              <option>10:00 AM</option>
              <option>11:30 AM</option>
              <option>02:30 PM</option>
              <option>04:00 PM</option>
            </select>
            <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-2">Book Slot</button>
          </form>
          <div className="divide-y divide-slate-100">
            {appointments.map((ap) => (
              <div key={ap.id} className="py-2 flex items-center justify-between">
                <span><strong>{ap.serviceType}</strong> · {ap.date} ({ap.slot})</span>
                <div className="flex items-center gap-2">
                  <Badge variant={ap.status === 'Confirmed' ? 'emerald' : 'neutral'}>{ap.status}</Badge>
                  {ap.status === 'Confirmed' && (
                    <button type="button" onClick={() => citizenMobilityService.cancelAppointment(ap.id).then(refreshTabData)} className="text-red-600 underline">Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Accessible Route Finder */}
      {activeTab === 'accessible' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h3 className="text-base font-semibold text-[#101B2D]">Accessible Route &amp; Crossing Checker</h3>
          <input type="text" value={routeQuery.corridor} onChange={(e) => setRouteQuery({ ...routeQuery, corridor: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
            <p className="font-semibold text-[#101B2D]">Status: {accessibleEval.status}</p>
            <p className="text-slate-700">{accessibleEval.note}</p>
          </div>
        </div>
      )}
    </div>
  )
}
