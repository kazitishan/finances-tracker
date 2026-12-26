"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import chart from "@/data/fireFlowchart.json";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpRightIcon, CheckIcon } from "@/components/ui/icons";
import { useProfile } from "@/components/ProfileProvider";
import { useToast } from "@/components/ToastProvider";
import { getUserInfo } from "@/util/getUserInfo";
import { saveUserInfo } from "@/util/saveUserInfo";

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

// Which boxes the user has marked done (a Set of ids, or null while loading), and `toggle(id)` to flip one.
const ProgressContext = createContext({ done: null, toggle: () => {} });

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
    <span key={index} className={`${className} mt-1.5 block first:mt-0`}>{paragraph}</span>
  ));
}

// One box: a step to take, or a question (outlined in the section's color, with a diamond) whose answers follow.
// Its notes are the original's dashed side boxes (special circumstances and considerations). Clicking it marks it
// done (green, with a check) or not done again; it's disabled until the saved progress has loaded.
function Box({ node, color }) {
  const { done, toggle } = useContext(ProgressContext);
  const isDone = Boolean(done?.has(node.id));
  const isDecision = node.type === "decision";
  return (
    <button
      type="button"
      id={anchorOf(node.id)}
      aria-pressed={isDone}
      disabled={!done}
      onClick={() => toggle(node.id)}
      title={isDone ? "Mark as not done" : "Mark as done"}
      className={`block w-full max-w-md scroll-mt-24 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-150 target:ring-2 target:ring-[var(--ring)] enabled:cursor-pointer ${
        isDone ? "bg-[var(--accent-soft)]" : "bg-[var(--surface)] enabled:hover:bg-[var(--surface-hover)]"
      }`}
      style={{
        borderColor: isDone ? "var(--accent)" : isDecision ? color : "var(--border-strong)",
        borderWidth: isDecision ? 2 : 1,
      }}
    >
      <span className="flex items-start gap-2">
        {isDecision && (
          <span className="mt-1.5 h-2 w-2 shrink-0 rotate-45" style={{ background: color }} aria-hidden="true" />
        )}
        <span className="block min-w-0 flex-1">
          <span className="block font-medium">
            {isDecision && <span className="sr-only">Question: </span>}
            {node.title}
          </span>
          {node.detail && <span className="mt-1 block"><Paragraphs text={node.detail} className="text-muted" /></span>}
        </span>
        <span
          className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
            isDone
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
              : "border-[var(--border-strong)] text-transparent"
          }`}
          aria-hidden="true"
        >
          <CheckIcon size={12} />
        </span>
      </span>
      {(node.notes || []).map((note) => (
        <span key={note.label} className="mt-3 block rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2">
          <span className="field-label mb-1 block">{note.label}</span>
          <Paragraphs text={note.text} className="text-muted" />
        </span>
      ))}
    </button>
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

// Every box by id (every box has one), so a jump can name where it goes and progress can be counted.
function collectNodes(blocks, nodes = new Map()) {
  for (const block of blocks) {
    nodes.set(block.id, block);
    for (const branch of block.branches || []) collectNodes(branch.flow, nodes);
  }
  return nodes;
}
const chartNodes = collectNodes(chart.sections.flatMap((section) => section.flow));
const sectionIds = chart.sections.map((section) => [...collectNodes(section.flow).keys()]);
const allIds = sectionIds.flat();

// The boxes marked done, saved per profile in user-info's fire.progress. Toggles show at once; saves run one at a
// time, each re-reading user-info first so it only replaces the progress, and a failed one reloads what's saved.
function useFireProgress() {
  const showToast = useToast();
  const [done, setDone] = useState(null);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    getUserInfo()
      .then((info) => setDone(new Set(info.fire.progress)))
      .catch(() => showToast("Couldn't load your progress"));
  }, [showToast]);

  function save(next) {
    setDone(next);
    // Kept in chart order, which also drops ids the chart no longer has.
    const ids = allIds.filter((id) => next.has(id));
    queue.current = queue.current.then(async () => {
      try {
        const latest = await getUserInfo();
        await saveUserInfo({ ...latest, fire: { ...latest.fire, progress: ids } });
      } catch {
        showToast("Couldn't save");
        getUserInfo().then((info) => setDone(new Set(info.fire.progress))).catch(() => {});
      }
    });
  }

  function toggle(id) {
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  }

  function clear() {
    if (!window.confirm("Clear your progress on the whole flowchart?")) return;
    save(new Set());
  }

  return { done, toggle, clear };
}

const longDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

// The page is off until the profile turns it on from the Profile page. Off, it isn't in the nav bar, and opening its
// URL says how to turn it on.
export default function FirePage() {
  const { profile } = useProfile();
  if (profile?.showFire) return <FireFlowchart />;
  return (
    <div>
      <PageHeader title="FIRE Flowchart" />
      <EmptyState>
        The FIRE page is turned off. You can turn it on from your{" "}
        <Link href="/profile" className="text-[var(--accent)] underline">Profile page</Link>.
      </EmptyState>
    </div>
  );
}

function FireFlowchart() {
  const { source, sections } = chart;
  const progress = useFireProgress();
  const { done } = progress;
  const countDone = (ids) => ids.filter((id) => done?.has(id)).length;
  const totalDone = countDone(allIds);

  return (
    <ProgressContext.Provider value={progress}>
      <PageHeader
        title="FIRE Flowchart"
        stats={[{ label: "Done", value: done && `${totalDone} of ${allIds.length}` }]}
        description="Where to put each dollar next, from the essentials to taxable investing"
        actions={totalDone > 0 && (
          <button type="button" onClick={progress.clear} className="btn btn-secondary">
            Clear Progress
          </button>
        )}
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
          Click a box to mark it done (it turns green), and again to undo it.
        </p>
        <a href={source.image} target="_blank" rel="noopener noreferrer" className="link-btn mt-3">
          Original chart
          <ArrowUpRightIcon size={12} />
        </a>
      </div>

      <nav aria-label="Sections" className="mb-6 flex flex-wrap gap-2">
        {sections.map((section, index) => {
          const complete = countDone(sectionIds[index]) === sectionIds[index].length;
          return (
            <a key={section.id} href={`#${section.id}`} className="chip inline-flex items-center gap-1.5 hover:bg-[var(--surface-hover)]">
              <span className="h-2 w-2 rounded-full" style={{ background: SECTION_COLORS[index] }} aria-hidden="true" />
              {index}. {section.title}
              {complete && (
                <span className="text-[var(--accent)]">
                  <CheckIcon size={12} />
                  <span className="sr-only"> (done)</span>
                </span>
              )}
            </a>
          );
        })}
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
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <div className="field-label">Section {index}</div>
                  <h2 id={`${section.id}-title`} className="text-lg font-semibold tracking-tight">{section.title}</h2>
                </div>
                {done && <SectionProgress count={countDone(sectionIds[index])} total={sectionIds[index].length} />}
              </div>
              <Flow blocks={section.flow} color={SECTION_COLORS[index]} />
            </section>
          </div>
        ))}
      </div>
    </ProgressContext.Provider>
  );
}

// "3 of 7 done" beside a section's title, or a green "All done" once every box in it is.
function SectionProgress({ count, total }) {
  if (count === total) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]">
        <CheckIcon size={12} />
        All done
      </span>
    );
  }
  return <span className="shrink-0 pt-1 text-xs text-muted tabular-nums">{count} of {total} done</span>;
}
