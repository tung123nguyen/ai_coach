"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { User } from "@supabase/supabase-js";
import { Icon } from "@/components/icon";
import { createClient } from "@/lib/supabase/client";

interface NavProps {
  current?: string;
}

type AuthState =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "user"; user: User };

export default function Nav({ current }: NavProps) {
  const links = [
    { id: "situation", label: "Tình huống", href: "/situation" },
    { id: "chat", label: "Luyện tập", href: "/chat" },
    { id: "progress", label: "Tiến độ", href: "/progress" },
  ];

  const [auth, setAuth] = useState<AuthState>({ status: "loading" });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      setAuth(
        data.user ? { status: "user", user: data.user } : { status: "guest" },
      );
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth(
        session?.user
          ? { status: "user", user: session.user }
          : { status: "guest" },
      );
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="nav-root" style={navStyles.header}>
      <div className="nav-left" style={navStyles.left}>
        <Link href="/" style={navStyles.brand}>
          <span
            style={{ fontSize: 18, fontWeight: 600, letterSpacing: "-0.02em" }}
          >
            Neuralearn
          </span>
          <span
            style={{
              height: 10,
              width: 10,
              borderRadius: 2,
              background: "var(--primary)",
              display: "inline-block",
            }}
            aria-hidden
          />
        </Link>
        <nav className="nav-links" style={navStyles.links}>
          {links.map((l) => (
            <NavLink key={l.id} href={l.href} active={current === l.id}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div style={navStyles.right}>
        {auth.status === "loading" && (
          <div style={navStyles.skeleton} aria-hidden />
        )}
        {auth.status === "guest" && (
          <>
            <DemoButton />
            <StartButton />
          </>
        )}
        {auth.status === "user" && <UserMenu user={auth.user} />}
        <button
          type="button"
          className="nav-mobile-toggle"
          aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
          style={navStyles.mobileToggle}
        >
          <Icon name={mobileOpen ? "x" : "menu"} size={18} />
        </button>
      </div>

      <nav
        className={`nav-mobile-menu${mobileOpen ? " is-open" : ""}`}
        style={navStyles.mobileMenu}
        aria-hidden={!mobileOpen}
      >
        {links.map((l) => (
          <Link
            key={l.id}
            href={l.href}
            onClick={() => setMobileOpen(false)}
            style={{
              ...navStyles.mobileLink,
              color:
                current === l.id
                  ? "var(--foreground)"
                  : "var(--muted-foreground)",
              background:
                current === l.id ? "var(--secondary)" : "transparent",
            }}
          >
            {l.label}
          </Link>
        ))}
        {auth.status === "guest" && (
          <Link
            href="/login"
            onClick={() => setMobileOpen(false)}
            style={{ ...navStyles.mobileLink, color: "var(--foreground)" }}
          >
            Request a Demo
          </Link>
        )}
      </nav>
    </header>
  );
}

function getDisplayName(user: User): string {
  const meta = (user.user_metadata ?? {}) as {
    name?: string;
    full_name?: string;
  };
  return meta.name || meta.full_name || user.email?.split("@")[0] || "bạn";
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return (trimmed[0] ?? "?").toUpperCase();
}

function UserMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = getDisplayName(user);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/");
  }

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={navStyles.userBtn}
        className="nav-user-btn"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span style={navStyles.avatar} aria-hidden>
          {getInitial(name)}
        </span>
        <span className="nav-user-name" style={{ fontWeight: 500 }}>
          {name}
        </span>
        <Icon name="chevron-down" size={14} />
      </button>

      {open && (
        <div role="menu" style={navStyles.menu}>
          <div style={navStyles.menuHeader}>
            <div
              style={{
                fontSize: 14,
                fontWeight: 500,
                color: "var(--foreground)",
              }}
            >
              {name}
            </div>
            <div
              style={{
                fontSize: 14,
                color: "var(--muted-foreground)",
                marginTop: 2,
                wordBreak: "break-all",
              }}
            >
              {user.email}
            </div>
          </div>
          <button
            role="menuitem"
            onClick={handleSignOut}
            disabled={signingOut}
            style={{ ...navStyles.menuItem, opacity: signingOut ? 0.6 : 1 }}
            className="nav-menu-item"
          >
            <Icon name="log-out" size={14} />
            {signingOut ? "Đang đăng xuất…" : "Đăng xuất"}
          </button>
        </div>
      )}
    </div>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <Link
      href={href}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...navStyles.link,
        color:
          active || hover ? "var(--foreground)" : "var(--muted-foreground)",
      }}
    >
      {children}
    </Link>
  );
}

