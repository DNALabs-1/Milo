/** Small pieces the board and the panels share: icon tiles, status pills, people, tool chips, the panel's head and side */
import type { ReactNode } from "react";
import { url, type PhotoKey, type Tool } from "../content";
import { SPARK } from "../lib/board";
import { ICON, TINT, type IconKey } from "../lib/theme";

export function Icon({ k, size }: { k: IconKey; size?: number }) {
  return (
    <svg
      className="ico"
      viewBox="0 0 24 24"
      style={size ? { width: size, height: size } : undefined}
      dangerouslySetInnerHTML={{ __html: ICON[k] }}
    />
  );
}

export function Tile({ k }: { k: IconKey }) {
  return (
    <div className="nt" style={{ background: TINT[k][0], color: TINT[k][1] }}>
      <Icon k={k} />
    </div>
  );
}

/** A status pill; cls: w working, a amber, d done */
export function Status({ cls, label, id }: { cls: string; label: string; id?: string }) {
  return (
    <div className={cls ? `stt ${cls}` : "stt"} id={id}>
      <i></i>
      <span>{label}</span>
    </div>
  );
}

export function Who({ photo, name }: { photo: PhotoKey; name: string }) {
  return (
    <span className="who">
      <i style={{ backgroundImage: url(photo) }}></i>
      {name}
    </span>
  );
}

export function Tools({ tools }: { tools: Tool[] }) {
  return (
    <div className="tools">
      {tools.map(([n, c]) => (
        <span className="tl" key={n}>
          <b style={{ background: c }}></b>
          {n}
        </span>
      ))}
    </div>
  );
}

/** The panel's head: icon, title and line, status, close button, and the two hairlines */
export function Head({ k, title, sub, status }: { k: IconKey; title: string; sub: string; status: [string, string] }) {
  return (
    <>
      <div className="ph r">
        <Tile k={k} />
        <div>
          <b>{title}</b>
          <span>{sub}</span>
        </div>
      </div>
      <div className="phs r">
        <Status cls={status[0]} label={status[1]} />
      </div>
      <div className="px r" data-act="close">
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      </div>
      <div className="sep r"></div>
      <div className="vsep r"></div>
    </>
  );
}

/** The panel's right column: key / value rows, then the pace sparkline */
export function Side({ rows, pace }: { rows: [string, ReactNode][]; pace: string }) {
  return (
    <div className="side">
      {rows.map(([k, v]) => (
        <div className="dr r" key={k}>
          <div className="k">{k}</div>
          <div className="v">{v}</div>
        </div>
      ))}
      <div className="dr r">
        <div className="k">Pace</div>
        <div className="v">
          <svg className="spk" width="168" height="36">
            <path d={`${SPARK}L168 36L0 36Z`} fill="rgba(237,237,236,.05)" />
            <path className="l" d={SPARK} fill="none" stroke="rgba(237,237,236,.7)" strokeWidth="1.5" />
          </svg>
          <small>{pace}</small>
        </div>
      </div>
    </div>
  );
}

/** A value with a quieter second line */
export const Two = ({ a, b }: { a: ReactNode; b: string }) => (
  <>
    {a}
    <small>{b}</small>
  </>
);
