"use client";

import { useEffect } from "react";
import { Toaster } from "sonner";

import { storageService } from "@/services/storage/storage-service";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void storageService.initializeDatabase();
  }, []);

  return (
    <>
      {children}
      <Toaster
        position="top-right"
        richColors
        toastOptions={{
          className: "!border-border !bg-panel !text-foreground",
        }}
      />
    </>
  );
}
