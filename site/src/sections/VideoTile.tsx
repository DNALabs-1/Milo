import type { CSSProperties, HTMLAttributes } from "react";
import type { TileData } from "../data/content";
import { cx } from "../motion/index";

/*
 * A rounded tile: a soft glow in its own hue, a kicker, a title and a tag.
 * Takes the place of the template's video tiles — same sizes, same row, same motion.
 */
type InfoTileProps = HTMLAttributes<HTMLDivElement> & {
  tile: TileData;
  w: number;
  h: number;
  style?: CSSProperties;
};

export function InfoTile({ tile, w, h, className, style, ...rest }: InfoTileProps) {
  const small = w < 180;
  return (
    <div className={cx("tile info-tile", small && "is-small", className)} style={{ "--w": w, "--h": h, "--hue": tile.hue, ...style }} {...rest}>
      <div className="info-top">
        <span className="info-kicker">{tile.kicker}</span>
        {tile.live && <i className="info-live" aria-label="Running" />}
        {tile.free && !small && <span className="info-free">Free</span>}
      </div>
      <div className="info-main">
        <p className="info-title">{tile.title}</p>
        {tile.tag && !small && <p className="info-tag">{tile.tag}</p>}
      </div>
    </div>
  );
}
