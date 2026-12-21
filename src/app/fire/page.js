"use client";

import chart from "@/data/fireFlowchart.json";
import PageHeader from "@/components/ui/PageHeader";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpRightIcon } from "@/components/ui/icons";

// The original chart's section colors: black, red, orange, purple, green, blue, red.
const SECTION_COLORS = [
  "var(--muted)",
  "var(--series-8)",
  "var(--series-2)",
  "var(--series-7)",
  "var(--series-3)",
  "var(--series-1)",
  "var(--series-8)",
];

// Branches sit side by side once their container is wide enough, and otherwise stack as labeled panels (so a
// question nested inside a narrow branch stacks its own answers). Container queries, not screen size, because the
// same question can be at the top of a section or deep inside a branch. How wide is enough depends on how many
// branches have steps of their own: one with none (a bare "No") only takes the width of its label.
const BRANCH_LAYOUTS = {
  1: { grid: "@md:grid-cols-[var(--branch-cols)] @md:gap-y-0", wide: "@md:block", stacked: "@md:hidden", panel: "@md:rounded-none @md:border-0 @md:p-0 @md:px-2" },
  2: { grid: "@lg:grid-cols-[var(--branch-cols)] @lg:gap-y-0", wide: "@lg:block", stacked: "@lg:hidden", panel: "@lg:rounded-none @lg:border-0 @lg:p-0 @lg:px-2" },
  3: { grid: "@2xl:grid-cols-[var(--branch-cols)] @2xl:gap-y-0", wide: "@2xl:block", stacked: "@2xl:hidden", panel: "@2xl:rounded-none @2xl:border-0 @2xl:p-0 @2xl:px-2" },
};

const anchorOf = (id) => `step-${id}`;

const line = "bg-[var(--border-strong)]";

// A downward arrow between two boxes.
function Arrow() {
  return (
    <div className="flex flex-col items-center text-[var(--border-strong)]" aria-hidden="true">
      <div className="h-4 w-px bg-current" />
      <svg width="10" height="6" viewBox="0 0 10 6"><path d="M0 0 5 6 10 0Z" fill="currentColor" /></svg>
    </div>
  );
}

function Paragraphs({ text, className }) {
  return text.split("\n").map((paragraph, index) => (
    <p key={index} className={`${className} mt-1.5 first:mt-0`}>{paragraph}</p>
  ));
}

