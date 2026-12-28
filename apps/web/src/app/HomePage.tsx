import React, { useEffect } from 'react';
import type { Route } from './router';
import { GrowingRoot } from '../components/GrowingRoot';

interface HomePageProps {
  onNavigate: (to: Route) => void;
}

const TAGS = [
  {
    tag: 'Observed',
    key: 'observed',
    meaning: 'A person stood in the field and recorded what was visible.',
    example: '“Lower leaves pale yellow along the eastern edge, V4–V6.”',
  },
  {
    tag: 'Farmer-reported',
    key: 'farmer-reported',
    meaning: 'Information the grower supplied from memory or experience — unverified.',
    example: '“Water stood in the furrow for about 36 hours.”',
  },
  {
    tag: 'Measured',
    key: 'measured',
    meaning: 'A reading from an instrument, a lab, or a test you can repeat.',
    example: '“Soil test report: not available for this plot.”',
  },
  {
    tag: 'Inferred',
    key: 'inferred',
    meaning: 'A plausible explanation the evidence supports — never a diagnosis.',
    example: '“Waterlogging injury is a primary investigation, not a conclusion.”',
  },
  {
    tag: 'Illustrative',
    key: 'illustrative',
    meaning: 'A diagram that explains how something works. It is not field data.',
    example: '“The root-zone cross-section is a model of the investigation.”',
  },
  {
    tag: 'Missing',
    key: 'missing',
    meaning: 'Evidence that would change the answer and is not yet in hand.',
    example: '“No soil test, no measured drainage, no tissue analysis.”',
  },
];

const MOVEMENTS = [
  {
    n: '01',
    title: 'Observe',
    body:
      'The Field Scout form takes minutes on a phone. Crop stage, visible symptoms, standing water, irrigation context, a note, an optional photo. Everything is kept as a record of what was seen — not what it means.',
  },
  {
    n: '02',
    title: 'Name the gaps',
    body:
      'Before any explanation appears, VYORA lists the evidence it does not have. For the sample plot that is soil chemistry, measured drainage, and tissue analysis. Those gaps stay on screen next to the answer.',
  },
  {
    n: '03',
    title: 'Weigh explanations',
    body:
      'Deterministic maize rules produce plausible causes, each with the cues that support it and the evidence that is missing. A priority order is not a probability, and VYORA says so on every assessment.',
  },
  {
    n: '04',
    title: 'Follow up honestly',
    body:
      'Cleared a drain? Took a soil sample? The history keeps observations and interventions in one timeline, states what changed, and refuses to claim a cause when the evidence cannot carry it.',
  },
];

