import { useEffect, useState } from 'react'
import { createCollege, listColleges, setCollegeActive, updateCollege } from '../services/api'

export default function CollegesPage() {
  const [colleges, setColleges] = useState([])
  const [name, setName] = useState('')
  const [emailDomain, setEmailDomain] = useState('')
  const [timezone, setTimezone] = useState('Asia/Kolkata')
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState({ name: '', emailDomain: '', timezone: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function refresh() {
    const res = await listColleges()
    setColleges(Array.isArray(res) ? res : [])
  }

  useEffect(() => {
    let cancelled = false
    listColleges()
      .then((res) => { if (!cancelled) setColleges(Array.isArray(res) ? res : []) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load colleges.') })
    return () => { cancelled = true }
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await createCollege({ name, emailDomain, timezone })
      setName('')
      setEmailDomain('')
      setTimezone('Asia/Kolkata')
      await refresh()
    } catch (err) {
      setError(err?.message || 'Failed to create college.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveEdit(id) {
    setError('')
    try {
      await updateCollege(id, editDraft)
      setEditingId(null)
      await refresh()
    } catch (err) {
      setError(err?.message || 'Failed to update college.')
    }
  }

  async function handleToggle(c) {
    setError('')
    try {
      await setCollegeActive(c.id, !c.active)
      await refresh()
    } catch (err) {
      setError(err?.message || 'Failed to update college status.')
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Colleges</h2>
        <p className="text-sm text-slate-500">Create, edit, and activate or deactivate colleges.</p>
      </div>

      <form onSubmit={handleCreate} className="bg-[#11171D] border border-[#222D37] rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          College name
          <input required value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-56" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Email domain
          <input required placeholder="gct.ac.in" value={emailDomain} onChange={(e) => setEmailDomain(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-44" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Timezone
          <input required value={timezone} onChange={(e) => setTimezone(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-44" />
        </label>
        <button type="submit" disabled={loading} className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-semibold disabled:opacity-60">
          Add college
        </button>
      </form>

      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div> : null}

      <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#222D37] text-slate-500">
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Domain</th>
              <th className="py-3 px-4">Timezone</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {colleges.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
                <td className="py-3 px-4 text-slate-500">#{c.id}</td>
                <td className="py-3 px-4">
                  {editingId === c.id ? (
                    <input value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} className="px-2 py-1 border rounded w-48" />
                  ) : c.name}
                </td>
                <td className="py-3 px-4">
                  {editingId === c.id ? (
                    <input value={editDraft.emailDomain} onChange={(e) => setEditDraft({ ...editDraft, emailDomain: e.target.value })} className="px-2 py-1 border rounded w-36" />
                  ) : c.emailDomain}
                </td>
                <td className="py-3 px-4">
                  {editingId === c.id ? (
                    <input value={editDraft.timezone} onChange={(e) => setEditDraft({ ...editDraft, timezone: e.target.value })} className="px-2 py-1 border rounded w-36" />
                  ) : (c.timezone || 'Asia/Kolkata')}
                </td>
                <td className="py-3 px-4">{c.active === false ? 'Inactive' : 'Active'}</td>
                <td className="py-3 px-4 text-right space-x-2">
                  {editingId === c.id ? (
                    <>
                      <button type="button" onClick={() => handleSaveEdit(c.id)} className="text-teal-700 font-medium">Save</button>
                      <button type="button" onClick={() => setEditingId(null)} className="text-slate-500">Cancel</button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id)
                          setEditDraft({ name: c.name, emailDomain: c.emailDomain, timezone: c.timezone || 'Asia/Kolkata' })
                        }}
                        className="text-teal-700 font-medium"
                      >
                        Edit
                      </button>
                      <button type="button" onClick={() => handleToggle(c)} className="text-slate-400">
                        {c.active === false ? 'Activate' : 'Deactivate'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
