import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getColleges, type College as CollegeItem } from "../api/endpoints";
import {
  Card,
  ErrorState,
  LanguageSwitcher,
  LoadingState,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useQuery } from "../hooks/useQuery";
import { useLanguage } from "../i18n";

export function College() {
  const navigate = useNavigate();
  const { setSelectedCollege, sessionNotice } = useAuth();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");

  const { data: colleges, loading, error, refetch } = useQuery<CollegeItem[]>(
    getColleges,
    []
  );

  const filtered = useMemo(() => {
    const list = colleges ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.emailDomain.toLowerCase().includes(q)
    );
  }, [colleges, search]);

  const handleSelect = (college: CollegeItem) => {
    setSelectedCollege(college);
    navigate("/details");
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="text-sm font-semibold text-electric-blue hover:underline"
          >
            ← {t("goBack")}
          </button>
          <LanguageSwitcher />
        </div>

        {sessionNotice === "expired" ? (
          <p
            role="alert"
            className="rounded-card border border-error-border bg-error-bg px-4 py-2.5 text-sm font-medium text-error"
          >
            {t("errSessionExpired")}
          </p>
        ) : null}

        <div>
          <h1 className="font-heading text-2xl font-bold text-deep-navy">
            {t("collegeTitle")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("collegeSubtitle")}
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("collegeSearchPlaceholder")}
          aria-label={t("collegeSearchPlaceholder")}
          className="w-full rounded-card border border-border-light bg-white px-4 py-3 text-sm text-text-primary outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
        />

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={t("errNetwork")} onRetry={refetch} />
        ) : (colleges ?? []).length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("collegeNoList")}
            </p>
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("collegeEmpty")}
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((college) => (
              <button
                key={college.id}
                type="button"
                onClick={() => handleSelect(college)}
                className="flex w-full items-center justify-between rounded-card border border-border-light bg-white p-4 text-left shadow-sm transition hover:border-electric-blue"
              >
                <div>
                  <p className="font-semibold text-deep-navy">{college.name}</p>
                  <p className="text-xs text-text-secondary">
                    @{college.emailDomain}
                  </p>
                </div>
                <span className="text-electric-blue">→</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
