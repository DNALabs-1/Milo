/** The board: header, the edges and nodes of the agent workflow, the panel layer, the activity log, the KPIs and the
 *  demo cursor. Rendered once; lib/engine.ts moves everything from there. */
import { useEffect, useRef } from "react";
import { AGENT_IDS, AGENTS, HEADER, KPI, PEOPLE, SCENE, SOCIAL, STORE, TRIGGER, tx, url, type PhotoKey } from "../content";
import { EDGES, NODES, edgePath, type NodeId } from "../lib/board";
import { createEngine } from "../lib/engine";
import { Icon, Status, Tile } from "./Parts";
import { Panels } from "./Panels";

const place = (id: NodeId) => ({ left: NODES[id].x, top: NODES[id].y, height: NODES[id].h });
const STACK: PhotoKey[] = ["f0", "f1", "f2", "f3"];
const STORE_THUMBS: PhotoKey[] = ["f0", "f1", "f2", "f3", "f4"];
const SOCIAL_THUMBS: PhotoKey[] = ["f4", "f3", "f5"];
/** Store and social thumbs show the drop in grade B */
const GRADE_B = "saturate(.72) contrast(.95) brightness(1.07)";

function Agent({ id }: { id: (typeof AGENT_IDS)[number] }) {
  const a = AGENTS[id];
  return (
    <div className="node" id={`n_${id}`} data-act="open" data-arg={id} style={place(id)}>
      <Tile k={a.icon} />
      <div className="nn">{a.name}</div>
      <div className="ns">{a.sub}</div>
      <div className="hl"></div>
      <div className="nf">
        <div className="pb">
          <i id={`pb_${id}`}></i>
        </div>
        <div className="cnt" id={`ct_${id}`}>0/48</div>
        <Status cls="" id={`st_${id}`} label="Working" />
      </div>
      <div className="ring" id={`rg_${id}`}></div>
    </div>
  );
}

function Thumbs({ id, photos }: { id: string; photos: PhotoKey[] }) {
  return (
    <div className="thumbs" id={id}>
      {photos.map((f) => (
        <div key={f} style={{ backgroundImage: url(f), filter: GRADE_B }}></div>
      ))}
    </div>
  );
}

function Nodes() {
  return (
    <div id="nodes">
      <div className="node" id="n_trig" style={place("trig")}>
        <Tile k="cam" />
        <div className="nn">{TRIGGER.name}</div>
        <div className="ns">{TRIGGER.sub}</div>
        <div className="stack">
          {STACK.map((f, i) => (
            <div key={f} style={{ left: i * 40, backgroundImage: url(f), transform: `rotate(${(i - 1.5) * 3}deg)` }}></div>
          ))}
          <div className="more">{TRIGGER.more}</div>
        </div>
        <div className="nf">
          <div className="cnt" style={{ flex: 1 }}>{TRIGGER.count}</div>
          <Status cls="d" label={TRIGGER.status} />
        </div>
      </div>
      {AGENT_IDS.map((id) => (
        <Agent id={id} key={id} />
      ))}
      <div className="node" id="n_store" data-act="open" data-arg="store" style={place("store")}>
        <Tile k="store" />
        <div className="nn">{STORE.name}</div>
        <div className="ns">{STORE.sub}</div>
        <Thumbs id="th_store" photos={STORE_THUMBS} />
        <div className="nf">
          <div className="cnt" style={{ flex: 1 }} id="ct_store">0 live</div>
          <Status cls="" id="st_store" label="Waiting" />
        </div>
      </div>
      <div className="node" id="n_social" style={place("social")}>
        <Tile k="soc" />
        <div className="nn">{SOCIAL.name}</div>
        <div className="ns">{SOCIAL.sub}</div>
        <Thumbs id="th_social" photos={SOCIAL_THUMBS} />
        <div className="nf">
          <div className="cnt" style={{ flex: 1 }} id="ct_social">0 scheduled</div>
          <Status cls="" id="st_social" label="Waiting" />
        </div>
      </div>
      <div className="node" id="n_ines" data-act="open" data-arg="ines" style={place("ines")}>
        <div className="av" style={{ backgroundImage: url("ines") }}>
          <b></b>
        </div>
        <div className="pn">{PEOPLE.ines.name}</div>
        <div className="pr">{PEOPLE.ines.role}</div>
        <div className="ask" id="ask">
          <Icon k="ret" />
          <span>{PEOPLE.ines.ask}</span>
          <svg className="ico" viewBox="0 0 24 24">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </div>
        <div className="ring" id="rg_ines"></div>
      </div>
      <div className="node" id="n_kai" style={place("kai")}>
        <div className="av" style={{ backgroundImage: url("kai") }}>
          <b className="away"></b>
        </div>
        <div className="pn">{PEOPLE.kai.name}</div>
        <div className="pr">{PEOPLE.kai.role}</div>
      </div>
    </div>
  );
}

export function AtelierAgents() {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    // fixed words in the panels follow the business on show
    if (SCENE !== "store") {
      const walk = document.createTreeWalker(stage.current!, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const v = n.nodeValue || ""; const w = tx(v); if (w !== v) n.nodeValue = w; }
    }
    const engine = createEngine(stage.current!, {
      rec: q.has("rec"),
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    return () => engine.dispose();
  }, []);

  return (
    <div id="stage" ref={stage}>
      <div id="grid"></div>
      <div id="hdr">
        <div id="mk">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 15V3l6 7 6-7v12" />
          </svg>
        </div>
        <div id="brand">{HEADER.brand}</div>
        <div className="sl">/</div>
        <div id="runn">{HEADER.run}</div>
        <div id="live">
          <i></i>
          <span id="livet">Running · 00:00</span>
        </div>
        <div id="hr">
          <div id="need">
            <i></i>
            {HEADER.needs}
          </div>
          <div id="meta">{HEADER.meta}</div>
          <div id="avs">
            <div style={{ backgroundImage: url("ines") }}></div>
            <div style={{ backgroundImage: url("kai") }}></div>
          </div>
          <div id="pause">
            <svg className="ico" viewBox="0 0 24 24" style={{ width: 14, height: 14 }}>
              <path d="M8 5v14M16 5v14" />
            </svg>
            {HEADER.pause}
          </div>
        </div>
      </div>
      <svg id="edges">
        {EDGES.map(([a, b, m]) => (
          <g key={a + b}>
            <path fill="none" strokeWidth="1.5" strokeDasharray={m === "ask" ? "3 5" : undefined} d={edgePath(a, b, m)} />
            {[0, 1, 2].map((j) => (
              <circle key={j} r="2.6" fill="#ededec" opacity="0" />
            ))}
          </g>
        ))}
      </svg>
      <Nodes />
      <div id="dim"></div>
      <div id="shell"></div>
      <Panels />
      <div id="log">
        <div className="lh">Activity</div>
        {/* the engine writes the newest four log lines in here */}
        <div id="rows"></div>
      </div>
      <div id="kpi">
        {KPI.map((k, i) => (
          <div className="kp" key={k.label}>
            <div className="k">{k.label}</div>
            <div className="v" id={`k${i + 1}`}>
              0<small>{k.unit}</small>
            </div>
          </div>
        ))}
      </div>
      <div id="ring"></div>
      <svg id="cur" viewBox="0 0 24 32">
        <path d="M3 2v23l6-6 4 9 4-2-4-9h8z" fill="#fff" stroke="#0a0b10" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
