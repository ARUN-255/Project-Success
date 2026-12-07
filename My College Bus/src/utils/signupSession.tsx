import React, { createContext, useContext, useState } from "react";
import type { StudentLookupResponse } from "@/api/auth";
import type { College } from "@/api/colleges";

type SignupSessionContextType = {
  college: College | null;
  lookup: StudentLookupResponse | null;
  email: string;
  signedInName: string;
  setCollege: (college: College | null) => void;
  setLookup: (lookup: StudentLookupResponse | null) => void;
  setEmail: (email: string) => void;
  setSignedInName: (name: string) => void;
  clearLookup: () => void;
  clearAll: () => void;
};

const SignupSessionContext = createContext<SignupSessionContextType | null>(
  null
);

export function SignupSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [college, setCollege] = useState<College | null>(null);
  const [lookup, setLookup] = useState<StudentLookupResponse | null>(null);
  const [email, setEmail] = useState("");
  const [signedInName, setSignedInName] = useState("");

  const clearLookup = () => {
    setLookup(null);
    setEmail("");
  };

  const clearAll = () => {
    setCollege(null);
    setLookup(null);
    setEmail("");
  };

  return (
    <SignupSessionContext.Provider
      value={{
        college,
        lookup,
        email,
        signedInName,
        setCollege,
        setLookup,
        setEmail,
        setSignedInName,
        clearLookup,
        clearAll,
      }}
    >
      {children}
    </SignupSessionContext.Provider>
  );
}

export function useSignupSession() {
  const ctx = useContext(SignupSessionContext);
  if (!ctx) {
    throw new Error(
      "useSignupSession must be used inside SignupSessionProvider"
    );
  }
  return ctx;
}