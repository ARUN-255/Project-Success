import { NavLink } from "react-router-dom";
import { useLanguage } from "../i18n";

export function BottomNav() {
  const { t } = useLanguage();

  const items = [
    { to: "/home", label: t("tabHome"), icon: "⌂" },
    { to: "/track", label: t("tabTrack"), icon: "⌖" },
    { to: "/schedule", label: t("tabSchedule"), icon: "◷" },
    { to: "/profile", label: t("tabProfile"), icon: "◎" },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-border-light bg-white/95 backdrop-blur md:top-0 md:bottom-auto md:border-t-0 md:border-b"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-around px-2 py-2 md:justify-end md:gap-2 md:px-6">
        <div className="hidden mr-auto items-center gap-2 font-heading text-lg font-bold text-deep-navy md:flex">
          <span className="inline-block h-3 w-3 rounded-full bg-gradient-to-tr from-deep-orange via-bright-orange to-golden-yellow" />
          {t("appName")}
        </div>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-badge px-3 py-1.5 text-xs font-semibold transition md:flex-row md:gap-2 md:px-4 md:py-2 md:text-sm ${
                isActive
                  ? "bg-deep-navy/5 text-electric-blue"
                  : "text-text-secondary hover:text-text-primary"
              }`
            }
          >
            <span aria-hidden="true" className="text-base leading-none">
              {item.icon}
            </span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
