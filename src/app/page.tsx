"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/icon";
import Nav from "@/components/layout/nav";
import Footer from "@/components/layout/footer";

function useInViewKey() {
  const ref = useRef<HTMLHeadingElement>(null);
  const [animKey, setKey] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setKey((k) => k + 1);
        });
      },
      { threshold: 0.4 },
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return { ref, animKey };
}

function Hero() {
  const { ref, animKey } = useInViewKey();
  return (
    <section
      className="hero-section"
      style={{
        position: "relative",
        overflow: "hidden",
        minHeight: "calc(100vh - 80px)",
        padding: "48px 24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: "var(--gradient-hero)",
        }}
      />
      <div style={{ position: "relative", margin: "0 auto", maxWidth: 1024 }}>
        <div
          style={{
            margin: "0 auto 28px",
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 14px",
            borderRadius: 999,
            border: "1px solid var(--border)",
            background: "oklch(0.16 0.02 260 / 0.6)",
            backdropFilter: "blur(8px)",
            fontSize: 12,
            color: "var(--muted-foreground)",
          }}
        >
          <span style={{ height: 6, width: 6, borderRadius: 999, background: "var(--primary)" }} />
          Soft Skills with AI
        </div>
        <h1
          ref={ref}
          style={{
            margin: "0 auto",
            maxWidth: 960,
            fontSize: "clamp(40px, 6vw, 76px)",
            fontWeight: 600,
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
            color: "var(--muted-foreground)",
          }}
        >
          Tương lai của học tập
          <br />
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              verticalAlign: "middle",
            }}
          >
            là
          </span>{" "}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              verticalAlign: "middle",
            }}
          >
            <Icon
              name="fingerprint"
              size={56}
              strokeWidth={1.5}
              style={{ color: "var(--primary)" }}
            />
            <span
              key={`h-${animKey}`}
              className="animate-rise-up"
              style={{ color: "var(--foreground)" }}
            >
              con người
            </span>
          </span>{" "}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              verticalAlign: "middle",
              color: "var(--foreground)",
            }}
          >
            +
          </span>{" "}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              verticalAlign: "middle",
            }}
          >
            <Icon
              name="sparkles"
              size={56}
              strokeWidth={1.5}
              style={{ color: "var(--primary)" }}
            />
            <span
              key={`a-${animKey}`}
              className="animate-slide-in-from-right"
              style={{ color: "var(--foreground)" }}
            >
              AI
            </span>
          </span>
        </h1>
        <p
          style={{
            margin: "32px auto 0",
            maxWidth: 640,
            fontSize: 18,
            color: "var(--muted-foreground)",
            lineHeight: 1.6,
          }}
        >
          Làm chủ kỹ năng giao tiếp với AI. Luyện tập tình huống thực tế
          với Coach luôn sẵn sàng, và mang kỹ năng mềm ra đời thực.
        </p>
        <div
          style={{
            marginTop: 40,
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            justifyContent: "center",
          }}
        >
          <Link
            href="/situation"
            className="glow-border hero-primary-link"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 8,
              background: "var(--primary)",
              padding: "14px 28px",
              fontSize: 14,
              fontWeight: 500,
              color: "var(--primary-foreground)",
              boxShadow: "var(--shadow-glow)",
            }}
          >
            <span>Bắt đầu luyện tập</span> <Icon name="arrow-right" size={16} />
          </Link>
          <a
            href="#curriculum"
            className="hero-secondary-link"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--secondary)",
              padding: "14px 28px",
              fontSize: 14,
              fontWeight: 500,
              color: "var(--foreground)",
            }}
          >
            Khám phá chương trình
          </a>
        </div>
      </div>
    </section>
  );
}

function FooterReveal() {
  const revealRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const node = revealRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setIsVisible(true);
      },
      {
        threshold: 0.15,
        rootMargin: "0px 0px -12% 0px",
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={revealRef} style={footerRevealWrap}>
      <div aria-hidden style={footerGap} />
      <div
        style={{
          ...footerFade,
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? "translateY(0)" : "translateY(24px)",
          pointerEvents: isVisible ? "auto" : "none",
        }}
      >
        <Footer />
      </div>
    </div>
  );
}

const mainStyle: CSSProperties = {
  minHeight: "100vh",
  background: "var(--background)",
  color: "var(--foreground)",
};

export default function LandingPage() {
  return (
    <main style={mainStyle}>
      <Nav current="home" />
      <Hero />
      <FooterReveal />
    </main>
  );
}

const footerRevealWrap: CSSProperties = {
  position: "relative",
}

const footerGap: CSSProperties = {
  height: "clamp(96px, 18vh, 220px)",
}

const footerFade: CSSProperties = {
  transition: "opacity 0.35s ease, transform 0.35s ease",
  willChange: "opacity, transform",
}