// One box: a step to take, or a question (outlined in the section's color, with a diamond) whose answers follow.
// Its notes are the original's dashed side boxes (special circumstances and considerations).
function Box({ node, color }) {
  const isDecision = node.type === "decision";
  return (
    <div
      id={node.id ? anchorOf(node.id) : undefined}
      className="w-full max-w-md scroll-mt-24 rounded-xl border bg-[var(--surface)] px-4 py-3 text-sm target:ring-2 target:ring-[var(--ring)]"
      style={{ borderColor: isDecision ? color : "var(--border-strong)", borderWidth: isDecision ? 2 : 1 }}
    >
      <div className="flex items-start gap-2">
        {isDecision && (
          <span className="mt-1.5 h-2 w-2 shrink-0 rotate-45" style={{ background: color }} aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {isDecision && <span className="sr-only">Question: </span>}
            {node.title}
          </div>
          {node.detail && <div className="mt-1"><Paragraphs text={node.detail} className="text-muted" /></div>}
        </div>
      </div>
      {(node.notes || []).map((note) => (
        <div key={note.label} className="mt-3 rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2">
          <div className="field-label mb-1">{note.label}</div>
          <Paragraphs text={note.text} className="text-muted" />
        </div>
      ))}
    </div>
  );
}

// A question's answers. Side by side, each branch drops from a line across the top, runs its own steps, then
// rejoins the others on a line across the bottom, unless it jumps elsewhere (`goTo`), which ends it with a link
// instead. Stacked, each branch is a panel headed by its answer.
function Branches({ decision, color }) {
  const { branches } = decision;
  const hasSteps = (branch) => branch.flow.length > 0;
  const layout = BRANCH_LAYOUTS[Math.max(1, branches.filter(hasSteps).length)];
  const columns = branches.map((branch) => (hasSteps(branch) ? "minmax(0,1fr)" : "auto")).join(" ");
  const jumps = (branch) => chartNodes.has(branch.goTo);
  const merging = branches.map((branch, index) => (jumps(branch) ? null : index)).filter((index) => index !== null);
  const firstMerge = merging[0];
  const lastMerge = merging[merging.length - 1];

  return (
    <div className="@container w-full">
      <div className={layout.stacked}><Arrow /></div>
      <ul
        className={`grid w-full grid-cols-1 gap-y-3 ${layout.grid}`}
        style={{ "--branch-cols": columns }}
        aria-label="Answers"
      >
        {branches.map((branch, index) => {
          const first = index === 0;
          const last = index === branches.length - 1;
          const crossesMerge = merging.length > 1 && index >= firstMerge && index <= lastMerge;
          const target = branch.goTo && chartNodes.get(branch.goTo);
          const loopsBack = branch.goTo === decision.id;
          return (
            <li
              key={branch.label}
              className={`relative flex flex-col items-center rounded-xl border border-[var(--border)] p-3 ${layout.panel}`}
            >
              <div
                className={`absolute top-0 hidden h-px ${line} ${layout.wide}`}
                style={{ left: first ? "50%" : 0, right: last ? "50%" : 0 }}
                aria-hidden="true"
              />
              <div className={`hidden h-3 w-px ${line} ${layout.wide}`} aria-hidden="true" />
              <span className="chip max-w-full justify-center rounded-lg text-center">{branch.label}</span>
              {hasSteps(branch) && (
                <>
                  <Arrow />
                  <Flow blocks={branch.flow} color={color} />
                </>
              )}
              {target ? (
                <>
                  <Arrow />
                  <a href={`#${anchorOf(branch.goTo)}`} className="link-btn mb-1 text-center">
                    {loopsBack ? <ArrowUpIcon size={12} /> : <ArrowDownIcon size={12} />}
                    {branch.goToLabel}
                    <span className="sr-only">: {target.title}</span>
                  </a>
                </>
              ) : (
                <>
                  <div className={`hidden min-h-3 w-px flex-1 ${line} ${layout.wide}`} aria-hidden="true" />
                  {!hasSteps(branch) && <span className={`mt-2 text-xs text-muted ${layout.stacked}`}>Continue below</span>}
                </>
              )}
              {crossesMerge && (
                <div
                  className={`absolute bottom-0 hidden h-px ${line} ${layout.wide}`}
                  style={{ left: index === firstMerge ? "50%" : 0, right: index === lastMerge ? "50%" : 0 }}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Boxes in order, with an arrow into each one after the first. A question is followed by its answers, and
// whatever comes after it continues from where they rejoin.
function Flow({ blocks, color }) {
  return (
    <div className="flex w-full flex-col items-center">
      {blocks.map((block, index) => (
        <div key={index} className="flex w-full flex-col items-center">
          {index > 0 && <Arrow />}
          <Box node={block} color={color} />
          {block.type === "decision" && <Branches decision={block} color={color} />}
        </div>
      ))}
    </div>
  );
}

// Every box with an id, so a jump can name where it goes.
function collectNodes(blocks, nodes = new Map()) {
  for (const block of blocks) {
    if (block.id) nodes.set(block.id, block);
    for (const branch of block.branches || []) collectNodes(branch.flow, nodes);
  }
  return nodes;
}
const chartNodes = collectNodes(chart.sections.flatMap((section) => section.flow));

const longDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

export default function FirePage() {
  const { source, sections } = chart;

  return (
    <div>
      <PageHeader
        title="FIRE Flowchart"
        description="Where to put each dollar next, from the essentials to taxable investing"
      />

      <div className="card mb-6 p-5 text-sm">
        <p>
          Version {source.version} of the {source.community} {source.title}, by {source.author}, last updated{" "}
          {longDate(source.modified)}.
        </p>
        <p className="mt-2 text-muted">{source.notes}</p>
        <p className="mt-2 text-muted">
          Dollar amounts and income limits are from {source.figuresYear}; check the current year&apos;s before acting on them.
          Questions are outlined in their section&apos;s color, and each answer is labeled where the path splits.
        </p>
        <a href={source.image} target="_blank" rel="noopener noreferrer" className="link-btn mt-3">
          Original chart
          <ArrowUpRightIcon size={12} />
        </a>
      </div>

      <nav aria-label="Sections" className="mb-6 flex flex-wrap gap-2">
        {sections.map((section, index) => (
          <a key={section.id} href={`#${section.id}`} className="chip inline-flex items-center gap-1.5 hover:bg-[var(--surface-hover)]">
            <span className="h-2 w-2 rounded-full" style={{ background: SECTION_COLORS[index] }} aria-hidden="true" />
            {index}. {section.title}
          </a>
        ))}
      </nav>

      <div className="flex flex-col items-center">
        {sections.map((section, index) => (
          <div key={section.id} className="flex w-full flex-col items-center">
            {index > 0 && <Arrow />}
            <section
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className="card w-full scroll-mt-20 p-5"
              style={{ borderTop: `4px solid ${SECTION_COLORS[index]}` }}
            >
              <div className="mb-4">
                <div className="field-label">Section {index}</div>
                <h2 id={`${section.id}-title`} className="text-lg font-semibold tracking-tight">{section.title}</h2>
              </div>
              <Flow blocks={section.flow} color={SECTION_COLORS[index]} />
            </section>
          </div>
        ))}
      </div>
    </div>
  );
}
