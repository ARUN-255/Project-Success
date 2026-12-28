const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'colleges', label: 'Colleges' },
  { id: 'admins', label: 'Admins' },
  { id: 'access-requests', label: 'Access Requests' },
  { id: 'operations', label: 'Cross-College Ops' },
  { id: 'activity-log', label: 'Activity Log' },
]

export default function Sidebar({ active, onNavigate, onLogout, email }) {
  return (
    <aside className="w-64 shrink-0 min-h-screen bg-[#0D1318] text-slate-100 flex flex-col justify-between p-4">
      <div>
        <div className="mb-6 px-2">
          <p className="text-xs uppercase tracking-widest text-[#22C55E] font-semibold">Bronzera</p>
          <h1 className="text-lg font-bold">Owner Control</h1>
          <p className="text-xs text-slate-400 truncate mt-1">{email}</p>
        </div>

        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                active === item.id
                  ? 'bg-[#22C55E] text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        Sign out
      </button>
    </aside>
  )
}
