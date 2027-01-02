import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { deleteMyAccount } from "../api/endpoints";
import { AdBanner, Button, Card, LanguageSwitcher, Toast } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "ST";
  return clean.slice(0, 2).toUpperCase();
}

export function Profile() {
  const navigate = useNavigate();
  const { student, logout, logoutAll, setSelectedTrip } = useAuth();
  const { t } = useLanguage();
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteOtp, setDeleteOtp] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletedDone, setDeletedDone] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteOtp.trim()) {
      setToast(t("deleteAccountOtpLabel"));
      return;
    }
    setDeleting(true);
    try {
      await deleteMyAccount({ otpCode: deleteOtp.trim() });
      logout();
      setShowDeleteModal(false);
      setDeletedDone(true);
    } catch (err) {
      setToast(err instanceof Error ? err.message : t("errGeneric"));
    } finally {
      setDeleting(false);
    }
  };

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
        <h1 className="font-heading text-2xl font-extrabold text-deep-navy">
          {t("profileTitle")}
        </h1>

        <Card className="flex items-center gap-4 rounded-card border border-border-light/60 bg-white p-5 shadow-[0_6px_22px_rgba(27,20,80,0.06)]">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow text-lg font-extrabold text-white shadow-md">
            {getInitials(student?.name || "")}
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-xl font-extrabold text-deep-navy">
              {student?.name || t("appName")}
            </p>
            {student?.email ? (
              <p className="truncate text-sm text-text-secondary">{student.email}</p>
            ) : null}
          </div>
        </Card>

        <Card className="divide-y divide-border-light overflow-hidden rounded-2xl border border-border-light/60 bg-white p-0 shadow-sm">
          <div className="flex items-center justify-between p-4">
            <span className="text-sm font-bold text-deep-navy">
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
            className="flex w-full items-center justify-between p-4 text-left transition hover:bg-soft-grey/60"
          >
            <div>
              <p className="text-sm font-bold text-deep-navy">
                {t("profileMyRoute")}
              </p>
              <p className="text-xs text-text-secondary">
                {t("profileMyRouteSub")}
              </p>
            </div>
            <span className="text-lg font-bold text-deep-orange">→</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/bug-report")}
            className="flex w-full items-center justify-between p-4 text-left transition hover:bg-soft-grey/60"
          >
            <span className="text-sm font-bold text-deep-navy">
              {t("profileReportBug")}
            </span>
            <span className="text-lg font-bold text-deep-orange">→</span>
          </button>

          <div className="p-4">
            <p className="text-sm font-bold text-deep-navy">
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
          <Button
            variant="outline"
            onClick={() => {
              setDeleteOtp("");
              setShowDeleteModal(true);
            }}
          >
            {t("deleteAccountBtn")}
          </Button>
        </div>

        <AdBanner />

        <div className="space-y-1.5 px-1 pt-2">
          <p className="whitespace-pre-line font-heading text-3xl font-black leading-[1.05] tracking-tight text-slate-500/35">
            {"Never miss\nyour bus"}
          </p>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500/80">
            <span>Made with</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                fill="#EF4444"
              />
            </svg>
            <span>for students</span>
          </p>
        </div>

        <footer className="flex justify-center gap-3 pt-1 text-xs text-text-secondary">
          <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
          <span>•</span>
          <Link to="/terms" className="hover:underline">Terms of Service</Link>
        </footer>
      </div>

      {showDeleteModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5">
            <h2 className="font-heading text-lg font-bold text-deep-navy">
              {t("deleteAccountTitle")}
            </h2>
            <p className="text-sm text-text-secondary">{t("deleteAccountBody")}</p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-deep-navy">
                {t("deleteAccountOtpLabel")}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={deleteOtp}
                onChange={(e) => setDeleteOtp(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-border-light px-3 py-2 text-sm text-deep-navy"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                {t("deleteAccountCancel")}
              </Button>
              <Button
                variant="danger"
                loading={deleting}
                onClick={handleConfirmDelete}
              >
                {t("deleteAccountConfirm")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {deletedDone ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 text-center">
            <h2 className="font-heading text-lg font-bold text-deep-navy">
              {t("deleteAccountDoneTitle")}
            </h2>
            <p className="text-sm text-text-secondary">{t("deleteAccountDoneBody")}</p>
            <Button onClick={() => navigate("/", { replace: true })}>
              {t("deleteAccountBackHome")}
            </Button>
          </Card>
        </div>
      ) : null}

      {toast ? <Toast message={toast} onClose={() => setToast(null)} /> : null}
    </main>
  );
}
