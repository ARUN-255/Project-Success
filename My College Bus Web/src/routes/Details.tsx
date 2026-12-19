import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { studentLookup } from "../api/endpoints";
import { Button, Card, LanguageSwitcher } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

export function Details() {
  const navigate = useNavigate();
  const { selectedCollege, setLookupData } = useAuth();
  const { t } = useLanguage();

  const [regNo, setRegNo] = useState("");
  const [dob, setDob] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!selectedCollege) {
    return <Navigate to="/college" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanReg = regNo.trim();
    if (!cleanReg) {
      setError(t("errEnterRegNo"));
      return;
    }
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setError(t("errInvalidDob"));
      return;
    }
    const parsedDob = new Date(`${dob}T00:00:00`);
    if (Number.isNaN(parsedDob.getTime()) || parsedDob > new Date()) {
      setError(t("errFutureDob"));
      return;
    }

    setSubmitting(true);
    try {
      const resp = await studentLookup(selectedCollege.id, cleanReg, dob);
      setLookupData(resp);
      navigate("/confirm");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) setError(t("errNotFound"));
        else if (err.status === 403) setError(t("errInactive"));
        else if (err.status === 400) setError(t("errDobMismatch"));
        else if (err.status === 429) setError(t("errTooManyTries"));
        else if (err.status === 0) setError(t("errNetwork"));
        else setError(err.message || t("errGeneric"));
      } else {
        setError(t("errGeneric"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/college")}
            className="text-sm font-semibold text-electric-blue hover:underline"
          >
            ← {t("goBack")}
          </button>
          <LanguageSwitcher />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-electric-blue">
            {selectedCollege.name}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-deep-navy">
            {t("detailsTitle")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("detailsSubtitle")}
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-deep-navy">
                {t("regNoLabel")}
              </span>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder={t("regNoPlaceholder")}
                autoComplete="username"
                className="w-full rounded-badge border border-border-light bg-white px-3.5 py-2.5 text-sm outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-deep-navy">
                {t("dobLabel")}
              </span>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full rounded-badge border border-border-light bg-white px-3.5 py-2.5 text-sm outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
              />
            </label>

            {error ? (
              <p role="alert" className="text-sm font-medium text-error">
                {error}
              </p>
            ) : null}

            <Button type="submit" loading={submitting} className="w-full">
              {t("findMeBtn")}
            </Button>

            <p className="text-center text-xs text-text-secondary">
              {t("detailsPrivacyNote")}
            </p>
          </form>
        </Card>
      </div>
    </main>
  );
}
