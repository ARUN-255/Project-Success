import { Link } from "react-router-dom";
import { useLanguage } from "../i18n";

export function NotFound() {
  const { t } = useLanguage();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-soft-grey p-6 text-center">
      <h1 className="font-heading text-3xl font-bold text-deep-navy">404</h1>
      <p className="text-sm text-text-secondary">{t("errGeneric")}</p>
      <Link
        to="/"
        className="rounded-button bg-electric-blue px-5 py-2.5 text-sm font-semibold text-white"
      >
        {t("tabHome")}
      </Link>
    </main>
  );
}

export default NotFound;
