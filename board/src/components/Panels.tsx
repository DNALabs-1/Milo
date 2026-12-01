/** The five panels an agent opens into: Curator, the grade ask, Retoucher, Copywriter (also Translator) and Publisher
 *  (also Storefront). Every element with the class "r" rises in, in DOM order. */
import { ADJUST, GRADE_DE, GRADE_NAMES, GRADES, LOOKS, PRODUCT, QUEUE, QUEUE_STEPS, RAW, TOOLS, url, type PhotoKey } from "../content";
import { PANEL_H, type PanelType } from "../lib/board";
import { Head, Side, Tools, Two, Who } from "./Parts";

const Panel = ({ type, children }: { type: PanelType; children: React.ReactNode }) => (
  <div className="pc" id={`pc_${type}`} style={{ height: PANEL_H[type] }}>
    {children}
  </div>
);

function Curator() {
  return (
    <Panel type="cur">
      <Head k="cur" title="Photo picker" sub="Picks hero shots · run 12" status={["w", "Working"]} />
      <div className="main">
        <div className="mh r">
          Top picks from 48 looks <em>· light, pose and fit</em>
        </div>
        <div className="cg">
          {LOOKS.map((f, i) => (
            <div className="cc r" id={`cc${i}`} key={f} style={{ backgroundImage: url(f) }}>
              <div className="dk" id={`cdk${i}`}></div>
              <div className="sc" id={`cs${i}`}>0.0</div>
              <div className="sb">
                <i id={`cb${i}`}></i>
              </div>
              <div className="bd" id={`cbd${i}`}>{i === 0 ? "HERO" : "PICK"}</div>
              <div className="rg" id={`crg${i}`}></div>
            </div>
          ))}
        </div>
        <div className="btns r">
          <div className="note" id="curnote">Scoring looks…</div>
          <div className="bg">Re-run</div>
          <div className="bp" style={{ minWidth: 120 }}>
            <span>Open picks</span>
          </div>
        </div>
      </div>
      <Side
        pace="3.0 looks / min"
        rows={[
          ["Owner", <Who key="Owner" photo="ines" name="Ines Varga" />],
          ["Now", <Two key="Now" a={<span id="curnow">Scoring look 21</span>} b="12 of 48 picked" />],
          ["Rules", <Two key="Rules" a="Full look visible" b="No harsh shadows · face in frame" />],
          ["Uses", <Tools key="Uses" tools={TOOLS.cur} />],
        ]}
      />
    </Panel>
  );
}

const GRADE_LOOKS: PhotoKey[] = ["f3", "f1", "f4", "f2"];
const PREVIEW_LOOKS: PhotoKey[] = ["f0", "f5", "f2", "f3", "f1", "f4"];

