import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * The signature scene: a maize plant above a soil line whose root system is drawn
 * by real scroll progress. Nothing here autoplays — the stroke offsets are a pure
 * function of the scroll position inside the tall wrapper. With reduced motion
 * requested, the scene renders fully grown and the wrapper collapses to one screen.
 */

interface StrokeDef {
  d: string;
  /** Root-progress window (0..1) across which this stroke draws. */
  a: number;
  b: number;
  w: number;
  opacity?: number;
  className?: string;
}

const STROKES: StrokeDef[] = [
  // Taproot — the spine of the system
  {
    d: 'M280 432 C 275 476 291 506 283 550 C 275 598 292 634 285 688 C 280 722 291 748 288 786',
    a: 0,
    b: 0.55,
    w: 4.4,
  },
  // Upper laterals
  { d: 'M284 466 C 320 474 348 494 372 520', a: 0.1, b: 0.42, w: 2.7 },
  { d: 'M338 492 C 348 512 352 534 349 558', a: 0.24, b: 0.5, w: 1.9 },
  { d: 'M364 512 C 384 530 392 552 390 574', a: 0.3, b: 0.56, w: 1.6 },
  { d: 'M279 498 C 246 506 222 526 200 552', a: 0.14, b: 0.46, w: 2.7 },
  { d: 'M236 522 C 226 544 224 566 228 590', a: 0.28, b: 0.54, w: 1.9 },
  { d: 'M210 540 C 190 556 180 576 178 598', a: 0.34, b: 0.6, w: 1.6 },
  // Middle laterals
  { d: 'M283 548 C 316 560 340 584 352 612', a: 0.26, b: 0.6, w: 2.5 },
  { d: 'M328 578 C 336 602 336 628 330 652', a: 0.4, b: 0.66, w: 1.8 },
  { d: 'M348 600 C 366 618 376 640 374 662', a: 0.46, b: 0.72, w: 1.5 },
  { d: 'M278 590 C 250 602 230 628 218 654', a: 0.34, b: 0.68, w: 2.5 },
  { d: 'M244 620 C 240 644 244 668 252 690', a: 0.46, b: 0.72, w: 1.8 },
  { d: 'M226 646 C 208 662 200 682 200 702', a: 0.52, b: 0.78, w: 1.5 },
  // Lower laterals
  { d: 'M283 642 C 306 656 320 680 324 706', a: 0.46, b: 0.78, w: 2.2 },
  { d: 'M314 674 C 322 696 326 716 322 736', a: 0.56, b: 0.82, w: 1.6 },
  { d: 'M281 700 C 262 712 250 732 244 754', a: 0.56, b: 0.86, w: 2.2 },
  { d: 'M252 728 C 248 748 250 768 256 784', a: 0.64, b: 0.9, w: 1.5 },
  // Deep anchors
  { d: 'M287 760 C 280 786 272 802 262 814', a: 0.62, b: 0.92, w: 1.7 },
  { d: 'M288 784 C 296 800 306 812 316 820', a: 0.68, b: 0.98, w: 1.5 },
];

const HAIRS: Array<[number, number, number, number]> = [
  [320, 486, 331, 478],
  [336, 496, 348, 500],
  [356, 510, 362, 522],
  [300, 520, 308, 510],
  [255, 512, 246, 504],
  [230, 530, 218, 528],
  [212, 548, 200, 546],
  [310, 566, 320, 560],
  [334, 590, 346, 590],
  [296, 600, 290, 612],
  [262, 612, 252, 606],
  [240, 636, 228, 634],
  [308, 664, 318, 658],
  [270, 700, 262, 692],
  [256, 724, 246, 722],
  [296, 712, 304, 706],
  [284, 752, 275, 762],
  [300, 772, 310, 776],
  [280, 600, 272, 614],
  [318, 638, 330, 646],
];

interface LeafDef {
  x: number;
  y: number;
  side: 'left' | 'right';
  rot: number;
  size: number;
  a: number;
  b: number;
}

const LEAVES: LeafDef[] = [
  { x: 281, y: 396, side: 'left', rot: 14, size: 1.0, a: 0.2, b: 0.62 },
  { x: 281, y: 362, side: 'right', rot: -10, size: 0.98, a: 0.34, b: 0.76 },
  { x: 282, y: 322, side: 'left', rot: 8, size: 0.88, a: 0.48, b: 0.9 },
  { x: 283, y: 286, side: 'right', rot: -8, size: 0.76, a: 0.6, b: 1 },
  { x: 284, y: 250, side: 'left', rot: 2, size: 0.6, a: 0.72, b: 1 },
];