function DemoButton() {
  const [hover, setHover] = useState(false);
  return (
    <Link
      href="/login"
      className="nav-demo-btn"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...navStyles.demoBtn,
        background: hover ? "var(--muted)" : "var(--secondary)",
      }}
    >
      Request a Demo
    </Link>
  );
}

function StartButton() {
  const [hover, setHover] = useState(false);
  return (
    <Link
      href="/signup"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...navStyles.startBtn,
        background: hover ? "var(--primary-glow)" : "var(--primary)",
      }}
    >
      Get Started
    </Link>
  );
}

const navStyles: Record<string, CSSProperties> = {
  header: {
    position: "relative",
    zIndex: 20,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "20px 48px",
  },
  left: { display: "flex", alignItems: "center", gap: 40 },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    color: "var(--foreground)",
  },
  links: { display: "flex", alignItems: "center", gap: 28 },
  link: { fontSize: 14, fontWeight: 400, transition: "color 0.2s" },
  right: { display: "flex", alignItems: "center", gap: 12 },
  demoBtn: {
    borderRadius: 6,
    border: "1px solid var(--border)",
    background: "var(--secondary)",
    padding: "8px 16px",
    fontSize: 14,
    fontWeight: 500,
    color: "var(--foreground)",
    transition: "background 0.2s",
    display: "inline-block",
  },
  startBtn: {
    borderRadius: 6,
    background: "var(--primary)",
    padding: "8px 16px",
    fontSize: 14,
    fontWeight: 500,
    color: "var(--primary-foreground)",
    transition: "background 0.2s",
    display: "inline-block",
  },
  skeleton: {
    width: 120,
    height: 36,
    borderRadius: 8,
    background: "oklch(1 0 0 / 0.04)",
    border: "1px solid var(--border)",
  },
  userBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "6px 12px 6px 6px",
    borderRadius: 999,
    border: "1px solid var(--border)",
    background: "var(--secondary)",
    color: "var(--foreground)",
    fontSize: 14,
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "background 0.15s",
  },
  avatar: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    borderRadius: 999,
    background: "var(--primary)",
    color: "var(--primary-foreground)",
    fontSize: 12,
    fontWeight: 600,
  },
  menu: {
    position: "absolute",
    top: "calc(100% + 8px)",
    right: 0,
    minWidth: 220,
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: 6,
    boxShadow: "0 12px 32px oklch(0 0 0 / 0.4)",
    zIndex: 50,
  },
  menuHeader: {
    padding: "10px 12px 12px",
    borderBottom: "1px solid var(--border)",
    marginBottom: 4,
  },
  menuItem: {
    width: "100%",
    display: "inline-flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 12px",
    background: "transparent",
    border: "none",
    color: "var(--foreground)",
    fontSize: 14,
    fontFamily: "inherit",
    borderRadius: 8,
    cursor: "pointer",
    textAlign: "left",
    transition: "background 0.15s",
  },
  mobileToggle: {
    display: "none",
    alignItems: "center",
    justifyContent: "center",
    height: 38,
    width: 38,
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--secondary)",
    color: "var(--foreground)",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  mobileMenu: {
    display: "none",
    position: "absolute",
    top: "100%",
    left: 12,
    right: 12,
    marginTop: 8,
    flexDirection: "column",
    gap: 4,
    padding: 8,
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    boxShadow: "0 16px 40px oklch(0 0 0 / 0.45)",
    zIndex: 30,
  },
  mobileLink: {
    display: "block",
    padding: "12px 14px",
    borderRadius: 10,
    fontSize: 15,
    fontWeight: 500,
    transition: "background 0.15s, color 0.15s",
  },
};
