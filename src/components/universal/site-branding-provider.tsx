"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

type SiteBranding = {
  siteName: string;
  logoUrl: string;
  refresh: () => Promise<void>;
};

const SiteBrandingContext = createContext<SiteBranding | null>(null);

export function SiteBrandingProvider({ children }: { children: ReactNode }) {
  const [siteName, setSiteName] = useState("Nitrous Auto");
  const [logoUrl, setLogoUrl] = useState("/logo.svg");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/site-settings", { cache: "no-store" });
      const payload: unknown = await response.json();
      if (
        !response.ok ||
        typeof payload !== "object" ||
        payload === null ||
        !("settings" in payload) ||
        typeof payload.settings !== "object" ||
        payload.settings === null
      ) {
        throw new Error("Could not load website branding.");
      }
      const settings = payload.settings;
      if (
        !("siteName" in settings) ||
        typeof settings.siteName !== "string" ||
        !("logoUrl" in settings) ||
        (typeof settings.logoUrl !== "string" && settings.logoUrl !== null)
      ) {
        throw new Error("The website branding response is invalid.");
      }
      setSiteName(settings.siteName);
      setLogoUrl(settings.logoUrl || "/logo.svg");
    } catch (error) {
      console.error("Could not refresh website branding", error);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.title = siteName;
  }, [siteName]);

  return (
    <SiteBrandingContext.Provider value={{ siteName, logoUrl, refresh }}>
      {children}
    </SiteBrandingContext.Provider>
  );
}

export function useSiteBranding() {
  const context = useContext(SiteBrandingContext);
  if (!context) {
    throw new Error(
      "useSiteBranding must be used within a SiteBrandingProvider",
    );
  }
  return context;
}
