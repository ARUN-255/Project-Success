import { Link } from "react-router-dom";
import { Card, LanguageSwitcher } from "../components/ui";
import { useLanguage } from "../i18n";

export function Privacy() {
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
              {isTa ? "தனியுரிமைக் கொள்கை" : "Privacy Policy"}
            </h1>
            <p className="text-xs text-text-secondary">
              {isTa ? "கடைசியாகப் புதுப்பிக்கப்பட்டது: டிசம்பர் 2026" : "Last updated: December 2026"}
            </p>
          </header>

          {isTa ? (
            <>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">1. நாங்கள் சேகரிக்கும் தரவுகள்</h2>
                <p>
                  உங்கள் கணக்கு மற்றும் கல்லூரி பேருந்து நேரடி கண்காணிப்புக்காக பின்வரும் தகவல்களை நாங்கள் சேகரிக்கிறோம்:
                  பெயர், பதிவு எண் (மாணவர்களுக்கு), கல்லூரி மின்னஞ்சல் முகவரி, துறை மற்றும் ஆண்டு (மாணவர்களுக்கு),
                  பிறந்த தேதி, மற்றும் பகிர்வு இயக்கப்பட்டுள்ளபோது மட்டும் நேரடி இருப்பிட (GPS) தகவல்கள்.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">2. ஏன் சேகரிக்கிறோம் & யார் பார்க்கலாம்</h2>
                <p>
                  பேருந்தின் நேரடி இருப்பிடத்தையும் வருகை நேரத்தையும் காட்ட மட்டுமே இந்தத் தரவுகள் பயன்படுத்தப்படுகின்றன.
                  உங்கள் கல்லூரி போக்குவரத்து நிர்வாகிகள் மட்டுமே உங்கள் விவரங்களைப் பார்க்க முடியும். நாங்கள் எந்தத் தரவையும்
                  மூன்றாம் தரப்பினருக்கு விற்பனை செய்ய மாட்டோம்.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">3. தரவு சேமிப்புக் காலம்</h2>
                <p>
                  தானியங்கி சுத்திகரிப்புப் பணிகள் மூலம் நேரடி இருப்பிடப் பதிவுகள் (location pings) <strong>30 நாட்களுக்குப்</strong>
                  பிறகு நீக்கப்படுகின்றன. நிறுத்த வருகைப் பதிவுகள் (stop arrivals) <strong>120 நாட்களுக்குப்</strong> பிறகு நீக்கப்படுகின்றன.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">4. கணக்கு நீக்கம்</h2>
                <p>
                  செயலிக்குள் <strong>சுயவிவரம் → எனது கணக்கை நீக்கு</strong> (Profile → Delete my account) மூலம்
                  எப்போது வேண்டுமானாலும் உங்கள் கணக்கை நீக்கலாம். அப்போது உங்கள் தனிப்பட்ட விவரங்கள் அழிக்கப்படும் மற்றும்
                  உள்நுழைவு அமர்வுகள் நிறுத்தப்படும்.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">5. தொடர்புக்கு</h2>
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
                <h2 className="font-heading text-base font-bold">1. Data we collect</h2>
                <p>
                  To provide live college bus tracking, we collect your name, registration number (students),
                  college email address, department and year (students), date of birth for verification, and
                  live GPS location only while you or the driver actively share a trip.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">2. Why we collect it & who can see it</h2>
                <p>
                  We use this data solely to verify your college affiliation, show live bus positions and arrival
                  times, and send optional trip/announcement notifications. Only authorized administrators at your
                  college can view your profile details. We never sell your personal data to anyone.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">3. How long we keep data</h2>
                <p>
                  Automated nightly retention jobs delete raw GPS location pings after <strong>30 days</strong>
                  (excluding active trips) and stop-arrival records after <strong>120 days</strong>.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">4. How to delete your account</h2>
                <p>
                  You can delete your account anytime inside the app via <strong>Profile → Delete my account</strong>.
                  Deletion requires re-authentication, removes push device tokens, revokes active sessions, and
                  anonymizes your personal details while preserving aggregate trip history for college records.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-heading text-base font-bold">5. Contact</h2>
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
          <Link to="/privacy" className="font-semibold text-electric-blue hover:underline">
            {isTa ? "தனியுரிமைக் கொள்கை" : "Privacy Policy"}
          </Link>
          <span>•</span>
          <Link to="/terms" className="hover:underline">
            {isTa ? "சேவை விதிமுறைகள்" : "Terms of Service"}
          </Link>
        </footer>
      </div>
    </main>
  );
}
