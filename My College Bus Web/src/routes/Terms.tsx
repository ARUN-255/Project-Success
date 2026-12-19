import { Link } from "react-router-dom";
import { Card, LanguageSwitcher } from "../components/ui";
import { useLanguage } from "../i18n";

export function Terms() {
  const { lang } = useLanguage();
  const isTa = lang === "ta";

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="text-sm font-semibold text-electric-blue hover:underline">
            ← {isTa ? "முகப்பு" : "Home"}
          </Link>
          <LanguageSwitcher />
        </div>

        <Card className="space-y-5 p-6 text-sm leading-relaxed text-deep-navy">
          <header className="space-y-1 border-b border-border-light pb-4">
            <h1 className="font-heading text-2xl font-bold">
              {isTa ? "சேவை விதிமுறைகள்" : "Terms of Service"}
            </h1>
            <p className="text-xs text-text-secondary">
              {isTa ? "கடைசியாகப் புதுப்பிக்கப்பட்டது: டிசம்பர் 2026" : "Last updated: December 2026"}
            </p>
          </header>

          {isTa ? (
            <>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">1. சேவையின் பயன்பாடு</h2>
                <p>
                  இந்தச் செயலி அங்கீகரிக்கப்பட்ட கல்லூரி மாணவர்கள், ஓட்டுநர்கள் மற்றும் நிர்வாகிகளுக்கானது.
                  உங்கள் கணக்கைத் தவறாகப் பயன்படுத்துவது அல்லது பிறரின் கணக்கில் அணுக முயற்சிப்பது தடைசெய்யப்பட்டுள்ளது.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">2. நேரடி இருப்பிடம் & வருகை நேரங்கள்</h2>
                <p>
                  நேரடி பேருந்து இருப்பிடமும் வருகை நேர மதிப்பீடுகளும் தகவல் நோக்கத்திற்காக மட்டுமே வழங்கப்படுகின்றன.
                  நெட்வொர்க் அல்லது போக்குவரத்துச் சூழலைப் பொறுத்து நேரங்கள் மாறுபடலாம்.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">3. கணக்கு நீக்கம்</h2>
                <p>
                  செயலிக்குள் <strong>சுயவிவரம் → எனது கணக்கை நீக்கு</strong> வழியாக உங்கள் கணக்கை எப்போது வேண்டுமானாலும்
                  நீக்கலாம். விதிமுறைகளை மீறும் கணக்குகளை கல்லூரி நிர்வாகி செயலிழக்கச் செய்யலாம்.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">4. தொடர்புக்கு</h2>
                <p>
                  நிறுவனம்: <strong>[COMPANY_NAME]</strong><br />
                  முகவரி: <strong>[COMPANY_ADDRESS]</strong><br />
                  மின்னஞ்சல்: <strong>[SUPPORT_EMAIL]</strong>
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">1. Use of the service</h2>
                <p>
                  My College Bus and My Bus Tracker are intended for authorized students, drivers, and transport
                  administrators of participating colleges. Misuse of the service, sharing credentials, or attempting
                  to access another user&apos;s or college&apos;s data is prohibited.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">2. Live location & arrival estimates</h2>
                <p>
                  Live GPS tracking and typical/estimated arrival times are provided for convenience and informational
                  purposes. Accuracy may vary based on mobile signal, GPS quality, and traffic conditions.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">3. Account termination</h2>
                <p>
                  You may delete your account anytime inside the app via <strong>Profile → Delete my account</strong>.
                  College administrators may also deactivate accounts that violate campus policies or leave the college.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">4. Contact</h2>
                <p>
                  Company: <strong>[COMPANY_NAME]</strong><br />
                  Address: <strong>[COMPANY_ADDRESS]</strong><br />
                  Support email: <strong>[SUPPORT_EMAIL]</strong>
                </p>
              </section>
            </>
          )}
        </Card>

        <footer className="flex justify-center gap-4 text-xs text-text-secondary">
          <Link to="/privacy" className="hover:underline">
            {isTa ? "தனியுரிமைக் கொள்கை" : "Privacy Policy"}
          </Link>
          <span>•</span>
          <Link to="/terms" className="font-semibold text-electric-blue hover:underline">
            {isTa ? "சேவை விதிமுறைகள்" : "Terms of Service"}
          </Link>
        </footer>
      </div>
    </main>
  );
}
