import { useEffect, useRef, useState } from 'react'

function to12h(value, defaultPeriod = 'AM') {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) {
    return { hour: defaultPeriod === 'PM' ? 4 : 7, minute: 30, period: defaultPeriod, isEmpty: true }
  }
  const [hStr, mStr] = value.split(':')
  const h24 = Number(hStr)
  const minute = Number(mStr)
  const period = h24 >= 12 ? 'PM' : 'AM'
  const hour = h24 % 12 === 0 ? 12 : h24 % 12
  return { hour, minute, period, isEmpty: false }
}

function to24h(hour, minute, period) {
  let h24 = hour % 12
  if (period === 'PM') h24 += 12
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function format12h(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return '--:-- --'
  const { hour, minute, period } = to12h(value)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]

export default function TimePicker12h({ value, onChange, ariaLabel, defaultPeriod = 'AM' }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const parsed = to12h(value, defaultPeriod)

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const emit = (nextHour, nextMinute, nextPeriod) => {
    if (typeof onChange === 'function') {
      onChange(to24h(nextHour, nextMinute, nextPeriod))
    }
  }

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition whitespace-nowrap ${
          open
            ? 'bg-[#10261A] border-[#22C55E] text-[#4ADE80]'
            : parsed.isEmpty
              ? 'bg-[#0D1318] border-[#222D37] text-slate-400 hover:border-[#22C55E]/60 hover:text-white'
              : 'bg-[#0D1318] border-[#222D37] text-white hover:border-[#22C55E]/60'
        }`}
      >
        <span>{format12h(value)}</span>
        <span className="material-symbols-outlined text-[15px] text-[#4ADE80]" aria-hidden="true">
          schedule
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Choose time"
          className="absolute right-0 top-full mt-2 z-40 w-[264px] rounded-2xl bg-[#11171D] border border-[#24313D] shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-3.5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1E2832]">
            <span className="font-headline text-2xl font-bold tabular-nums text-white tracking-tight">
              {String(parsed.hour).padStart(2, '0')}:{String(parsed.minute).padStart(2, '0')}
            </span>
            <div className="flex p-0.5 rounded-lg bg-[#080C10] border border-[#1E2832]">
              {['AM', 'PM'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => emit(parsed.hour, parsed.minute, p)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                    parsed.period === p
                      ? 'bg-[#22C55E] text-[#052010]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Hour
            </span>
            <div className="grid grid-cols-4 gap-1">
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => emit(h, parsed.minute, parsed.period)}
                  className={`py-1.5 rounded-lg text-xs font-semibold tabular-nums transition ${
                    parsed.hour === h
                      ? 'bg-[#22C55E] text-[#052010]'
                      : 'bg-[#0D1318] text-slate-300 hover:bg-[#17222C] hover:text-white border border-[#1E2832]'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Minute
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease minute"
                  onClick={() => emit(parsed.hour, (parsed.minute + 59) % 60, parsed.period)}
                  className="w-6 h-5 rounded bg-[#0D1318] border border-[#1E2832] text-xs font-bold text-slate-300 hover:border-[#22C55E] hover:text-white"
                >
                  −
                </button>
                <span className="text-[11px] font-semibold tabular-nums text-white w-6 text-center">
                  {String(parsed.minute).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  aria-label="Increase minute"
                  onClick={() => emit(parsed.hour, (parsed.minute + 1) % 60, parsed.period)}
                  className="w-6 h-5 rounded bg-[#0D1318] border border-[#1E2832] text-xs font-bold text-slate-300 hover:border-[#22C55E] hover:text-white"
                >
                  +
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => emit(parsed.hour, m, parsed.period)}
                  className={`py-1 rounded-lg text-xs font-semibold tabular-nums transition ${
                    parsed.minute === m
                      ? 'bg-[#22C55E]/25 text-[#4ADE80] border border-[#22C55E]'
                      : 'bg-[#0D1318] text-slate-300 hover:bg-[#17222C] hover:text-white border border-[#1E2832]'
                  }`}
                >
                  {String(m).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-xs font-bold text-[#052010] transition"
          >
            Done
          </button>
        </div>
      ) : null}
    </div>
  )
}
