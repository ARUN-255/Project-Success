import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyAnnouncements, type AnnouncementItem } from "../api/endpoints";
import { Card, ErrorState, LoadingState } from "../components/ui";
import { useLanguage } from "../i18n";

const LAST_SEEN_KEY = "mcb_last_seen_announcement_id";

export function Announcements() {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await getMyAnnouncements(lang);
      setItems(list);
      if (list.length > 0) {
        const maxId = Math.max(...list.map((a) => a.id));
        window.localStorage.setItem(LAST_SEEN_KEY, String(maxId));
      }
    } catch {
      setError(t("announcementsError"));
    } finally {
      setLoading(false);
    }
  }, [lang, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="min-h-screen bg-soft-grey pb-24 md:pt-16">
      <header className="bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow px-5 pb-7 pt-6 text-white">
        <div className="mx-auto max-w-2xl space-y-2">
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="text-sm font-semibold text-white/90 hover:underline"
          >
            ← {t("goBack")}
          </button>
          <h1 className="font-heading text-2xl font-bold">
            {t("announcementsTitle")}
          </h1>
          <p className="text-sm text-white/90">{t("announcementsSubtitle")}</p>
        </div>
      </header>

      <div className="mx-auto -mt-4 max-w-2xl space-y-3 px-4">
        {loading ? (
          <Card>
            <LoadingState />
          </Card>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("announcementsEmpty")}
            </p>
          </Card>
        ) : (
          items.map((item) => {
            const isWarning = item.severity === "WARNING";
            return (
              <Card
                key={item.id}
                className={
                  isWarning
                    ? "space-y-2 border-amber-400 bg-amber-50"
                    : "space-y-2"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={
                      isWarning
                        ? "rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
                        : "rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-electric-blue"
                    }
                  >
                    {item.routeName || t("announcementsCollegeWide")}
                  </span>
                  <span className="text-xs text-text-secondary">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="font-heading text-base font-bold text-deep-navy">
                  {item.title}
                </h2>
                <p className="whitespace-pre-wrap text-sm text-text-secondary">
                  {item.body}
                </p>
              </Card>
            );
          })
        )}
      </div>
    </main>
  );
}