const LEAF_PATH =
  'M0 0 C -22 3 -58 -4 -86 -36 C -52 -47 -18 -33 0 0 Z';
const LEAF_MIDRIB = 'M0 0 C -26 -9 -58 -21 -84 -35';

const CAPTIONS = [
  {
    index: '01',
    kicker: 'Above the soil',
    tag: 'Observed',
    title: 'What the field can show you',
    body:
      'A farmer walks the plot and records the crop stage, the visible symptoms, the standing water, and whether a soil test exists. That is a report — not yet a conclusion.',
    from: 0,
    to: 0.32,
  },
  {
    index: '02',
    kicker: 'At the soil line',
    tag: 'Missing',
    title: 'What the record does not contain',
    body:
      'No soil lab report. No measured drainage. No tissue analysis. VYORA keeps the gaps visible, because the gaps decide how much any answer is worth.',
    from: 0.32,
    to: 0.64,
  },
  {
    index: '03',
    kicker: 'Beneath the surface',
    tag: 'Inferred',
    title: 'What the evidence can support',
    body:
      'Plausible causes are named as inferred, ranked for investigation, and left open. The roots below the soil line are a model of what must still be checked — not a picture of what is there.',
    from: 0.64,
    to: 1.01,
  },
];

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const easeOut = (n: number) => 1 - Math.pow(1 - n, 2.2);
const window01 = (p: number, a: number, b: number) => clamp01((p - a) / Math.max(0.0001, b - a));

