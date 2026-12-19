import { useEffect, useState } from "react";
import { useLanguage } from "../i18n";
import { Button } from "./ui";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallPrompt() {
  const { t } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true);

  const isIosSafari =
    typeof navigator !== "undefined" &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    /safari/i.test(navigator.userAgent) &&
    !/crios|fxios|edgios/i.test(navigator.userAgent);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (isStandalone || dismissed) return null;

  if (deferredPrompt) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-card border border-border-light bg-white p-3.5 shadow-sm">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-deep-navy">
            {t("installTitle")}
          </p>
          <p className="text-xs text-text-secondary">{t("installSub")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="primary"
            className="px-3.5 py-2 text-xs"
            onClick={async () => {
              await deferredPrompt.prompt();
              await deferredPrompt.userChoice;
              setDeferredPrompt(null);
            }}
          >
            {t("installBtn")}
          </Button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-xs font-medium text-text-secondary hover:text-text-primary"
          >
            {t("close")}
          </button>
        </div>
      </div>
    );
  }

  if (isIosSafari) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-card border border-border-light bg-white px-3.5 py-2.5 text-xs text-text-secondary">
        <span>{t("iosHint")}</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 font-semibold text-deep-navy"
        >
          {t("close")}
        </button>
      </div>
    );
  }

  return null;
}
