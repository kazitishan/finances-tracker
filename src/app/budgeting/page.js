"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { typeLabel } from "@/components/dropdowns/TypeDropdown";
import PaymentMethodCard from "@/components/info/PaymentMethodCard";
import AddIncomeStreamModal from "@/components/modals/AddIncomeStreamModal";
import { useToast } from "@/components/ToastProvider";
import { ArrowLeftIcon, ArrowUpRightIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, PencilIcon, PlusIcon, XIcon } from "@/components/ui/icons";
import AffixInput from "@/components/ui/AffixInput";
import DetailRow from "@/components/ui/DetailRow";
import PageHeader from "@/components/ui/PageHeader";
import PauseButton from "@/components/ui/PauseButton";
import ProgressBar from "@/components/ui/ProgressBar";
import StatTile from "@/components/ui/StatTile";
import { formatCurrency, inputClasses, maskLast4, months, onlyDecimal } from "@/lib/formUtils";
import { incomeFrequencies, isEstimated, nextPayday, paidInMonth, split401k, takeHomeInMonth } from "@/lib/incomeStreams";
import { getBankAccounts } from "@/util/getBankAccounts";
import { getUserInfo } from "@/util/getUserInfo";
import { saveUserInfo } from "@/util/saveUserInfo";
import { getMonthlyExpenses } from "@/util/getMonthlyExpenses";
import { itemName } from "@/lib/itemNames";

// Spending from the user's accounts. Each keeps its color no matter which others are on the chart.
const CATEGORIES = [
  { key: "subscriptions", label: "Subscriptions", color: "var(--series-1)", href: "/expenses/subscriptions", group: "accounts" },
  { key: "loans", label: "Loans", color: "var(--series-2)", href: "/expenses/loans", group: "accounts" },
  { key: "insurance", label: "Insurance", color: "var(--series-3)", href: "/expenses/insurance", group: "accounts" },
  { key: "investments", label: "Investments", color: "var(--series-4)", href: "/accounts/investing", group: "accounts" },
  { key: "utilities", label: "Utilities", color: "var(--series-5)", href: "/expenses/utilities", group: "accounts" },
  { key: "annualFees", label: "Annual Fees", color: "var(--series-6)", href: "/expenses/credit-cards", group: "accounts" },
];
// Additional expenses take the remaining chart colors in order, then paler versions of every chart color. Neighbors
// alternate between strong and pale in this hue order, which keeps them easy to tell apart side by side, including
// with color-vision deficiencies. Don't reorder it without re-checking that. Past the last color they start over.
const TINT_ORDER = [5, 3, 2, 6, 8, 7, 4, 1];
const tint = (series, strength) => `color-mix(in oklab, var(--series-${series}) ${strength}%, var(--surface))`;
const ADDITIONAL_COLORS = [
  "var(--series-7)",
  "var(--series-8)",
  ...TINT_ORDER.map((series, index) => tint(series, index % 2 === 0 ? 45 : 90)),
  ...TINT_ORDER.map((series, index) => tint(series, index % 2 === 0 ? 90 : 45)),
];
// A category's own items, when it's opened on the chart. They take the same colors in the same order as the full
// chart does (the account categories', then the additional expenses'), which keeps neighbors easy to tell apart.
const ITEM_COLORS = [...CATEGORIES.map((category) => category.color), ...ADDITIONAL_COLORS];
// With more rows than this, the legend moves under the chart, where it has room for two columns.
const MAX_LEGEND_ROWS_BESIDE_CHART = 8;
const LEFT_OVER = { key: "left-over", label: "Net Cash Flow", color: "var(--border-strong)", group: "left-over" };
const TONE_CLASSES = { danger: "text-[var(--danger)]", positive: "text-[var(--accent)]" };

// Additional expenses are stored as one-key objects: { "<name>": <monthly amount> }.
const entryOf = (entry) => Object.entries(entry)[0];
const activeStreams = (streams) => streams.filter((stream) => !stream.paused);
const sum = (amounts) => amounts.reduce((total, amount) => total + amount, 0);
const percentOf = (amount, total) => (total > 0 ? `${Math.round((amount / total) * 100)}%` : "–");