function Grade() {
  return (
    <Panel type="grade">
      <Head k="ok" title="Photo editor asks Ines" sub="Needs review · 2 s ago" status={["a", "Waiting"]} />
      <div className="main">
        <div className="mh r">
          Pick the grade for the drop. <em>All 48 follow it.</em>
        </div>
        <div className="opts">
          {GRADE_NAMES.map((n, i) => (
            <div className="op r" id={`op${i}`} key={n} data-act="pick" data-arg={i}>
              <div className="og" style={{ filter: GRADES[i] }}>
                {GRADE_LOOKS.map((f) => (
                  <div key={f} style={{ backgroundImage: url(f) }}></div>
                ))}
              </div>
              <div className="ring2"></div>
              <div className="chk">
                <svg width="12" height="12" viewBox="0 0 12 12">
                  <path d="M2.5 6.2l2.3 2.3L9.5 3.6" stroke="#111" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="ol">
                {n}
                <span>{`${"ABC"[i]} · ΔE ${GRADE_DE[i]}`}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="prev r">
          <div className="cap" id="prevcap">Preview · grade A on six more looks</div>
          <div className="strip">
            {PREVIEW_LOOKS.map((f) => (
              <div className="sp" key={f}>
                {GRADES.map((g, j) => (
                  <div key={j} className={`gl${j}`} style={{ backgroundImage: url(f), filter: g }}></div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="btns r">
          <div className="note">Applies to 48 looks · about 2 min</div>
          <div className="bg">Try again</div>
          <div className="bp" id="apv" data-act="approve">
            <span id="apv0">Approve A</span>
            <span id="apv1">✓ Approved</span>
          </div>
        </div>
      </div>
      <Side
        pace="Paused · 4 s"
        rows={[
          ["Agent", <Two key="Agent" a="Photo editor" b="Colour & skin · grade v3" />],
          ["Owner", <Who key="Owner" photo="ines" name="Ines Varga" />],
          ["Paused", <Two key="Paused" a="Look 24 of 48" b="48 looks wait for this" />],
          ["Brief", <Two key="Brief" a="Spring, sunlit, honest skin" b="Moodboard “Field notes”" />],
          ["Uses", <Tools key="Uses" tools={TOOLS.ret} />],
        ]}
      />
    </Panel>
  );
}

function Retoucher() {
  return (
    <Panel type="ret">
      <Head k="ret" title="Photo editor" sub="Look 32 of 48 · grade B" status={["w", "Working"]} />
      <div className="main">
        <div className="mh r">
          Before and after <em>· drag to compare</em>
        </div>
        <div id="cmp" className="r" data-act="drag">
          <div className="im" style={{ backgroundImage: url("hero"), filter: RAW }}></div>
          <div className="im" id="cmpA" style={{ backgroundImage: url("hero"), filter: GRADES[1] }}></div>
          <div className="lbl" style={{ left: 12 }}>Raw</div>
          <div className="lbl" style={{ right: 12 }}>Grade B</div>
          <div id="knob">
            <b>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#111" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 4L2 8l4 4M10 4l4 4-4 4" />
              </svg>
            </b>
          </div>
        </div>
        <div className="adj">
          {ADJUST.map(([k, v, w], i) => (
            <div className="aj r" key={k}>
              <div className="k">{k}</div>
              <div className="v">
                {v}
                <i>
                  <b id={`aj${i}`} data-w={w}></b>
                </i>
              </div>
            </div>
          ))}
        </div>
      </div>
      <Side
        pace="4.4 looks / min"
        rows={[
          ["Owner", <Who key="Owner" photo="ines" name="Ines Varga" />],
          ["Now", <Two key="Now" a="Grading look 32" b="Grade B approved by Ines" />],
          ["Checks", <Two key="Checks" a="Skin tone kept" b="Dust and lint removed" />],
          ["Uses", <Tools key="Uses" tools={TOOLS.ret} />],
        ]}
      />
    </Panel>
  );
}

function Copywriter() {
  return (
    <Panel type="copy">
      <Head k="copy" title="Writer" sub="Look 12 of 48 · writing" status={["w", "Working"]} />
      <div className="main">
        <div id="cimg" className="r" style={{ backgroundImage: url("f1") }}></div>
        <div id="ctx" className="r">
          <h3>{PRODUCT.title}</h3>
          <div className="pr2">{PRODUCT.line}</div>
          {/* the text types in; the caret shows until it's done */}
          <div id="typed">
            <span></span>
            <i></i>
          </div>
          <div className="tags">
            {PRODUCT.tags.map((t) => (
              <div className="tag" key={t}>{t}</div>
            ))}
          </div>
        </div>
        <div className="loc r">
          {PRODUCT.langs.map(([l, s], i) => (
            <div className="lc" id={`lc${i}`} key={l}>
              <b>
                <i></i>
                {l}
              </b>
              <span>{s}</span>
            </div>
          ))}
        </div>
        <div className="btns r">
          <div className="note" id="gen">Writing…</div>
          <div className="bg">Rewrite</div>
          <div className="bp" style={{ minWidth: 120 }}>
            <span>Open in editor</span>
          </div>
        </div>
      </div>
      <Side
        pace="2.6 looks / min"
        rows={[
          ["Owner", <Who key="Owner" photo="kai" name="Kai Moreno" />],
          ["Now", <Two key="Now" a={<span id="cpnow">Writing look 12</span>} b="Next: look 13 · Silk slip" />],
          ["Voice", <Two key="Voice" a="Quiet, tactile, no hype" b="Max 60 words · no emojis" />],
          ["Hands off", "Translator · 4 languages"],
          ["Uses", <Tools key="Uses" tools={TOOLS.copy} />],
        ]}
      />
    </Panel>
  );
}

function Publisher() {
  return (
    <Panel type="pub">
      <Head k="pub" title="Publisher" sub="Storefront + lookbook" status={["w", "Publishing"]} />
      <div className="main">
        <div className="mh r">
          Publishing queue <em>· 6 at a time</em>
        </div>
        {QUEUE.map(([f, name, price, more], i) => (
          <div className="q r" key={name} style={{ top: 48 + i * 58 }}>
            <div className="qt" style={{ backgroundImage: url(f), filter: GRADES[1] }}></div>
            <div className="qn">
              {name}
              <small>{`${price} · ${more}`}</small>
            </div>
            <div className="steps">
              {QUEUE_STEPS.map((s, k) => (
                <div className="stp" id={`qs${i}_${k}`} key={s}>
                  <i></i>
                  <span>{s}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Side
        pace="6 looks / min"
        rows={[
          ["Owner", <Who key="Owner" photo="kai" name="Kai Moreno" />],
          ["Now", <Two key="Now" a={<span id="pbnow">Publishing look 31</span>} b="Waits for grade + copy" />],
          ["Rules", <Two key="Rules" a="Auto-publish under €500" b="Kai approves the rest" />],
          ["Uses", <Tools key="Uses" tools={TOOLS.pub} />],
        ]}
      />
    </Panel>
  );
}

export function Panels() {
  return (
    <div id="pcs">
      <Curator />
      <Grade />
      <Retoucher />
      <Copywriter />
      <Publisher />
    </div>
  );
}
