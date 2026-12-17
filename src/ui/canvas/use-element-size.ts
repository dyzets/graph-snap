import { type RefObject, useLayoutEffect, useState } from "react";
import type { Size } from "./viewport.ts";

/** The element's size in pixels, or undefined before the first measurement. */
export function useElementSize(
  ref: RefObject<Element | null>,
): Size | undefined {
  const [size, setSize] = useState<Size>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize({ width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return size;
}
