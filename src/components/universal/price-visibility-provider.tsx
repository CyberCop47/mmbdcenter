"use client";

import { createContext, useContext, useEffect, useState } from "react";

type PriceVisibilityContextValue = {
  pricesVisible: boolean;
  togglePrices: () => void;
};

const PriceVisibilityContext =
  createContext<PriceVisibilityContextValue | null>(null);
const STORAGE_KEY = "caralog-prices-visible";

export function PriceVisibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [pricesVisible, setPricesVisible] = useState(true);

  useEffect(() => {
    setPricesVisible(window.localStorage.getItem(STORAGE_KEY) !== "false");
  }, []);

  function togglePrices() {
    setPricesVisible((visible) => {
      window.localStorage.setItem(STORAGE_KEY, String(!visible));
      return !visible;
    });
  }

  return (
    <PriceVisibilityContext.Provider value={{ pricesVisible, togglePrices }}>
      {children}
    </PriceVisibilityContext.Provider>
  );
}

export function usePriceVisibility() {
  const value = useContext(PriceVisibilityContext);
  if (!value) {
    throw new Error(
      "usePriceVisibility must be used within PriceVisibilityProvider",
    );
  }
  return value;
}
