"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useUrlFilters } from "@/components/useUrlFilters";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import { NoMatches } from "@/components/ui/SearchInput";
import { daysUntil, formatCurrency, formatDaysUntil, matchesSearch, nextBillingDate, nextBusinessDaysAfter, nextInterestDate, nextOccurrence } from "@/lib/formUtils";
import { isEstimated, nextPayday, split401k } from "@/lib/incomeStreams";
import { investmentTypeInfo } from "@/lib/investmentTypes";
import { allRecurringInvestments, investmentName, nextInvestmentDate } from "@/lib/recurringInvestments";
import { getUserInfo } from "@/util/getUserInfo";
import { itemName } from "@/lib/itemNames";
import { nextScoreReminder } from "@/lib/creditScores";
import { nextTaxDay } from "@/lib/taxInfo";
import { loanPayments as loanPaymentsOf } from "@/lib/loans";
import { FileTextIcon, GaugeIcon } from "@/components/ui/icons";

// Money coming in. Reminders aren't money at all. Every other type is money going out, which the filter calls Expenses.
const INCOMING_TYPES = ["Income Streams", "Interest Payments"];
const REMINDER_TYPES = ["Credit Score", "Taxes"];

// The list's sections, by how many days away a payment is at most.
const SECTIONS = [
  { title: "Next 7 Days", maxDays: 7 },
  { title: "Within 30 Days", maxDays: 30 },
  { title: "Later", maxDays: Infinity },
];

// `payments` split into SECTIONS, leaving out empty ones.
function sectionsOf(payments) {
  return SECTIONS.map((section, index) => {
    const after = index === 0 ? -1 : SECTIONS[index - 1].maxDays;
    return { ...section, payments: payments.filter(({ days }) => days > after && days <= section.maxDays) };
  }).filter((section) => section.payments.length > 0);
}

function showGroup(payment) {
  if (REMINDER_TYPES.includes(payment.type)) return "Reminders";
  return INCOMING_TYPES.includes(payment.type) ? "Payments" : "Expenses";
}

function buildPayments(cards, subscriptions, bankAccounts, loans, loanGroups, policies, investmentAccounts, utilities, userInfo) {
  const paychecks = userInfo["income-streams"].filter((stream) => !stream.paused).map((stream) => ({
    id: `paycheck-${stream.id}`,
    kind: "Paycheck",
    type: "Income Streams",
    href: "/budgeting",
    name: stream.name,
    image: "/income/suitcase.svg",
    amount: stream.paycheckAmount && !isEstimated(stream) ? formatCurrency(split401k(stream, Number(stream.paycheckAmount)).takeHome) : null,
    date: nextPayday(stream),
  }));

  const cardPayments = cards
    .map((card) => ({
      id: `card-${card.id}`,
      kind: "Credit card payment",
      type: "Credit Cards",
      href: "/expenses/credit-cards",
      name: itemName("credit-cards", card),
      image: card.img,
      date: nextOccurrence(card.dueDate),
    }));

  const statementClosings = cards.map((card) => ({
    id: `statement-${card.id}`,
    kind: "Statement closing",
    type: "Credit Cards",
    href: "/expenses/credit-cards",
    name: itemName("credit-cards", card),
    image: card.img,
    date: nextBusinessDaysAfter(card.dueDate, card.statementClosingDays),
  }));

  const annualFeePayments = cards
    .filter((card) => Number(card.annualFee) > 0 && card.renewalMonth)
    .map((card) => ({
      id: `annual-fee-${card.id}`,
      kind: "Annual fee",
      type: "Annual Fees",
      href: "/expenses/credit-cards",
      name: itemName("credit-cards", card),
      image: card.img,
      amount: formatCurrency(card.annualFee),
      date: nextOccurrence(card.renewalDay, card.renewalMonth),
    }));

  const subscriptionPayments = subscriptions
    .filter((subscription) => !subscription.paused)
    .map((subscription) => ({
      id: `subscription-${subscription.id}`,
      kind: "Subscription payment",
      type: "Subscriptions",
      href: "/expenses/subscriptions",
      name: itemName("subscriptions", subscription),
      image: subscription.img,
      amount: subscription.cost ? formatCurrency(subscription.cost) : null,
      date: nextBillingDate(subscription),
    }));

  const interestPayments = bankAccounts.map((account) => ({
    id: `interest-${account.id}`,
    kind: "Interest payment",
    type: "Interest Payments",
    href: "/accounts/bank-accounts",
    name: itemName("bank-accounts", account),
    image: account.img,
    date: nextInterestDate(account.interestPaymentDate),
  }));

  // One row per loan group (its payment covers all of its loans), then one per loan in no group.
  const loanPayments = loanPaymentsOf(loans, loanGroups).map((payment) => ({
    id: `loan-${payment.id}`,
    kind: "Loan payment",
    type: "Loans",
    href: "/expenses/loans",
    name: payment.name,
    image: payment.img,
    amount: payment.monthlyPayment ? formatCurrency(payment.monthlyPayment) : null,
    date: nextOccurrence(payment.paymentDay),
  }));

  const insurancePayments = policies.map((policy) => ({
    id: `insurance-${policy.id}`,
    kind: "Insurance payment",
    type: "Insurance",
    href: "/expenses/insurance",
    name: itemName("insurance", policy),
    image: policy.img,
    amount: policy.premium ? formatCurrency(policy.premium) : null,
    date: nextBillingDate(policy),
  }));

  const utilityPayments = utilities.map((utility) => ({
    id: `utility-${utility.id}`,
    kind: "Utility payment",
    type: "Utilities",
    href: "/expenses/utilities",
    name: itemName("utilities", utility),
    image: utility.img,
    amount: utility.cost ? formatCurrency(utility.cost) : null,
    date: nextBillingDate(utility),
  }));

  const investmentPayments = allRecurringInvestments(investmentAccounts).map(({ investment, account }) => ({
    id: `investment-${investment.id}`,
    kind: investmentTypeInfo(account.type).recurring === "Contribution" ? "Recurring contribution" : "Recurring investment",
    type: "Investments",
    href: "/accounts/investing",
    name: investmentName(investment, account),
    image: account.img,
    amount: investment.amount ? formatCurrency(investment.amount) : null,
    date: nextInvestmentDate(investment, account.type),
  }));

  // At most one: the next first or last of a month whose FICO score hasn't been entered yet.
  const creditScoreReminders = [{
    id: "credit-score-reminder",
    kind: "Reminder",
    type: "Credit Score",
    href: "/expenses/credit-cards",
    name: "Enter your FICO score",
    icon: GaugeIcon,
    date: nextScoreReminder(userInfo["credit-score-reminder"], userInfo["credit-scores"] ?? []),
  }];

  // Always shown: the next Tax Day, for the year before it. It links to the Taxes page's predicted forms.
  const taxDay = nextTaxDay();
  const taxReminders = [{
    id: "tax-day",
    kind: "Tax Day",
    type: "Taxes",
    href: "/taxes",
    name: `File your ${taxDay.getFullYear() - 1} taxes`,
    icon: FileTextIcon,
    date: taxDay,
  }];

  return [...paychecks, ...creditScoreReminders, ...taxReminders, ...cardPayments, ...statementClosings, ...annualFeePayments, ...subscriptionPayments, ...interestPayments, ...loanPayments, ...insurancePayments, ...utilityPayments, ...investmentPayments]
    .filter((payment) => payment.date)
    .map((payment) => ({ ...payment, days: daysUntil(payment.date) }))
    .sort((a, b) => a.days - b.days);
}

