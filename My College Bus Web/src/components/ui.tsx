import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useLanguage } from "../i18n";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "danger";
  loading?: boolean;
};

export function Button({
  variant = "primary",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center rounded-button px-5 py-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-electric-blue/40 disabled:cursor-not-allowed disabled:opacity-60";
  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary: "bg-electric-blue text-white hover:bg-deep-navy",
    secondary: "bg-deep-navy text-white hover:opacity-95",
    outline:
      "border border-border-light bg-white text-text-primary hover:bg-soft-grey",
    danger: "bg-error text-white hover:opacity-90",
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-card border border-border-light bg-white p-5 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function LoadingState({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-text-secondary">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-blue/20 border-t-electric-blue" />
      {label ? <p className="text-sm font-medium">{label}</p> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="alert"
      className="rounded-card border border-error-border bg-error-bg p-5 text-center"
    >
      <p className="text-sm font-medium text-error">{message}</p>
      {onRetry ? (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          {t("retryBtn")}
        </Button>
      ) : null}
    </div>
  );
}

export function Toast({
  message,
  kind = "info",
  onClose,
}: {
  message: string;
  kind?: "info" | "success" | "error";
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const styles =
    kind === "success"
      ? "bg-emerald-700 text-white"
      : kind === "error"
      ? "bg-error text-white"
      : "bg-deep-navy text-white";

  return (
    <div
      role="status"
      className={`fixed bottom-20 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-card px-4 py-3 text-sm font-medium shadow-lg ${styles}`}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="text-xs font-semibold underline opacity-90 hover:opacity-100"
      >
        {t("close")}
      </button>
    </div>
  );
}

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  return (
    <div
      className={`inline-flex rounded-full border border-border-light bg-white p-0.5 text-xs font-semibold ${className}`}
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        className={`rounded-full px-3 py-1 transition ${
          lang === "en"
            ? "bg-deep-navy text-white"
            : "text-text-secondary hover:text-text-primary"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("ta")}
        className={`rounded-full px-3 py-1 transition ${
          lang === "ta"
            ? "bg-deep-navy text-white"
            : "text-text-secondary hover:text-text-primary"
        }`}
      >
        தமிழ்
      </button>
    </div>
  );
}

export function AdBanner() {
  const { t } = useLanguage();
  return (
    <div className="flex items-center gap-2.5 rounded-badge border border-border-light bg-white px-3.5 py-2">
      <span className="rounded-full border border-border-light bg-soft-grey px-2 py-0.5 text-[11px] font-bold text-text-secondary">
        {t("adTag")}
      </span>
      <span className="truncate text-xs text-text-secondary">
        {t("adBannerPlaceholder")}
      </span>
    </div>
  );
}
