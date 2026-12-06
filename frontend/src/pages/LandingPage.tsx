import { AdvisorDiagram } from "../features/landing/AdvisorDiagram";
import { AllocationCard } from "../features/landing/AllocationCard";
import { ClosingBand } from "../features/landing/ClosingBand";
import { Hero, TopNav } from "../features/landing/Hero";
import { PriorityCard } from "../features/landing/PriorityCard";
import { Safeguards } from "../features/landing/Safeguards";
import { SiteFooter } from "../features/landing/SiteFooter";
import { WorkflowStepper } from "../features/landing/WorkflowStepper";

export function LandingPage() {
  return (
    <div className="landing-root">
      <a className="landing-skip-link" href="#main-content">
        Skip to main content
      </a>
      <TopNav />
      <main id="main-content" tabIndex={-1}>
        <Hero />
        <WorkflowStepper />
        <section
          id="priority"
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "0 24px 112px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))",
            gap: 24,
          }}
        >
          <PriorityCard />
          <AllocationCard />
        </section>
        <AdvisorDiagram />
        <Safeguards />
        <ClosingBand />
      </main>
      <SiteFooter />
    </div>
  );
}
