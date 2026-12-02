"use client";

import React, { useMemo } from "react";
import DOMPurify from "dompurify";

interface SanitizedHtmlProps {
  html: string;
  className?: string;
}

export default function SanitizedHtml({ html, className }: SanitizedHtmlProps) {
  const cleanHtml = useMemo(() => {
    if (!html) return "";
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ["target", "rel"],
    });
  }, [html]);

  return (
    <div
      className={
        className ||
        "ad-html-content text-sm leading-relaxed text-slate-800 dark:text-slate-100"
      }
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  );
}
