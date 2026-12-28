import React from 'react';
import type { Route } from '../app/router';

interface SiteFooterProps {
  onNavigate: (to: Route) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => (
  <footer className="vy-footer">
    <div className="vy-footer-inner">
      <div className="vy-footer-brand">
        <p className="vy-footer-word">VYORA</p>
        <p className="vy-footer-line">Intelligence beneath the surface.</p>
        <p className="vy-footer-note">
          A first version for a Bihar maize use case. Everything in this build runs locally in your
          browser from sample data you can edit.
        </p>
      </div>

      <div className="vy-footer-col">
        <h3 className="vy-footer-head">What this is</h3>
        <ul>
          <li>Field observation record</li>
          <li>Deterministic evidence triage</li>
          <li>Honest, labelled uncertainty</li>
          <li>Local-first history</li>
        </ul>
      </div>

      <div className="vy-footer-col">
        <h3 className="vy-footer-head">What this is not</h3>
        <ul>
          <li>Not a diagnosis</li>
          <li>Not a yield forecast</li>
          <li>Not a fertiliser prescription</li>
          <li>Not a live sensor or AI vision system</li>
        </ul>
      </div>

      <div className="vy-footer-col">
        <h3 className="vy-footer-head">Go to</h3>
        <ul>
          <li>
            <button type="button" className="vy-footer-link" onClick={() => onNavigate('home')}>
              The story
            </button>
          </li>
          <li>
            <button type="button" className="vy-footer-link" onClick={() => onNavigate('demo')}>
              Field demo
            </button>
          </li>
        </ul>
      </div>
    </div>
    <div className="vy-footer-base">
      <span>Sample demo data only · No account, no cloud, no tracking</span>
      <span>Bihar · Kharif maize · v0.1</span>
    </div>
  </footer>
);
