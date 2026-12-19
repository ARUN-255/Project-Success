import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button, LanguageSwitcher } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

export function Splash() {
  const navigate = useNavigate();
  const { isAuthenticated, sessionNotice } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/home", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow px-6 py-10 text-white">
      <div className="flex w-full max-w-md justify-end">
        <LanguageSwitcher />
      </div>

      <div className="flex flex-col items-center text-center">
        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-white/20 text-4xl shadow-lg backdrop-blur">
          🚌
        </div>
        <h1 className="font-heading text-4xl font-extrabold tracking-tight drop-shadow-sm">
          {t("appName")}
        </h1>
        <p className="mt-2 max-w-xs text-base font-medium text-white/95">
          {t("splashTagline")}
        </p>
        {sessionNotice === "expired" ? (
          <p
            role="alert"
            className="mt-5 rounded-card bg-deep-navy/85 px-4 py-2.5 text-sm font-medium text-white shadow"
          >
            {t("errSessionExpired")}
          </p>
        ) : null}
      </div>

      <div className="w-full max-w-md">
        <Button
          variant="secondary"
          className="w-full py-3.5 text-base shadow-lg"
          onClick={() => navigate("/college")}
        >
          {t("continueBtn")}
        </Button>
      </div>
    </main>
  );
}
