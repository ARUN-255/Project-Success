import { NavLink } from "react-router-dom";
import { useLanguage } from "../i18n";

function TabIcon({ id, active }: { id: "home" | "track" | "schedule" | "profile"; active: boolean }) {
  const stroke = active ? "#FF5A1F" : "#6B6790";
  if (id === "home") {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M3 9.5L10 3.5L17 9.5V16.5C17 17.05 16.55 17.5 16 17.5H4C3.45 17.5 3 17.05 3 16.5V9.5Z"
          fill={active ? "#FF5A1F" : "none"}
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === "track") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="7" stroke={stroke} strokeWidth="2" />
        <circle cx="12" cy="12" r="2.5" fill={active ? "#FF5A1F" : stroke} />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "schedule") {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="3" y="4" width="14" height="13" rx="3" stroke={stroke} strokeWidth="1.8" />
        <path d="M3 8.5H17M7 2.5V5.5M13 2.5V5.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="7" r="3.2" stroke={stroke} strokeWidth="1.8" />
      <path d="M4.5 16.5C4.5 13.7 6.9 12 10 12C13.1 12 15.5 13.7 15.5 16.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function BottomNav() {
  const { t } = useLanguage();

  const items: Array<{ to: string; label: string; id: "home" | "track" | "schedule" | "profile" }> = [
    { to: "/home", label: t("tabHome"), id: "home" },
    { to: "/track", label: t("tabTrack"), id: "track" },
    { to: "/schedule", label: t("tabSchedule"), id: "schedule" },
    { to: "/profile", label: t("tabProfile"), id: "profile" },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-border-light bg-white/95 shadow-[0_-4px_20px_rgba(27,20,80,0.06)] backdrop-blur md:top-0 md:bottom-auto md:border-t-0 md:border-b md:shadow-sm"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-around px-2 py-2 md:justify-end md:gap-2 md:px-6">
        <div className="mr-auto hidden items-center gap-2 font-heading text-lg font-bold text-deep-navy md:flex">
          <span className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-tr from-deep-orange via-bright-orange to-golden-yellow shadow-sm" />
          {t("appName")}
        </div>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className="flex flex-1 flex-col items-center gap-1 py-0.5 md:flex-none md:flex-row md:gap-2 md:rounded-full md:px-3 md:py-1.5"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full transition md:h-auto md:w-auto md:bg-transparent ${
                    isActive ? "bg-[#FFF3E8]" : "bg-transparent"
                  }`}
                >
                  <TabIcon id={item.id} active={isActive} />
                </span>
                <span
                  className={`text-xs leading-tight transition md:text-sm ${
                    isActive
                      ? "font-bold text-deep-orange"
                      : "font-medium text-text-secondary"
                  }`}
                >
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
