import { Navigate, useNavigate } from "react-router-dom";
import { Button, Card, LanguageSwitcher } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

export function Confirm() {
  const navigate = useNavigate();
  const { lookupData, setLookupData } = useAuth();
  const { t } = useLanguage();

  if (!lookupData) {
    return <Navigate to="/college" replace />;
  }

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/details")}
            className="text-sm font-semibold text-electric-blue hover:underline"
          >
            ← {t("goBack")}
          </button>
          <LanguageSwitcher />
        </div>

        <div>
          <h1 className="font-heading text-2xl font-bold text-deep-navy">
            {t("confirmTitle")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("confirmQuestion")}
          </p>
        </div>

        <Card className="space-y-4">
          <div className="space-y-1">
            <p className="text-lg font-bold text-deep-navy">{lookupData.name}</p>
            <p className="text-sm font-medium text-text-secondary">
              {lookupData.regNo}
            </p>
            <p className="text-sm text-text-secondary">
              {lookupData.address || t("addressNotListed")}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setLookupData(null);
                navigate("/details");
              }}
            >
              {t("noGoBackBtn")}
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => navigate("/login")}
            >
              {t("yesThatsMeBtn")}
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}