const DEPTH_BANDS = [
  {
    tag: 'Observed',
    key: 'observed',
    depth: 'Above soil',
    label: 'Leaf and whorl',
    text: 'Colour, shape, pattern on the crop. A photo is a record of the surface — it never proves what the soil contains.',
  },
  {
    tag: 'Farmer-reported',
    key: 'farmer-reported',
    depth: '0–5 cm',
    label: 'Surface and drainage',
    text: 'Standing water, crusting, recent rain, how long the furrow held. Reported by the person who walked it.',
  },
  {
    tag: 'Inferred',
    key: 'inferred',
    depth: 'Below 5 cm',
    label: 'Root zone',
    text: 'Hypotheses about oxygen, compaction and nutrient availability. Must be checked by a soil test or a spade, not by another photograph of a leaf.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === 'demo') onNavigate('demo');
    };
    window.addEventListener('vyora:navigate', handler);
    return () => window.removeEventListener('vyora:navigate', handler);
  }, [onNavigate]);

  return (
    <>
      <GrowingRoot />

      <section id="premise" className="vy-section vy-premise">
        <div className="vy-wrap vy-premise-grid">
          <p className="vy-section-label">
            <span>00</span> Premise
          </p>
          <div className="vy-premise-body">
            <h2 className="vy-display">
              A yellow leaf is a fact.
              <br />
              <em>“Nitrogen deficiency”</em> is a guess wearing a lab coat.
            </h2>
            <div className="vy-premise-cols">
              <p>
                Most crop advice apps are built to sound certain. They look at a leaf, see yellow,
                and return a confident answer. The farmer is left holding a prescription that was
                never tested against the field it came from.
              </p>
              <p>
                VYORA starts from a different place. It separates what a person saw, what a farmer
                reported, what an instrument measured, and what a rule reasoned. Then it shows you
                the difference — in the field, on the phone, before a rupee is spent.
              </p>
            </div>
            <p className="vy-premise-aside">
              Built first for Kharif maize on the alluvial plains of Bihar, where a single 36-hour
              ponding event can look exactly like a dozen other problems.
            </p>
          </div>
        </div>
      </section>

      <section id="evidence" className="vy-section vy-evidence">
        <div className="vy-wrap">
          <header className="vy-section-head">
            <p className="vy-section-label">
              <span>01</span> Evidence
            </p>
            <h2 className="vy-display-sm">
              Six words VYORA never <em>blurs together.</em>
            </h2>
            <p className="vy-section-intro">
              Every line of evidence in the product carries one of these labels. If a claim cannot
              earn one of them, it does not get made.
            </p>
          </header>

          <dl className="vy-ledger">
            {TAGS.map((t) => (
              <div key={t.key} className="vy-ledger-row">
                <dt>
                  <span className={`vy-tag vy-tag-${t.key}`}>{t.tag}</span>
                </dt>
                <dd className="vy-ledger-meaning">{t.meaning}</dd>
                <dd className="vy-ledger-example">{t.example}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="method" className="vy-section vy-method">
        <div className="vy-wrap">
          <header className="vy-section-head">
            <p className="vy-section-label">
              <span>02</span> Method
            </p>
            <h2 className="vy-display-sm">
              Four movements, from a walk in the field <em>to a record you can trust.</em>
            </h2>
          </header>

          <ol className="vy-movements">
            {MOVEMENTS.map((m) => (
              <li key={m.n} className="vy-movement">
                <span className="vy-movement-n">{m.n}</span>
                <h3 className="vy-movement-title">{m.title}</h3>
                <p className="vy-movement-body">{m.body}</p>
              </li>
            ))}
          </ol>

          <figure className="vy-method-note">
            <blockquote>
              <p>
                An assessment is a triage list for a field visit — not a diagnosis, not a
                prescription, not a forecast.
              </p>
            </blockquote>
            <figcaption>What every VYORA assessment says on its face</figcaption>
          </figure>
        </div>
      </section>

      <section id="underground" className="vy-section vy-underground">
        <div className="vy-wrap">
          <header className="vy-section-head vy-section-head-light">
            <p className="vy-section-label">
              <span>03</span> Underground
            </p>
            <h2 className="vy-display-sm">
              The leaf photo is not <em>the soil test.</em>
            </h2>
            <p className="vy-section-intro">
              In the demo, the root-zone cross-section lets you inspect each depth band and read
              exactly how far the evidence reaches. The strata below are labelled with the same
              honesty as the assessment itself.
            </p>
          </header>

          <div className="vy-bands">
            {DEPTH_BANDS.map((b, i) => (
              <article key={b.key} className="vy-band" data-depth={i}>
                <div className="vy-band-meta">
                  <span className={`vy-tag vy-tag-${b.key}`}>{b.tag}</span>
                  <span className="vy-band-depth">{b.depth}</span>
                </div>
                <h3 className="vy-band-title">{b.label}</h3>
                <p className="vy-band-text">{b.text}</p>
              </article>
            ))}
          </div>

          <p className="vy-underground-foot">
            <span className={`vy-tag vy-tag-illustrative`}>Illustrative</span>
            The cross-section in the demo is a model of what must be investigated. It is not a
            scan, a sensor reading, or a measurement of any real field.
          </p>
        </div>
      </section>

      <section id="open-demo" className="vy-section vy-demo-band">
        <div className="vy-wrap vy-demo-band-grid">
          <div>
            <p className="vy-section-label vy-section-label-light">
              <span>04</span> Field demo
            </p>
            <h2 className="vy-display-sm vy-display-light">
              Walk the sample plot <em>in your browser.</em>
            </h2>
            <p className="vy-demo-band-text">
              A seeded Bihar maize field, one recorded scout visit with yellowing and standing
              water, and a deterministic assessment that keeps its uncertainty on screen. Add a
              field, log an observation, refresh the page — it stays on your device.
            </p>
            <div className="vy-hero-cta-row">
              <button type="button" className="vy-btn vy-btn-cta" onClick={() => onNavigate('demo')}>
                Open the field demo<span aria-hidden="true"> →</span>
              </button>
              <p className="vy-scroll-cue vy-scroll-cue-light">
                <span className="vy-scroll-cue-line" aria-hidden="true" />
                No account · stored locally
              </p>
            </div>
          </div>

          <ul className="vy-demo-contents">
            <li>
              <span>01</span> A sample maize field you can switch between and extend
            </li>
            <li>
              <span>02</span> Field Scout record with stage, symptoms, water and notes
            </li>
            <li>
              <span>03</span> Evidence-based assessment with missing-data flags
            </li>
            <li>
              <span>04</span> Field history with follow-up and intervention entries
            </li>
            <li>
              <span>05</span> Interactive root-zone cross-section: measured, inferred, illustrative
            </li>
          </ul>
        </div>
      </section>
    </>
  );
};