// One slice per additional expense.
function additionalSlices(additionalExpenses) {
  return additionalExpenses.map(entryOf).map(([name, amount], index) => ({
    key: `additional-${index}`,
    label: name,
    color: ADDITIONAL_COLORS[index % ADDITIONAL_COLORS.length],
    amount,
    group: "additional",
  }));
}

const RADIUS = 80;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SLICE_GAP = 2;
// Between groups and at the top, where the last slice meets the first, slices sit further apart. Any two
// colors can meet there, and not every pair is easy to tell apart side by side.
const GROUP_GAP = 8;
// The least a slice is drawn at, so a tiny expense stays visible and can still be hovered.
const MIN_SLICE = 2.5;

// A donut of `slices` ({ key, label, color, amount, group, drillable }) as shares of `total`, with `children` in the
// middle. Clicking a `drillable` slice calls `onSelect` with its key.
function Donut({ slices, total, hovered, onHover, onSelect, children }) {
  const visible = slices.filter((slice) => slice.amount > 0);
  const sized = visible.map((slice, index) => {
    const next = visible[index + 1];
    const gap = next && next.group === slice.group ? SLICE_GAP : GROUP_GAP;
    const share = total > 0 ? (slice.amount / total) * CIRCUMFERENCE : 0;
    return { ...slice, gap, share, smallest: MIN_SLICE + gap };
  });
  // Slices brought up to the minimum take their extra room evenly from the larger ones.
  const isTiny = (slice) => slice.share < slice.smallest;
  const tinyLength = sum(sized.filter(isTiny).map((slice) => slice.smallest));
  const largeLength = sum(sized.filter((slice) => !isTiny(slice)).map((slice) => slice.share));
  const scale = largeLength > 0 ? (sum(sized.map((slice) => slice.share)) - tinyLength) / largeLength : 1;

  const arcs = [];
  let start = 0;
  for (const slice of sized) {
    const length = isTiny(slice) ? slice.smallest : slice.share * scale;
    arcs.push({ ...slice, start, length });
    start += length;
  }

  return (
    <div className="relative h-56 w-56 shrink-0">
      <svg
        viewBox="0 0 200 200"
        className="h-full w-full -rotate-90"
        role="img"
        aria-label={visible.map((slice) => `${slice.label} ${formatCurrency(slice.amount)}`).join(", ")}
      >
        <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="var(--surface-hover)" strokeWidth="24" />
        {arcs.map((arc) => (
          <circle
            key={arc.key}
            cx="100"
            cy="100"
            r={RADIUS}
            fill="none"
            stroke={arc.color}
            strokeWidth={hovered === arc.key ? 30 : 24}
            strokeDasharray={`${arc.length - arc.gap} ${CIRCUMFERENCE}`}
            strokeDashoffset={-arc.start}
            opacity={hovered && hovered !== arc.key ? 0.35 : 1}
            className={`transition-[opacity,stroke-width] duration-150 ${arc.drillable ? "cursor-pointer" : ""}`}
            onMouseEnter={() => onHover(arc.key)}
            onMouseLeave={() => onHover(null)}
            onClick={() => arc.drillable && onSelect?.(arc.key)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        {children}
      </div>
    </div>
  );
}

function Swatch({ color }) {
  return <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;
}

// One legend row. A `drillable` row is a button that opens its category; `withChevronSlot` keeps a column for the
// chevron so amounts line up whether or not a row has one.
function LegendRow({ row, share, hovered, onHover, onSelect, withChevronSlot }) {
  const className = `flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors duration-100 ${
    hovered === row.key ? "bg-[var(--surface-hover)]" : ""
  }`;
  const content = (
    <>
      <Swatch color={row.color} />
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
      <span className="tabular-nums">{formatCurrency(row.amount)}</span>
      <span className="w-10 text-right tabular-nums text-muted">{share}</span>
      {withChevronSlot && (
        <span className="flex w-3.5 shrink-0 justify-end text-muted">{row.drillable && <ChevronRightIcon size={14} />}</span>
      )}
    </>
  );
  const hoverProps = { onMouseEnter: () => onHover(row.key), onMouseLeave: () => onHover(null) };

  return (
    <li>
      {row.drillable ? (
        <button
          type="button"
          onClick={() => onSelect(row.key)}
          onFocus={() => onHover(row.key)}
          onBlur={() => onHover(null)}
          aria-label={`Show what's in ${row.label}`}
          className={`${className} cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]`}
          {...hoverProps}
        >
          {content}
        </button>
      ) : (
        <div className={className} {...hoverProps}>{content}</div>
      )}
    </li>
  );
}

// How a stream is paid: the bank account a direct deposit goes to, boxed like a payment method, or just the payment type
// when there's no account to show.
function PaidBy({ stream, bankAccounts }) {
  const type = typeLabel(stream.paymentType, stream.otherPaymentType);
  const account = stream.paymentType === "Direct Deposit" && bankAccounts.find((account) => account.id === stream.bankAccount);
  if (!account) return <DetailRow label="Paid By" value={type} />;

  return (
    <PaymentMethodCard
      title="Paid By"
      image={account.img}
      imageAlt={account.bank}
      name={itemName("bank-accounts", account)}
      detail={[type, account.accountNumber && maskLast4(account.accountNumber)].filter(Boolean).join(" · ")}
    />
  );
}

// One income stream: its name and what it pays this month after any 401K contribution. Clicking it shows the rest, and the
// Pause and Edit buttons. A paused stream is greyed out, and shows what it would pay.
function IncomeStreamRow({ stream, bankAccounts, onTogglePaused, onEdit }) {
  const [expanded, setExpanded] = useState(false);
  const frequency = incomeFrequencies.find((frequency) => frequency.value === stream.frequency)?.label;
  const paused = Boolean(stream.paused);
  const next = paused ? null : nextPayday(stream);
  const { contribution, match } = split401k(stream, paidInMonth(stream));

  return (
    <li className={`rounded-lg border border-[var(--border-strong)] text-sm ${paused ? "border-dashed text-muted" : ""}`}>
      <div className="flex cursor-pointer items-center gap-3 px-3 py-2" onClick={() => setExpanded((prev) => !prev)}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate font-medium">{stream.name}</span>
          {paused && <span className="chip shrink-0">Paused</span>}
        </div>
        <span className="tabular-nums">{formatCurrency(takeHomeInMonth(stream))}</span>
        {expanded && (
          <div className="card-actions">
            <PauseButton name={stream.name} paused={paused} onToggle={() => onTogglePaused(stream)} />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(stream);
              }}
              className="icon-btn shrink-0"
              aria-label={`Edit ${stream.name}`}
            >
              <PencilIcon size={15} />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((prev) => !prev);
          }}
          className="icon-btn"
          aria-label={`Toggle details for ${stream.name}`}
          aria-expanded={expanded}
        >
          <span className="block transition-transform duration-200" style={{ transform: expanded ? "rotate(180deg)" : "none" }}>
            <ChevronDownIcon />
          </span>
        </button>
      </div>

      <div className="expand" data-open={expanded}>
        <div inert={!expanded}>
          <div className="mx-3 mb-3 border-t border-[var(--border)] pt-2">
            <DetailRow label="Type" value={typeLabel(stream.type, stream.otherType)} />
            <DetailRow label="Frequency" value={frequency} />
            <DetailRow
              label="Next Paycheck"
              value={next?.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
            />
            {isEstimated(stream) ? (
              <DetailRow label="Monthly Estimate" value={formatCurrency(stream.monthlyEstimate)} />
            ) : (
              <DetailRow label="Paycheck" value={formatCurrency(stream.paycheckAmount)} />
            )}
            <DetailRow label="401K Contribution" value={contribution > 0 ? `${formatCurrency(contribution)} / mo` : null} />
            <DetailRow label="Employer Match" value={match > 0 ? `${formatCurrency(match)} / mo` : null} />
            <PaidBy stream={stream} bankAccounts={bankAccounts} />
          </div>
        </div>
      </div>
    </li>
  );
}

// The income streams and their total for the month, which leaves out paused ones. Adding and editing happen in AddIncomeStreamModal.
function IncomeStreamList({ streams, bankAccounts, onAdd, onTogglePaused, onEdit }) {
  const total = sum(activeStreams(streams).map((stream) => takeHomeInMonth(stream)));

  return (
    <section className="card flex flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Income Streams</h2>
        <button type="button" onClick={onAdd} className="btn btn-primary">
          <PlusIcon size={14} />
          Add
        </button>
      </div>

      {streams.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {streams.map((stream) => (
            <IncomeStreamRow
              key={stream.id}
              stream={stream}
              bankAccounts={bankAccounts}
              onTogglePaused={onTogglePaused}
              onEdit={onEdit}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 empty-note">
          No income streams yet.
        </p>
      )}

      {streams.length > 0 && (
        <div className="mt-3 text-right text-sm text-muted">
          Total: <span className="font-medium tabular-nums text-[var(--foreground)]">{formatCurrency(total)} / mo</span>
        </div>
      )}
    </section>
  );
}

const isValidEntry = (name, amount) => name.trim() !== "" && Number(amount) > 0;

function AmountInput({ value, onChange }) {
  return (
    <AffixInput
      prefix="$"
      className="w-28 shrink-0"
      aria-label="Monthly amount"
      value={value}
      onChange={(e) => onChange(onlyDecimal(e.target.value))}
    />
  );
}

// A list of named monthly amounts, each editable in place, with a row to add another.
function AmountList({ title, entries, emptyText, namePlaceholder, onAdd, onEdit, onRemove }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  // The row being edited: { index, name, amount }.
  const [editing, setEditing] = useState(null);
  const canAdd = isValidEntry(name, amount);
  const canSaveEdit = editing !== null && isValidEntry(editing.name, editing.amount);
  const total = sum(entries.map((entry) => entryOf(entry)[1]));

  function handleSubmit(event) {
    event.preventDefault();
    if (!canAdd) return;
    onAdd({ [name.trim()]: Number(amount) });
    setName("");
    setAmount("");
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    if (!canSaveEdit) return;
    onEdit(editing.index, { [editing.name.trim()]: Number(editing.amount) });
    setEditing(null);
  }

  function handleRemove(index) {
    // Removing a row above the one being edited moves that row up.
    if (editing && index < editing.index) setEditing({ ...editing, index: editing.index - 1 });
    onRemove(index);
  }

  return (
    <section className="card flex flex-col p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm tabular-nums text-muted">{formatCurrency(total)} / mo</span>
      </div>

      {entries.length > 0 ? (
        <ul className="mt-3">
          {entries.map((entry, index) => {
            const [entryName, entryAmount] = entryOf(entry);
            if (editing?.index === index) {
              return (
                <li key={index} className="border-b border-[var(--border)] py-1.5 text-sm last:border-b-0">
                  <form
                    onSubmit={handleEditSubmit}
                    onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      className={`${inputClasses} min-w-0 flex-1`}
                      aria-label="Name"
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    />
                    <AmountInput value={editing.amount} onChange={(value) => setEditing({ ...editing, amount: value })} />
                    <button type="submit" disabled={!canSaveEdit} className="icon-btn" aria-label={`Save ${entryName}`}>
                      <CheckIcon size={14} />
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="icon-btn" aria-label="Cancel editing">
                      <XIcon size={14} />
                    </button>
                  </form>
                </li>
              );
            }
            return (
              <li key={index} className="flex items-center gap-3 border-b border-[var(--border)] py-1.5 text-sm last:border-b-0">
                <span className="min-w-0 flex-1 truncate">{entryName}</span>
                <span className="tabular-nums">{formatCurrency(entryAmount)}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing({ index, name: entryName, amount: String(entryAmount) })}
                    className="icon-btn"
                    aria-label={`Edit ${entryName}`}
                  >
                    <PencilIcon size={14} />
                  </button>
                  <button type="button" onClick={() => handleRemove(index)} className="icon-btn" aria-label={`Remove ${entryName}`}>
                    <XIcon size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 empty-note">
          {emptyText}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-auto flex gap-2 pt-4">
        <input
          type="text"
          className={`${inputClasses} min-w-0 flex-1`}
          placeholder={namePlaceholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <AmountInput value={amount} onChange={setAmount} />
        <button type="submit" disabled={!canAdd} className="btn btn-primary shrink-0">
          <PlusIcon size={14} />
          Add
        </button>
      </form>
    </section>
  );
}

export default function BudgetingPage() {
  const showToast = useToast();
  const [userInfo, setUserInfo] = useState(null);
  const [expenses, setExpenses] = useState(null);
  const [hovered, setHovered] = useState(null);
  // The account category opened on the chart, showing its own items, or null for the whole budget.
  const [openCategory, setOpenCategory] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [editingStream, setEditingStream] = useState(null);
  const [incomeModalKey, setIncomeModalKey] = useState(0);

  useEffect(() => {
    getUserInfo().then(setUserInfo).catch(() => showToast("Couldn't load your budget"));
    getMonthlyExpenses().then(setExpenses).catch(() => showToast("Couldn't load your expenses"));
    getBankAccounts().then(setBankAccounts).catch(() => showToast("Couldn't load your bank accounts"));
  }, [showToast]);

  const header = <PageHeader title={`${months[new Date().getMonth()].label} Budgeting`} />;
  if (!userInfo || !expenses) return header;

  const incomeStreams = userInfo["income-streams"];
  const additionalExpenses = userInfo["additional-expenses"];

  // Saves right away, putting the list back if the save fails. Resolves to whether it saved.
  async function updateList(key, list) {
    const previous = userInfo;
    const next = { ...userInfo, [key]: list };
    setUserInfo(next);
    try {
      await saveUserInfo(next);
      return true;
    } catch {
      setUserInfo(previous);
      showToast("Couldn't save");
      return false;
    }
  }

  function openIncomeModal(stream) {
    setEditingStream(stream);
    setIncomeModalKey((key) => key + 1);
    setIsIncomeModalOpen(true);
  }

  function saveStream(stream) {
    const exists = incomeStreams.some((existing) => existing.id === stream.id);
    return updateList(
      "income-streams",
      exists ? incomeStreams.map((existing) => (existing.id === stream.id ? stream : existing)) : [...incomeStreams, stream]
    );
  }

  async function toggleStreamPaused(stream) {
    const paused = !stream.paused;
    if (await saveStream({ ...stream, paused })) showToast(paused ? "Paused" : "Resumed");
  }

  function deleteStream(id) {
    return updateList("income-streams", incomeStreams.filter((stream) => stream.id !== id));
  }

  const income = sum(activeStreams(incomeStreams).map((stream) => takeHomeInMonth(stream)));
  const accountSlices = CATEGORIES.map((category) => ({
    ...category,
    amount: sum(expenses[category.key].map((item) => item.amount)),
    drillable: true,
  }));
  const spending = sum(accountSlices.map((slice) => slice.amount))
    + sum(additionalExpenses.map((entry) => entryOf(entry)[1]));
  const leftOver = income - spending;
  // Only categories with something to pay this month get a list under From Your Accounts.
  const accountCategories = CATEGORIES.filter((category) => expenses[category.key].length > 0);

  // Categories with nothing to pay this month are left off the chart and its legend.
  const slices = [
    ...accountSlices,
    ...additionalSlices(additionalExpenses),
    ...(leftOver > 0 ? [{ ...LEFT_OVER, amount: leftOver }] : []),
  ].filter((slice) => slice.amount > 0);
  // Shares are of income, or of spending when it's more than income.
  const chartTotal = Math.max(income, spending);
  const shareBase = income > 0 ? income : spending;
  // Green when income is more than spending, red and negative when it's less.
  const netCashFlow = {
    value: `${leftOver < 0 ? "-" : ""}${formatCurrency(Math.abs(leftOver), { cents: false })}`,
    tone: leftOver < 0 ? "danger" : leftOver > 0 ? "positive" : undefined,
  };
  const shareOf = income > 0 ? "income" : "spending";

  function openChartCategory(key) {
    setOpenCategory(key);
    setHovered(null);
  }

  // What the chart shows: the whole budget, or one account category's items as shares of that category.
  const opened = accountSlices.find((slice) => slice.key === openCategory && slice.amount > 0);
  let chart;
  if (opened) {
    const itemSlices = expenses[opened.key]
      .map((item, index) => ({
        key: item.id,
        label: item.name,
        color: ITEM_COLORS[index % ITEM_COLORS.length],
        amount: item.amount,
        group: "items",
      }))
      .filter((slice) => slice.amount > 0);
    const hoveredItem = itemSlices.find((slice) => slice.key === hovered);
    chart = {
      slices: itemSlices,
      total: opened.amount,
      shareBase: opened.amount,
      center: hoveredItem
        ? { label: hoveredItem.label, value: formatCurrency(hoveredItem.amount), note: `${percentOf(hoveredItem.amount, opened.amount)} of ${opened.label}` }
        : { label: opened.label, value: formatCurrency(opened.amount), note: `${percentOf(opened.amount, shareBase)} of ${shareOf}` },
      tiles: [
        { label: "Total", value: formatCurrency(opened.amount) },
        { label: itemSlices.length === 1 ? "Item" : "Items", value: String(itemSlices.length) },
        { label: `Share of ${income > 0 ? "Income" : "Spending"}`, value: percentOf(opened.amount, shareBase) },
      ],
    };
  } else {
    const hoveredSlice = slices.find((slice) => slice.key === hovered);
    let center;
    if (hoveredSlice) {
      center = {
        label: hoveredSlice.label,
        value: formatCurrency(hoveredSlice.amount),
        note: `${percentOf(hoveredSlice.amount, shareBase)} of ${shareOf}`,
        tone: hoveredSlice.key === LEFT_OVER.key ? netCashFlow.tone : undefined,
      };
    } else if (income === 0) {
      center = { label: "Spending", value: formatCurrency(spending, { cents: false }) };
    } else {
      center = { label: "Net Cash Flow", ...netCashFlow };
    }
    chart = {
      slices,
      total: chartTotal,
      shareBase,
      center,
      tiles: [
        { label: "Income", value: formatCurrency(income, { cents: false }) },
        { label: "Spending", value: formatCurrency(spending, { cents: false }) },
        { label: "Net Cash Flow", ...netCashFlow },
      ],
    };
  }
  const { center } = chart;

  const legendBelowChart = chart.slices.length > MAX_LEGEND_ROWS_BESIDE_CHART;
  const legend = (
    <ul className={legendBelowChart ? "mt-6 grid grid-cols-2 gap-x-6" : "mt-4"}>
      {chart.slices.map((row) => (
        <LegendRow
          key={row.key}
          row={row}
          share={percentOf(row.amount, chart.shareBase)}
          hovered={hovered}
          onHover={setHovered}
          onSelect={openChartCategory}
          withChevronSlot={!opened}
        />
      ))}
    </ul>
  );

  return (
    <div>
      {header}

      <section className="card mb-6 p-5">
        {opened && (
          <div className="mb-5 flex items-center gap-3">
            <button type="button" onClick={() => openChartCategory(null)} className="btn btn-secondary px-2.5 py-1.5">
              <ArrowLeftIcon size={14} />
              All Spending
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2 font-medium">
              <Swatch color={opened.color} />
              <span className="truncate">{opened.label}</span>
            </div>
            <Link href={opened.href} className="icon-btn" aria-label={`Go to ${opened.label}`}>
              <ArrowUpRightIcon size={14} />
            </Link>
          </div>
        )}

        <div key={opened?.key ?? "all"} className="animate-[fade-in_0.2s_ease-out]">
          <div className="flex items-center gap-8">
            <Donut slices={chart.slices} total={chart.total} hovered={hovered} onHover={setHovered} onSelect={openChartCategory}>
              <div className="max-w-full truncate text-xs text-muted">{center.label}</div>
              <div className={`text-2xl font-semibold tracking-tight ${TONE_CLASSES[center.tone] ?? ""}`}>
                {center.value}
              </div>
              {center.note && <div className="text-xs text-muted">{center.note}</div>}
            </Donut>

            <div className="w-full min-w-0 flex-1">
              <div className="grid grid-cols-3 gap-2">
                {chart.tiles.map((tile) => (
                  <StatTile key={tile.label} {...tile} />
                ))}
              </div>

              {!opened && income > 0 && (
                <div className="mt-4">
                  <ProgressBar share={spending / income} tone={leftOver < 0 ? "danger" : undefined} />
                  <div className="mt-1.5 text-xs tabular-nums text-muted">{percentOf(spending, income)} of income spent</div>
                </div>
              )}

              {!legendBelowChart && legend}
            </div>
          </div>

          {legendBelowChart && legend}
        </div>

        {expenses.missingMonth.length > 0 && (
          <p className="mt-5 border-t border-[var(--border)] pt-4 text-sm text-muted">
            Not counted, because they&apos;re billed yearly with no month picked:{" "}
            {expenses.missingMonth.map((item, index) => (
              <span key={item.id}>
                {index > 0 && ", "}
                <Link href={item.href} className="text-link">{item.name}</Link>
              </span>
            ))}
            . Edit them to add one.
          </p>
        )}
      </section>

      <div className="mb-6 flex flex-col gap-6">
        <IncomeStreamList
          streams={incomeStreams}
          bankAccounts={bankAccounts}
          onAdd={() => openIncomeModal(null)}
          onTogglePaused={toggleStreamPaused}
          onEdit={openIncomeModal}
        />
        <AmountList
          title="Additional Expenses"
          entries={additionalExpenses}
          emptyText="No additional expenses yet."
          namePlaceholder="e.g. Rent"
          onAdd={(entry) => updateList("additional-expenses", [...additionalExpenses, entry])}
          onEdit={(index, entry) => updateList("additional-expenses", additionalExpenses.map((existing, i) => (i === index ? entry : existing)))}
          onRemove={(index) => updateList("additional-expenses", additionalExpenses.filter((_, i) => i !== index))}
        />
      </div>

      {accountCategories.length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold">From Your Accounts</h2>
          <div className="mt-3 grid grid-cols-2 gap-6">
            {accountCategories.map((category) => (
              <div key={category.key} className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Swatch color={category.color} />
                  <span>{category.label}</span>
                  <Link href={category.href} className="icon-btn -ml-1.5" aria-label={`Go to ${category.label}`}>
                    <ArrowUpRightIcon size={14} />
                  </Link>
                  <span className="ml-auto tabular-nums">{formatCurrency(sum(expenses[category.key].map((item) => item.amount)))}</span>
                </div>
                <ul className="mt-1.5">
                  {expenses[category.key].map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-1 text-sm">
                      <span className="min-w-0 flex-1 truncate text-muted">{item.name}</span>
                      <span className="tabular-nums">{formatCurrency(item.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <AddIncomeStreamModal
        key={`income-${incomeModalKey}`}
        isOpen={isIncomeModalOpen}
        onClose={() => setIsIncomeModalOpen(false)}
        initialData={editingStream}
        onSave={saveStream}
        onDelete={deleteStream}
      />
    </div>
  );
}
