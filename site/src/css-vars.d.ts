// Lets components set CSS custom properties (--i, --d, --w …) through the style prop.
import "react";

declare module "react" {
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined;
  }
}
