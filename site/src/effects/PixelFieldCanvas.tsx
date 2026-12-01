import { useEffect, useRef } from "react";
import { PixelField, type FieldOptions } from "./pixel-field";

/** The halftone pixel field. Size it with CSS; it fills its own box. */
export function PixelFieldCanvas({ options, className }: { options?: Partial<FieldOptions>; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const field = new PixelField(canvas.current, options).start();
    return () => field.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
