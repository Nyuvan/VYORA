import React from 'react';
import type { Route } from './router';
import { VyoraWorkspace } from '../features/demo/VyoraWorkspace';
import { parseVyoraStore } from '../types/storeSchema';

interface DemoPageProps {
  onNavigate: (to: Route) => void;
}

export const DemoPage: React.FC<DemoPageProps> = ({ onNavigate }) => (
  <>
    <section className="vy-demo-head">
      <div className="vy-wrap">
        <p className="vy-section-label vy-section-label-light">
          <span>Field demo</span> Bihar · Kharif maize
        </p>
        <h1 className="vy-demo-title">
          The sample plot, <em>end to end.</em>
        </h1>
        <p className="vy-demo-lede">
          Everything below runs in this browser tab. The seeded field, the scout visit and the
          intervention are labelled sample data; anything you add is stored locally on this device
          and survives a refresh. Nothing is sent anywhere.
        </p>
        <div className="vy-demo-meta">
          <span className="vy-demo-meta-item">
            <span className={`vy-tag vy-tag-observed`}>Observed</span> what a person saw in the field
          </span>
          <span className="vy-demo-meta-item">
            <span className={`vy-tag vy-tag-farmer-reported`}>Farmer-reported</span> supplied from
            memory, unverified
          </span>
          <span className="vy-demo-meta-item">
            <span className={`vy-tag vy-tag-inferred`}>Inferred</span> a rule’s reasoning, not a
            diagnosis
          </span>
          <span className="vy-demo-meta-item">
            <span className={`vy-tag vy-tag-missing`}>Missing</span> evidence that would change the
            answer
          </span>
        </div>
      </div>
    </section>

    <section className="vy-demo-body">
      <div className="vy-wrap">
        <VyoraWorkspace storeParser={parseVyoraStore} />

        <aside className="vy-demo-footnote" aria-label="About this demo">
          <div>
            <h2 className="vy-heading-xs">How the assessment works</h2>
            <p>
              Deterministic maize rules written for this demo. There is no live AI vision model, no
              sensor feed and no weather service connected. Priority reflects how strongly the
              recorded evidence points at an explanation — it is not a calibrated probability.
            </p>
          </div>
          <div>
            <h2 className="vy-heading-xs">What it will not do</h2>
            <p>
              It will not prescribe fertiliser or pesticide from leaf colour, claim an intervention
              caused an improvement, or present a leaf photo as proof of soil or root conditions.
              Those boundaries are enforced in the rules, not just in the wording.
            </p>
          </div>
          <div>
            <h2 className="vy-heading-xs">Where your data lives</h2>
            <p>
              In this browser’s local storage under a single VYORA key. Clearing site data or using
              “Reset to sample demo” removes it. Photo attachments stay on your device as local
              previews.
            </p>
          </div>
        </aside>

        <p className="vy-demo-back">
          <button type="button" className="vy-text-link" onClick={() => onNavigate('home')}>
            <span aria-hidden="true">←</span> Back to the story
          </button>
        </p>
      </div>
    </section>
  </>
);
