import type { CaseStudySpec } from '../types';
import { observeEntrance } from '../animate';

export function renderCaseStudy(container: HTMLElement, spec: CaseStudySpec): void {
  container.innerHTML = `
    <div class="case-card anim-stagger">
      <div class="case-header">
        <h3>${spec.title}</h3>
        <span class="case-date">${spec.dateRange}</span>
      </div>
      <details class="case-section" open>
        <summary class="tag">What happened</summary>
        <p>${spec.whatHappened}</p>
      </details>
      <details class="case-section" open>
        <summary class="tag">Why it matters</summary>
        <p>${spec.whyItMatters}</p>
      </details>
      <div class="case-footer">
        <span class="case-source">
          Source: ${spec.sourceUrl ? `<a href="${spec.sourceUrl}" target="_blank" rel="noopener">${spec.source}</a>` : spec.source}
        </span>
        <span class="case-verified">Verified as of ${spec.verifiedAsOf}</span>
      </div>
    </div>
  `;

  observeEntrance(container, '.case-card');
}
