import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { submitBugReport, uploadBugScreenshot } from "../api/endpoints";
import { Button, Card } from "../components/ui";
import { useLanguage } from "../i18n";

export function BugReport() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!description.trim()) {
      setError(t("bugRequired"));
      return;
    }

    setSubmitting(true);
    try {
      let screenshotUrl: string | null = null;
      if (file) {
        screenshotUrl = await uploadBugScreenshot(file);
      }
      await submitBugReport(description.trim(), screenshotUrl);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError(t("bugRateLimit"));
      } else {
        setError(err instanceof Error ? err.message : t("errGeneric"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <main className="min-h-screen bg-soft-grey px-4 py-12 md:pt-20">
        <div className="mx-auto max-w-lg">
          <Card className="space-y-4 text-center">
            <h1 className="font-heading text-2xl font-bold text-deep-navy">
              {t("bugSuccessTitle")}
            </h1>
            <p className="text-sm text-text-secondary">{t("bugSuccessSub")}</p>
            <Button onClick={() => navigate("/profile")}>{t("done")}</Button>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-6 pb-24 md:pt-20">
      <div className="mx-auto max-w-lg space-y-5">
        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="text-sm font-semibold text-electric-blue hover:underline"
        >
          ← {t("goBack")}
        </button>

        <div>
          <h1 className="font-heading text-2xl font-bold text-deep-navy">
            {t("bugTitle")}
          </h1>
          <p className="text-sm text-text-secondary">{t("bugSubtitle")}</p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-deep-navy">
                {t("bugLabel")}
              </span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("bugPlaceholder")}
                className="w-full rounded-badge border border-border-light bg-white px-3.5 py-2.5 text-sm outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-deep-navy">
                {t("bugAttachLabel")}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-text-secondary file:mr-3 file:rounded-badge file:border-0 file:bg-deep-navy/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-deep-navy"
              />
            </label>

            {error ? (
              <p role="alert" className="text-sm font-medium text-error">
                {error}
              </p>
            ) : null}

            <Button type="submit" loading={submitting} className="w-full">
              {t("bugSendBtn")}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
