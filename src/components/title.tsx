"use client";

import { useEffect, useEffectEvent, useRef, type ComponentProps } from "react";

/** True once a title has gone. The next one is then a new view, and not the page being opened. */
let moved = false;

/**
 * A view's title. When one view gives way to another without the page loading, whatever had focus is
 * gone, so focus goes to the new title: a screen reader reads it and Tab carries on from there.
 * `quiet` when something else in the view takes focus.
 */
export function Title({ quiet = false, className = "", ...rest }: ComponentProps<"h1"> & { quiet?: boolean }) {
  const title = useRef<HTMLHeadingElement>(null);
  const arrive = useEffectEvent(() => {
    if (moved && !quiet) title.current?.focus();
  });
  useEffect(() => {
    arrive();
    return () => {
      moved = true;
    };
  }, []);
  return <h1 ref={title} tabIndex={-1} className={`outline-none ${className}`} {...rest} />;
}
