import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdBanner, Button, Card, LanguageSwitcher, Toast } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

export function Profile() {
  const navigate = useNavigate();
  const { student, logout, logoutAll, setSelectedTrip } = useAuth();
  const { t } = useLanguage();
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      navigate("/", { replace: true });
    } catch {
      setToast(t("errGeneric"));
    } finally {
      setLoggingOutAll(false);
    }
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-6 pb-24 md:pt-20">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-heading text-2xl font-bold text-deep-navy">
          {t("profileTitle")}
        </h1>

        <Card className="space-y-1">
          <p className="font-heading text-lg font-bold text-deep-navy">
            {student?.name || t("appName")}
          </p>
          {student?.email ? (
            <p className="text-sm text-text-secondary">{student.email}</p>
          ) : null}
        </Card>

        <Card className="divide-y divide-border-light p-0">
          <div className="flex items-center justify-between p-4">
            <span className="text-sm font-semibold text-deep-navy">
              {t("profileLanguage")}
            </span>
            <LanguageSwitcher />
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedTrip("MORNING");
              navigate("/route");
            }}
            className="flex w-full items-center justify-between p-4 text-left hover:bg-soft-grey/60"
          >
            <div>
              <p className="text-sm font-semibold text-deep-navy">
                {t("profileMyRoute")}
              </p>
              <p className="text-xs text-text-secondary">
                {t("profileMyRouteSub")}
              </p>
            </div>
            <span className="text-electric-blue">→</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/bug-report")}
            className="flex w-full items-center justify-between p-4 text-left hover:bg-soft-grey/60"
          >
            <span className="text-sm font-semibold text-deep-navy">
              {t("profileReportBug")}
            </span>
            <span className="text-electric-blue">→</span>
          </button>

          <div className="p-4">
            <p className="text-sm font-semibold text-deep-navy">
              {t("profileAbout")}
            </p>
            <p className="mt-0.5 text-xs text-text-secondary">
              {t("profileAboutBody")}
            </p>
          </div>
        </Card>

        <div className="flex flex-col gap-2.5">
          <Button
            variant="outline"
            loading={loggingOutAll}
            onClick={handleLogoutAll}
          >
            {t("profileLogoutAll")}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              logout();
              navigate("/", { replace: true });
            }}
          >
            {t("profileLogout")}
          </Button>
        </div>

        <AdBanner />
      </div>

      {toast ? <Toast message={toast} onClose={() => setToast(null)} /> : null}
    </main>
  );
}
