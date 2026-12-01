/*! CountUp by David Haz. See registry-ui.NOTICES.txt. Spotlight by Aceternity UI. */
import React, { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Spotlight } from "./components/ui/spotlight";
import CountUp from "./components/CountUp";

const motionEnabled = () => !document.body.classList.contains("no-motion");

function watchMotion(onChange) {
  document.addEventListener("atelier-motion-change", onChange);
  return () => document.removeEventListener("atelier-motion-change", onChange);
}

function MatchScore({ value, text }) {
  const animate = useSyncExternalStore(watchMotion, motionEnabled);
  if (!animate || !Number.isFinite(value) || value <= 0) return text;

  return <CountUp to={value} from={Math.max(0, value - 10)} mode="roll" duration={0.6} />;
}

class MatchScoreElement extends HTMLElement {
  #root;

  connectedCallback() {
    const text = this.dataset.score;
    this.#root = createRoot(this);
    this.#root.render(<MatchScore value={Number(text)} text={text} />);
  }

  disconnectedCallback() {
    this.#root?.unmount();
    this.#root = undefined;
  }
}

class InterviewLightElement extends HTMLElement {
  #root;

  connectedCallback() {
    this.#root = createRoot(this);
    this.#root.render(<Spotlight fill={this.dataset.fill || "#86c9ff"} />);
  }

  disconnectedCallback() {
    this.#root?.unmount();
    this.#root = undefined;
  }
}

customElements.define("wayforward-match-score", MatchScoreElement);
customElements.define("wayforward-interview-light", InterviewLightElement);