// Money coming in is green with a plus. The pill has a set width, so amounts line up from row to row.
function PaymentRow({ payment }) {
  const incoming = INCOMING_TYPES.includes(payment.type);

  return (
    <Link href={payment.href} className="card flex items-center gap-3 p-4">
      <div className={`logo-tile${payment.icon ? " bg-[var(--surface-hover)] text-muted" : ""}`}>
        {payment.icon && <payment.icon size={20} />}
        {payment.image && (
          <Image src={payment.image} alt="" width={40} height={40} className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{payment.name}</div>
        <div className="truncate text-sm text-muted">
          {payment.kind} · {payment.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
        </div>
      </div>
      {payment.amount && (
        <span className={`shrink-0 font-semibold tabular-nums ${incoming ? "text-[var(--accent)]" : ""}`}>
          {incoming && "+"}
          {payment.amount}
        </span>
      )}
      <span
        className={`pill min-w-24 justify-center ${
          payment.days <= 3
            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
            : "bg-[var(--surface-hover)] text-muted"
        }`}
      >
        {formatDaysUntil(payment.days)}
      </span>
    </Link>
  );
}

function Home() {
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/credit-cards").then((res) => res.json()),
      fetch("/api/subscriptions").then((res) => res.json()),
      fetch("/api/bank-accounts").then((res) => res.json()),
      fetch("/api/loans").then((res) => res.json()),
      fetch("/api/loan-groups").then((res) => res.json()),
      fetch("/api/insurance").then((res) => res.json()),
      fetch("/api/investment-accounts").then((res) => res.json()),
      fetch("/api/utilities").then((res) => res.json()),
      getUserInfo(),
    ]).then(([cards, subscriptions, bankAccounts, loans, loanGroups, policies, investmentAccounts, utilities, userInfo]) => {
      setPayments(buildPayments(cards, subscriptions, bankAccounts, loans, loanGroups, policies, investmentAccounts, utilities, userInfo));
      setLoaded(true);
    });
  }, []);

  const filters = useUrlFilters(payments, [
    {
      key: "show",
      label: "Show",
      getValue: showGroup,
      sub: { key: "type", getValue: (payment) => payment.type },
    },
  ]);

  const filteredPayments = payments.filter((payment) =>
    filters.matches(payment) && matchesSearch([payment.name, payment.kind], search)
  );

  return (
    <div>
      <PageHeader
        title="Home"
        count={loaded ? payments.length : null}
        shownCount={filteredPayments.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search…"
        filters={filters}
      />

      {loaded && payments.length === 0 && <EmptyState>Nothing coming up.</EmptyState>}
      {payments.length > 0 && filteredPayments.length === 0 && <NoMatches query={search} />}

      <div className="flex flex-col gap-6">
        {sectionsOf(filteredPayments).map((section) => (
          <section key={section.title}>
            <h2 className="mb-2 text-sm font-semibold">{section.title}</h2>
            <div className="flex flex-col gap-3">
              {section.payments.map((payment) => (
                <PaymentRow key={payment.id} payment={payment} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  // useUrlFilters reads the URL's search params, which needs a Suspense boundary.
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
