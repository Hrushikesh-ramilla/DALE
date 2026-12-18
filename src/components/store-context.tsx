"use client";

import { createContext, useContext } from "react";
import type { Product } from "@/domain/catalog";
import type { snapshot } from "@/server/service";

export type StoreSession = Awaited<ReturnType<typeof snapshot>>;

export interface StoreContextType {
  session: StoreSession | null;
  isBuyer: boolean;
  restoring: boolean;
  busy: boolean;
  choose: (product: Product, groupId?: string) => Promise<void>;
  startShopping: () => void;
  openIdentify: () => void;
  setNotice: (msg: string) => void;
  setError: (msg: string) => void;
  model: string;
  setModel: (m: string) => void;
  budget: string;
  setBudget: (b: string) => void;
}

export const StoreContext = createContext<StoreContextType | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used within a Storefront provider");
  }
  return ctx;
}
