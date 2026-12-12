"use client";

import { CircleAlert, Check, Clock, Trash2, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { NotificationStack, type Notice } from "@/components/notification-stack";
import { useIsDark } from "@/components/shared/use-is-dark";

type NoticeKind = "success" | "deleted" | "queued" | "error";

const ICONS: Record<NoticeKind, LucideIcon> = { success: Check, deleted: Trash2, queued: Clock, error: CircleAlert };

interface NotifyInput {
  title: string;
  message: string;
  kind?: NoticeKind;
}

const NoticesContext = createContext<(input: NotifyInput) => void>(() => {});

/** Push an in-app notification, e.g. notify({ title: "Prompt saved", message: "…" }). */
export function useNotify() {
  return useContext(NoticesContext);
}

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

function useStackWidth() {
  return useSyncExternalStore(
    subscribeResize,
    () => Math.min(360, window.innerWidth - 32),
    () => 360,
  );
}

export function NoticesProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Notice[]>([]);
  const dark = useIsDark();
  const width = useStackWidth();

  const notify = useCallback(({ title, message, kind = "success" }: NotifyInput) => {
    const Icon = ICONS[kind];
    const notice: Notice = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      app: "AI Visibility Radar",
      title,
      message,
      at: Date.now(),
      unread: true,
      icon: <Icon className="size-[18px]" strokeWidth={2} />,
    };
    setItems((list) => [notice, ...list].slice(0, 8));
  }, []);

  const value = useMemo(() => notify, [notify]);

  return (
    <NoticesContext.Provider value={value}>
      {children}
      {items.length > 0 ? (
        <div className="fixed bottom-4 right-4 z-50" role="region" aria-label="Notifications">
          <NotificationStack
            items={items}
            width={width}
            theme={dark ? "dark" : "light"}
            onDismiss={(id) => setItems((list) => list.filter((n) => n.id !== id))}
            onClear={() => setItems([])}
            onExpand={() => setItems((list) => list.map((n) => ({ ...n, unread: false })))}
          />
        </div>
      ) : null}
    </NoticesContext.Provider>
  );
}
