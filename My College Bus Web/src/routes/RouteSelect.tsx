import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getRoutes, type RouteItem, type TripType } from "../api/endpoints";
import { Card, ErrorState, LoadingState } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useQuery } from "../hooks/useQuery";
import { useLanguage } from "../i18n";

export function RouteSelect() {
  const navigate = useNavigate();
  const { selectedTrip, setSelectedTrip, setSelectedRoute } = useAuth();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");

  const { data: routes, loading, error, refetch } = useQuery<RouteItem[]>(
    getRoutes,
    []
  );

  const filtered = useMemo(() => {
    const list = routes ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => r.name.toLowerCase().includes(q));
  }, [routes, search]);

  const handleChoose = (route: RouteItem) => {
    setSelectedRoute(route);
    navigate("/stop");
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8 pb-24 md:pt-20">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="text-sm font-semibold text-electric-blue hover:underline"
          >
            ← {t("goBack")}
          </button>
          <div className="inline-flex rounded-full border border-border-light bg-white p-0.5 text-xs font-semibold">
            {(["MORNING", "EVENING"] as TripType[]).map((trip) => (
              <button
                key={trip}
                type="button"
                onClick={() => setSelectedTrip(trip)}
                className={`rounded-full px-3 py-1 transition ${
                  selectedTrip === trip
                    ? "bg-electric-blue text-white"
                    : "text-text-secondary"
                }`}
              >
                {trip === "MORNING" ? t("tripMorning") : t("tripEvening")}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h1 className="font-heading text-2xl font-bold text-deep-navy">
            {t("routeTitle")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("routeSubtitle")}
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("routeSearchPlaceholder")}
          aria-label={t("routeSearchPlaceholder")}
          className="w-full rounded-card border border-border-light bg-white px-4 py-3 text-sm outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
        />

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : (routes ?? []).length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("routeEmpty")}
            </p>
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("routeNoMatches")}
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((route) => (
              <button
                key={route.id}
                type="button"
                onClick={() => handleChoose(route)}
                className="flex w-full items-center justify-between rounded-card border border-border-light bg-white p-4 text-left shadow-sm transition hover:border-electric-blue"
              >
                <span className="font-semibold text-deep-navy">
                  {route.name}
                </span>
                <span className="text-electric-blue">→</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
