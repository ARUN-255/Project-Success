import { useEffect, useState } from 'react'
import { getOwnerDashboard } from '../services/api'

export default function HomePage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getOwnerDashboard()
      .then((res) => { if (!cancelled) setData(res) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load dashboard.') })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">System Dashboard</h2>
        <p className="text-sm text-slate-500">Live aggregates across all colleges.</p>
      </div>

      {error ? (
        <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">{error}</div>
      ) : null}

      {!data ? (
        <p className="text-sm text-slate-500">Loading dashboard…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Colleges', value: `${data.activeColleges} / ${data.totalColleges}` },
              { label: 'Active Buses', value: data.totalActiveBuses },
              { label: 'Active Drivers', value: data.totalActiveDrivers },
              { label: 'Active Students', value: data.totalActiveStudents },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4">College</th>
                  <th className="py-3 px-4">Domain</th>
                  <th className="py-3 px-4">Timezone</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Buses</th>
                  <th className="py-3 px-4 text-right">Drivers</th>
                  <th className="py-3 px-4 text-right">Students</th>
                </tr>
              </thead>
              <tbody>
                {(data.colleges || []).map((c) => (
                  <tr key={c.collegeId} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 text-slate-600">{c.emailDomain}</td>
                    <td className="py-3 px-4 text-slate-600">{c.timezone}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {c.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">{c.activeBuses}</td>
                    <td className="py-3 px-4 text-right">{c.activeDrivers}</td>
                    <td className="py-3 px-4 text-right">{c.activeStudents}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
