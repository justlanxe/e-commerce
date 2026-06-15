import React, { createContext, useContext, useCallback, useState, useEffect } from "react";
import { sileo, Toaster } from "sileo";
import "sileo/styles.css";
import type { SileoPosition } from "sileo";

export type ToastType = "success" | "error" | "info" | "warning";

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

interface ToastContextType {
  toasts: Toast[];
  addToast: (message: string, type: ToastType, duration?: number, description?: string) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const getPosition = (): SileoPosition => "top-center";

const getFill = (): string =>
  document.documentElement.classList.contains("dark") ? "#18181b" : "#ffffff";

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType, duration = 3000, description?: string) => {
      const isMobile = window.innerWidth < 1024;
      const opts = {
        id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: message,
        description: isMobile ? undefined : description,
        fill: getFill(),
        duration: duration > 0 ? duration : null,
        position: getPosition(),
      };

      switch (type) {
        case "success":
          sileo.success(opts);
          break;
        case "error":
          sileo.error(opts);
          break;
        case "warning":
          sileo.warning(opts);
          break;
        case "info":
        default:
          sileo.info(opts);
          break;
      }
    },
    [],
  );

  const removeToast = useCallback((id: string) => {
    sileo.dismiss(id);
  }, []);

  return (
    <ToastContext.Provider value={{ toasts: [], addToast, removeToast }}>
      <Toaster
        theme={isDark ? "light" : "dark"}
        offset={{
          top: "84px",
          right: "calc((100vw - min(100vw, 80rem)) / 2 + 2.5rem)",
          left: "16px",
        }}
      />
      {children}
    </ToastContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
};
