import type { TripPlan } from '../../../core';

export function formatVnd(amount: number): string {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    return `${safe.toLocaleString('vi-VN')} ₫`;
}

export function exportPlanToMarkdown(plan: TripPlan): string {
    const lines: string[] = [
        `# ${plan.headline}`,
        ``,
        `> ${plan.summary}`,
        ``,
        `- **Route**: ${plan.request.origin} -> ${plan.request.destination}`,
        `- **Dates**: ${plan.request.departDate} -> ${plan.request.returnDate} (${plan.request.days} days)`,
        `- **Travelers**: ${plan.request.adults} adults, ${plan.request.children} children`,
        `- **Estimated Total**: ${formatVnd(plan.budget.totalVnd)} (${formatVnd(plan.budget.perPersonVnd)} / traveler)`,
        ``,
        `## Flights`,
        ...plan.flights.map(f => `- **${f.airline}** (${f.departureTime}–${f.arrivalTime}, ${f.stops}, ${f.cabin}) — ${formatVnd(f.estimatedPriceVnd)} · ${f.reason}`),
        ``,
        `## Hotels`,
        ...plan.hotels.map(h => `- **${h.name}** (${h.stars}, ${h.area}, ${h.rating}) — ${formatVnd(h.estimatedNightlyVnd)}/night · ${h.reason}`),
        ``,
        `## Day-by-Day Itinerary`
    ];

    for (const day of plan.itinerary) {
        lines.push(``, `### Day ${day.day} (${day.date}) — ${day.title}`);
        for (const b of day.blocks) {
            const parts = [b.dishOrActivity || b.detail];
            if (b.address) parts.push(`Where: ${b.address}`);
            if (b.costNote) parts.push(`Cost: ${b.costNote}`);
            if (b.transport) parts.push(`Transport: ${b.transport}`);
            lines.push(`- **${b.time} (${b.period}) · ${b.place}**: ${parts.join(' · ')}`);
        }
    }

    lines.push(``, `## Budget Breakdown`);
    for (const item of plan.budget.items) {
        lines.push(`- ${item.label}: ${formatVnd(item.amountVnd)}`);
    }

    if (plan.sources.length) {
        lines.push(``, `## Reference Sources`);
        for (const src of plan.sources) {
            lines.push(`- [${src.title}](${src.url})`);
        }
    }

    return lines.join('\n');
}
