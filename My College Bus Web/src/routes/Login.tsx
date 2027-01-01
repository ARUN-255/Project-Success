import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import {
  getAuthConfig,
  getMyRoutePref,
  sendStudentOtp,
  studentGoogleLogin,
  verifyStudentOtp,
} from "../api/endpoints";
import { Button, Card, LanguageSwitcher } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();

export function Login() {
  const navigate = useNavigate();
  const { lookupData, completeLogin, sessionNotice } = useAuth();
  const { t } = useLanguage();
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpEnabled, setOtpEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void getAuthConfig()
      .then((cfg) => {
        if (active) setOtpEnabled(Boolean(cfg.otpEnabled));
      })
      .catch(() => {
        if (active) setOtpEnabled(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const finishAuth = async (
    resp: Awaited<ReturnType<typeof studentGoogleLogin>>
  ) => {
    completeLogin(resp);
    try {
      const prefs = await getMyRoutePref();
      navigate(prefs.length > 0 ? "/home" : "/route", { replace: true });
    } catch {
      navigate("/route", { replace: true });
    }
  };

  const finishAuthRef = useRef(finishAuth);
  const tRef = useRef(t);
  useEffect(() => {
    finishAuthRef.current = finishAuth;
    tRef.current = t;
  });

  useEffect(() => {
    if (!lookupData || !GOOGLE_CLIENT_ID || !googleBtnRef.current) return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (!response.credential) {
            setError(tRef.current("errGeneric"));
            return;
          }
          setLoading(true);
          setError("");
          void studentGoogleLogin(lookupData.lookupToken, response.credential)
            .then((resp) => finishAuthRef.current(resp))
            .catch((err) => {
              if (err instanceof ApiError && err.status === 401) {
                setError(err.message || tRef.current("errLookupExpired"));
              } else {
                setError(err instanceof Error ? err.message : tRef.current("errGeneric"));
              }
            })
            .finally(() => setLoading(false));
        },
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
    } else {
      let attempts = 0;
      const maxAttempts = 50; // 10s max wait for Google Identity Services script
      const timer = window.setInterval(() => {
        attempts += 1;
        if (window.google?.accounts?.id) {
          window.clearInterval(timer);
          initGoogle();
        } else if (attempts >= maxAttempts) {
          window.clearInterval(timer);
          setError(tRef.current("errGeneric"));
        }
      }, 200);
      return () => window.clearInterval(timer);
    }
  }, [lookupData]);

  if (!lookupData) {
    return <Navigate to="/college" replace />;
  }

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError(t("errGeneric"));
      return;
    }
    setLoading(true);
    try {
      await sendStudentOtp(lookupData.lookupToken, cleanEmail);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errGeneric"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const resp = await verifyStudentOtp(
        lookupData.lookupToken,
        email.trim(),
        code.trim()
      );
      await finishAuth(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errGeneric"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/confirm")}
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
            {t("verifyEmailTitle")}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {t("verifyEmailSubtitle")}
          </p>
          <p className="mt-1 text-xs font-semibold text-electric-blue">
            {t("verifyDomainPrefix")}@{lookupData.emailDomain}
            {t("verifyDomainSuffix")}
          </p>
        </div>

        <Card className="space-y-5">
          {GOOGLE_CLIENT_ID ? (
            <div className="flex flex-col items-center gap-2">
              <div ref={googleBtnRef} />
            </div>
          ) : (
            <p className="rounded-badge bg-soft-grey px-3 py-2 text-xs text-text-secondary">
              {t("googleUnavailable")}
            </p>
          )}

          {otpEnabled === false ? (
            <p className="rounded-badge bg-soft-grey px-3 py-2 text-xs text-text-secondary">
              {t("otpUnavailable")}
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3 text-xs text-text-secondary">
                <span className="h-px flex-1 bg-border-light" />
                <span>{t("orDivider")}</span>
                <span className="h-px flex-1 bg-border-light" />
              </div>

              {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-deep-navy">
                  {t("collegeEmailLabel")}
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={`you@${lookupData.emailDomain}`}
                  autoComplete="email"
                  className="w-full rounded-badge border border-border-light bg-white px-3.5 py-2.5 text-sm outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
                />
              </label>
              <Button type="submit" variant="outline" loading={loading} className="w-full">
                {t("sendCodeBtn")}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <p className="text-xs text-text-secondary">
                {t("codeSentTo")}
                <strong>{email}</strong>
              </p>
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-deep-navy">
                  {t("codeLabel")}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-badge border border-border-light bg-white px-3.5 py-2.5 text-sm tracking-widest outline-none focus:border-electric-blue focus:ring-2 focus:ring-electric-blue/20"
                />
              </label>
              <Button type="submit" loading={loading} className="w-full">
                {t("verifyBtn")}
              </Button>
            </form>
          )}
            </>
          )}

          {error ? (
            <p role="alert" className="text-sm font-medium text-error">
              {error}
            </p>
          ) : null}

          <p className="text-center text-xs text-text-secondary">
            {t("verifyPrivacyNote")}
          </p>
          <div className="flex justify-center gap-3 text-xs text-text-secondary">
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <span>•</span>
            <Link to="/terms" className="hover:underline">Terms of Service</Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
