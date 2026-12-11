"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { animate, stagger } from "animejs";

export function MotionScene() {
  const progress = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heroLines = document.querySelectorAll(".hero-line > span");
    if (!reduced && heroLines.length) {
      animate(heroLines, { opacity: [0, 1], y: [90, 0], duration: 900, delay: stagger(90), ease: "out(4)" });
      animate(".hero-copy, .hero-actions, .hero-stat", { opacity: [0, 1], y: [24, 0], duration: 700, delay: stagger(60, { start: 420 }), ease: "out(3)" });
    } else {
      document.querySelectorAll<HTMLElement>(".hero-line > span, .hero-copy, .hero-actions, .hero-stat").forEach((element) => { element.style.opacity = "1"; });
    }
    const observed = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || observed.has(entry.target)) continue;
        observed.add(entry.target);
        if (reduced) (entry.target as HTMLElement).style.opacity = "1";
        else animate(entry.target, { opacity: [0, 1], y: [38, 0], clipPath: ["inset(0 0 20% 0)", "inset(0 0 0% 0)"], duration: 720, ease: "out(3)" });
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.08, rootMargin: "0px 0px -5% 0px" });
    document.querySelectorAll("[data-reveal]").forEach((element) => observer.observe(element));
    let ticking = false;
    const update = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, window.scrollY / max);
      if (progress.current) progress.current.style.transform = `scaleX(${ratio})`;
      const hero = document.querySelector<HTMLElement>(".hero-head");
      if (hero && !reduced) {
        const p = Math.min(1, window.scrollY / Math.max(500, window.innerHeight));
        hero.style.transform = `translate3d(0,${-p * 72}px,0) scale(${1 - p * 0.055})`;
        hero.style.opacity = String(1 - p * 0.65);
      }
      if (!reduced) document.querySelectorAll<HTMLElement>("[data-converge]").forEach((card) => {
        const index = Number(card.dataset.converge ?? 0);
        const rect = card.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / (window.innerHeight * .72)));
        const direction = index - 1;
        card.style.transform = `translate3d(${direction * (1 - p) * 110}px,${(1 - p) * 65}px,0) rotate(${direction * (1 - p) * 4}deg) scale(${.9 + p * .1})`;
        card.style.opacity = String(.25 + p * .75);
      });
      ticking = false;
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, [pathname]);
  return <div ref={progress} className="scroll-progress" style={{ transform: "scaleX(0)" }} />;
}
