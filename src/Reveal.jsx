import React, { useEffect, useRef, useState } from "react";

// Reveal on scroll suave: o conteúdo nasce visível no HTML pré-renderizado
// (sem JS, nada some) e só ganha a classe `.reveal` depois da hidratação,
// quando o IntersectionObserver passa a controlar a entrada. Quem está
// abaixo da dobra aparece ao rolar; quem já está visível, aparece de imediato.
// `delay` (ms) vira transition-delay, para escalonar cards. Com
// prefers-reduced-motion ou sem IntersectionObserver, tudo fica visível.
export function Reveal({ children, className = "", as: Tag = "div", delay = 0, ...rest }) {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setMounted(true);
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setVisible(true);
      return undefined;
    }
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const revealClass = mounted ? `reveal${visible ? " is-visible" : ""}` : "";
  return (
    <Tag
      ref={ref}
      className={[revealClass, className].filter(Boolean).join(" ")}
      {...rest}
      {...(delay ? { style: { transitionDelay: `${delay}ms` } } : {})}
    >
      {children}
    </Tag>
  );
}