export const GrowingRoot: React.FC = () => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [narrow, setNarrow] = useState(false);

  const measure = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const total = el.offsetHeight - window.innerHeight;
    if (total <= 4) {
      setProgress(1);
      return;
    }
    const rect = el.getBoundingClientRect();
    setProgress(clamp01(-rect.top / total));
  }, []);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const widthQuery = window.matchMedia('(max-width: 780px)');
    const sync = () => {
      setReduced(motionQuery.matches);
      setNarrow(widthQuery.matches);
    };
    sync();
    motionQuery.addEventListener('change', sync);
    widthQuery.addEventListener('change', sync);
    return () => {
      motionQuery.removeEventListener('change', sync);
      widthQuery.removeEventListener('change', sync);
    };
  }, []);

  // The illustration is scroll-linked, not autoplayed. Coalesce layout reads to one
  // animation frame while the hero is visible; stop scheduling work once it leaves view.
  useEffect(() => {
    if (reduced) {
      setProgress(1);
      return;
    }
    let raf = 0;
    let last = -1;
    let visible = false;
    const update = () => {
      const el = wrapRef.current;
      if (!el) return;
      const total = el.offsetHeight - window.innerHeight;
      const rect = el.getBoundingClientRect();
      const next = total <= 4 ? 1 : clamp01(-rect.top / total);
      if (Math.abs(next - last) > 0.0015) {
        last = next;
        setProgress(next);
      }
    };
    const schedule = () => {
      if (!visible || raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        update();
      });
    };
    const onVisibility = (entries: IntersectionObserverEntry[]) => {
      const entry = entries[entries.length - 1];
      visible = entry?.isIntersecting ?? false;
      if (visible) schedule();
      else if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const el = wrapRef.current;
    const observer = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(onVisibility);
    visible = observer === null;
    if (el) observer?.observe(el);
    measure();
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [measure, reduced]);

  // The plant is already a short shoot at rest; the roots start from nothing.
  const plant = 0.14 + 0.86 * easeOut(window01(progress, 0, 0.44));
  const roots = easeOut(window01(progress, 0.1, 1));

  const activeCaption = useMemo(() => {
    if (reduced) return CAPTIONS.length - 1;
    const found = CAPTIONS.findIndex((c) => progress >= c.from && progress < c.to);
    return found === -1 ? CAPTIONS.length - 1 : found;
  }, [progress, reduced]);

  const depthCm = Math.round(clamp01((roots - 0.0) / 1) * 92);
  const viewBox = narrow ? '136 0 408 860' : '0 0 560 860';

  return (
    <section
      ref={wrapRef}
      className={`vy-hero${reduced ? ' is-reduced' : ''}${narrow ? ' is-narrow' : ''}`}
      aria-labelledby="vy-hero-title"
    >
      <div className="vy-hero-stage">
        <div className="vy-hero-copy">
          <p className="vy-eyebrow">
            <span className="vy-eyebrow-dot" aria-hidden="true" />
            Agricultural intelligence · Bihar maize
          </p>
          <h1 id="vy-hero-title" className="vy-hero-title">
            Intelligence
            <br />
            <em>beneath</em> the surface.
          </h1>
          <p className="vy-hero-lede">
            VYORA investigates agricultural evidence instead of pretending to know what it cannot
            observe. A plant tells you something. It does not tell you everything.
          </p>
          <div className="vy-hero-cta-row">
            <ScrollToDemo />
            <ScrollCue reduced={reduced} />
          </div>
        </div>

        <div className="vy-hero-scene" aria-hidden={false}>
          <svg
            className="vy-scene-svg"
            viewBox={viewBox}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-labelledby="vy-scene-title vy-scene-desc"
          >
            <title id="vy-scene-title">
              A maize plant above a soil line, its root system drawn deeper as the page is scrolled
            </title>
            <desc id="vy-scene-desc">
              Illustrative diagram. Above the soil the stem and five leaves emerge; below the soil
              the taproot and lateral roots extend downward. The drawing is a model of the field
              investigation, not a measurement of any real field.
            </desc>

            <defs>
              <linearGradient id="soilFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#17372B" />
                <stop offset="45%" stopColor="#102A21" />
                <stop offset="100%" stopColor="#081712" />
              </linearGradient>
              <linearGradient id="soilLip" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3F5C45" stopOpacity="0" />
                <stop offset="30%" stopColor="#4E6B4F" stopOpacity="0.9" />
                <stop offset="70%" stopColor="#4E6B4F" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#3F5C45" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#E7C57E" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#E7C57E" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Above-ground atmosphere */}
            <circle cx="284" cy="232" r="150" fill="url(#sunGlow)" opacity={0.55 * plant} />

            {/* Soil body */}
            <rect x="0" y="432" width="560" height="428" fill="url(#soilFill)" />
            {[520, 612, 706, 800].map((y, i) => (
              <line
                key={y}
                x1="0"
                x2="560"
                y1={y}
                y2={y + (i % 2 === 0 ? 6 : -4)}
                stroke="#E9E2CE"
                strokeOpacity={0.06}
                strokeWidth="1"
              />
            ))}

            {/* Depth ticks in the soil margin */}
            <g className="vy-scene-depth-ticks" opacity={0.5}>
              {[
                { y: 530, label: '30 cm' },
                { y: 640, label: '60 cm' },
                { y: 760, label: '90 cm' },
              ].map((t) => (
                <g key={t.label}>
                  <line x1="440" x2="452" y1={t.y} y2={t.y} stroke="#E9E2CE" strokeOpacity="0.4" strokeWidth="1" />
                  <text x="458" y={t.y + 3.5} fontSize="11" fill="#E9E2CE" fillOpacity="0.5" letterSpacing="0.06em">
                    {t.label}
                  </text>
                </g>
              ))}
            </g>

            {/* Soil line */}
            <path
              d="M0 432 C 90 428 180 436 280 432 C 380 428 470 436 560 431"
              fill="none"
              stroke="url(#soilLip)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Root hairs — appear late, thin and quiet */}
            <g stroke="#D9B98A" strokeLinecap="round" fill="none">
              {HAIRS.map(([x1, y1, x2, y2], i) => {
                const a = 0.58 + (i % 7) * 0.035;
                const t = window01(roots, a, a + 0.14);
                return (
                  <line
                    key={`${x1}-${y1}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    strokeWidth="1.15"
                    strokeOpacity={0.55 * t}
                  />
                );
              })}
            </g>

            {/* Root system */}
            <g stroke="#E0BE8C" strokeLinecap="round" fill="none">
              {STROKES.map((s, i) => {
                const t = window01(roots, s.a, s.b);
                const drawn = s.className === 'taproot' ? smooth(t) : t;
                return (
                  <path
                    key={i}
                    d={s.d}
                    pathLength={1}
                    strokeWidth={s.w}
                    strokeOpacity={s.opacity ?? 0.94}
                    strokeDasharray="1"
                    strokeDashoffset={1 - drawn}
                    style={{ opacity: drawn > 0.001 ? 1 : 0 }}
                  />
                );
              })}
            </g>

            {/* Stem */}
            <path
              d="M280 432 C 277 404 285 386 281 358 C 277 330 287 310 283 284 C 280 264 287 246 284 214"
              fill="none"
              stroke="#2C4634"
              strokeWidth="4.6"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - easeOut(window01(plant, 0, 0.5))}
            />

            {/* Leaves */}
            {LEAVES.map((leaf, i) => {
              const t = easeOut(window01(plant, leaf.a, leaf.b));
              const scale = (0.55 + 0.45 * t) * leaf.size;
              const mirror = leaf.side === 'right' ? -1 : 1;
              return (
                <g
                  key={i}
                  transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.rot}) scale(${mirror * scale} ${scale})`}
                  style={{ opacity: t }}
                >
                  <path d={LEAF_PATH} fill="#37583F" opacity="0.96" />
                  <path d={LEAF_PATH} fill="none" stroke="#7C9C74" strokeOpacity="0.5" strokeWidth="1" transform="scale(0.94)" />
                  <path d={LEAF_MIDRIB} fill="none" stroke="#A9C295" strokeOpacity="0.6" strokeWidth="1.6" strokeLinecap="round" />
                </g>
              );
            })}

            {/* Tassel */}
            <g
              transform="translate(284 214)"
              stroke="#8E9E6B"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              opacity={easeOut(window01(plant, 0.78, 1))}
            >
              <path d="M0 0 C -6 -18 -18 -34 -30 -46" />
              <path d="M0 0 C -3 -20 -8 -38 -12 -56" />
              <path d="M0 0 C 1 -22 3 -42 4 -62" />
              <path d="M0 0 C 5 -20 14 -36 24 -48" />
              <path d="M0 0 C 8 -14 20 -26 34 -34" />
            </g>
          </svg>
        </div>

        {/* Captions */}
        {reduced ? (
          <div className="vy-hero-captions vy-hero-captions-static">
            {CAPTIONS.map((c) => (
              <article key={c.index} className="vy-caption">
                <p className="vy-caption-kicker">
                  <span>{c.index}</span>
                  {c.kicker}
                  <span className="vy-tag-inline" data-tag={c.tag.toLowerCase()}>
                    {c.tag}
                  </span>
                </p>
                <h2>{c.title}</h2>
                <p className="vy-caption-body">{c.body}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="vy-hero-captions" aria-live="polite">
            {CAPTIONS.map((c, i) => {
              const isActive = i === activeCaption;
              return (
                <article
                  key={c.index}
                  className={`vy-caption${isActive ? ' is-active' : ''}`}
                  aria-hidden={!isActive}
                >
                  <p className="vy-caption-kicker">
                    <span>{c.index}</span>
                    {c.kicker}
                    <span className="vy-tag-inline" data-tag={c.tag.toLowerCase()}>
                      {c.tag}
                    </span>
                  </p>
                  <h2>{c.title}</h2>
                  <p className="vy-caption-body">{c.body}</p>
                </article>
              );
            })}
          </div>
        )}

        {/* Depth readout */}
        <div className={`vy-hero-depth${reduced ? ' is-hidden' : ''}`} aria-hidden="true">
          <span className="vy-hero-depth-label">Root model depth</span>
          <span className="vy-hero-depth-value">{String(depthCm).padStart(2, '0')} cm</span>
          <span className="vy-hero-depth-track">
            <span className="vy-hero-depth-fill" style={{ height: `${Math.round(roots * 100)}%` }} />
          </span>
          <span className="vy-hero-depth-note">Illustrative</span>
        </div>
      </div>
    </section>
  );
};

/** Gentle ease so the taproot feels like it is reaching, not travelling at constant speed. */
function smooth(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

const ScrollCue: React.FC<{ reduced: boolean }> = ({ reduced }) => (
  <p className="vy-scroll-cue">
    <span className="vy-scroll-cue-line" aria-hidden="true" />
    {reduced ? 'Root system shown fully' : 'Scroll — the roots follow you down'}
  </p>
);

const ScrollToDemo: React.FC = () => {
  // Dispatches a custom event handled by HomePage, so the hero stays router-agnostic.
  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('vyora:navigate', { detail: 'demo' }));
  };
  return (
    <button type="button" className="vy-btn vy-btn-cta vy-hero-cta-btn" onClick={onClick}>
      Open the field demo
      <span aria-hidden="true"> →</span>
    </button>
  );
};
