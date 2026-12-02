"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { HubConnection, HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { API_URL, ApiError, STATIC_MODE, api, getToken, post, setToken } from "./api";
import type { NotificationItem, User } from "./types";

interface Toast { id: number; title: string; body?: string; tone: "info" | "success" | "error" }

interface SessionValue {
  user: User | null;
  loading: boolean;
  login: (employeeNo: string) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  notifications: NotificationItem[];
  unread: number;
  reloadNotifications: () => Promise<void>;
  markAllRead: () => Promise<void>;
  /** Increments whenever a realtime event arrives — pages can depend on it to refetch. */
  pulse: number;
  toast: (title: string, body?: string, tone?: Toast["tone"]) => void;
  toasts: Toast[];
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const hub = useRef<HubConnection | null>(null);

  const toast = useCallback((title: string, body?: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, title, body, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const reloadNotifications = useCallback(async () => {
    const res = await api<{ unread: number; items: NotificationItem[] }>("notifications");
    setNotifications(res.items);
    setUnread(res.unread);
  }, []);

  const refreshUser = useCallback(async () => {
    try { setUser(await api<User>("auth/me")); }
    catch (e) { if (e instanceof ApiError && e.status === 401) setUser(null); }
  }, []);

  useEffect(() => {
    if (!getToken()) { setLoading(false); return; }
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  // Realtime: SignalR over WebSocket
  useEffect(() => {
    if (!user) return;
    reloadNotifications().catch(() => {});
    if (STATIC_MODE) return; // çevrimdışı sürümde canlı bağlantı yok
    const conn = new HubConnectionBuilder()
      .withUrl(`${API_URL}/hubs/notifications`, { accessTokenFactory: () => getToken() ?? "" })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
    conn.on("notification", (n: NotificationItem) => {
      setNotifications((list) => [n, ...list].slice(0, 30));
      setUnread((u) => u + 1);
      setPulse((p) => p + 1);
      toast(n.title, n.body, n.type === "critical" ? "error" : "info");
      refreshUser();
    });
    conn.on("feed", () => setPulse((p) => p + 1));
    conn.start().catch(() => { /* backend offline: polling-free degrade */ });
    hub.current = conn;
    return () => { conn.stop(); hub.current = null; };
  }, [user?.id, reloadNotifications, refreshUser, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (employeeNo: string) => {
    const res = await post<{ token: string; user: User }>("auth/login", { employeeNo, password: "demo" });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => { setToken(null); setUser(null); setNotifications([]); setUnread(0); }, []);

  const markAllRead = useCallback(async () => {
    await post("notifications/read-all");
    setUnread(0);
    setNotifications((l) => l.map((n) => ({ ...n, read: true })));
  }, []);

  return (
    <SessionContext.Provider value={{ user, loading, login, logout, refreshUser, notifications, unread, reloadNotifications, markAllRead, pulse, toast, toasts }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside provider");
  return ctx;
}

/** Fetch helper bound to the session's realtime pulse. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const { pulse, user } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) { setData(null); setLoading(false); return; }
    try { setData(await api<T>(path)); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Hata"); }
    finally { setLoading(false); }
  }, [path]);
  // Refetch when the path, a realtime event, or the signed-in user (role switch) changes.
  useEffect(() => { reload(); }, [reload, pulse, user?.id, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, loading, reload, setData };
}
