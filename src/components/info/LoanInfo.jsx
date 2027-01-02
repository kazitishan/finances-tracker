"use client";

import { typeLabel } from "@/components/dropdowns/TypeDropdown";
import { daysUntil, formatCurrency, maskLast4, ordinal } from "@/lib/formUtils";
import InfoCard from "@/components/ui/InfoCard";
import DetailRow from "@/components/ui/DetailRow";
import DetailSection, { NotesSection } from "@/components/ui/DetailSection";
import LoginDetailRow from "@/components/info/LoginDetailRow";
import PaymentMethodCard from "@/components/info/PaymentMethodCard";
import { parseDateString } from "@/lib/recurringInvestments";
import { itemName } from "@/lib/itemNames";
import { amountBorrowed, isFederalStudentLoan, isMortgage, isSubsidized, mortgageCoverage, mortgageSchedule } from "@/lib/loans";

const SUBSIDY_LABELS = { subsidized: "Subsidized", unsubsidized: "Unsubsidized" };

// What's been paid off a mortgage: the amount entered, or else the estimate from its schedule.
function principalPaid(loan) {
    return Number(loan.amountPaid || mortgageSchedule(loan)?.principalPaid || 0);
}

export function amountRemaining(loan) {
    const borrowed = amountBorrowed(loan);
    if (borrowed === null) return null;
    // What's paid on a mortgage is principal only, so its interest isn't added.
    if (isMortgage(loan)) return borrowed - principalPaid(loan);
    return borrowed + Number(loan.interestAmount || 0) - Number(loan.amountPaid || 0);
}

// How much of everything owed on `loans` is paid off, from 0 to 1, leaving out loans whose amount remaining isn't known.
// Null if there's nothing to go by.
export function paidShare(loans) {
    const known = loans.filter((loan) => amountRemaining(loan) !== null);
    const sum = (amounts) => amounts.reduce((total, amount) => total + amount, 0);
    const owed = sum(known.map((loan) => amountBorrowed(loan) + (isMortgage(loan) ? 0 : Number(loan.interestAmount || 0))));
    if (owed <= 0) return null;
    return Math.min(1, Math.max(0, 1 - sum(known.map(amountRemaining)) / owed));
}

// Rounded down, so a loan isn't called 100% paid before it is. The tiny addition keeps 0.29 * 100 from becoming 28.
export const formatPaidShare = (share) => `${Math.floor(share * 100 + 1e-6)}% paid`;

const daysSince = (date) => Math.max(0, -daysUntil(date));

// Simple interest so far: each disbursement accrues daily from its date to today. Payments have no dates, so
// the amount paid is treated as coming off the balance evenly since interest started. Subsidized loans accrue
// nothing before repayment starts, and without that date there's no estimate. Mortgages have no disbursements to go by.
export function estimatedInterest(loan) {
    if (isMortgage(loan)) return null;
    const rate = Number(loan.interestRate) / 100;
    const disbursed = (loan.disbursements || [])
        .map((disbursement) => ({ date: parseDateString(disbursement.date), amount: Number(disbursement.amount) }))
        .filter((disbursement) => disbursement.date && disbursement.amount > 0)
        .sort((a, b) => a.date - b.date);
    if (!rate || disbursed.length === 0) return null;

    const repaymentStart = isSubsidized(loan) ? parseDateString(loan.repaymentStart) : null;
    if (isSubsidized(loan) && !repaymentStart) return null;
    const accruesFrom = (date) => (repaymentStart && repaymentStart > date ? repaymentStart : date);

    // Oldest first; anything disbursed past the amount loaned isn't counted.
    let uncounted = Number(loan.amountLoaned) || Infinity;
    let dollarDays = 0;
    for (const { date, amount } of disbursed) {
        const counted = Math.min(amount, uncounted);
        uncounted -= counted;
        dollarDays += counted * daysSince(accruesFrom(date));
    }
    dollarDays -= (Number(loan.amountPaid || 0) * daysSince(accruesFrom(disbursed[0].date))) / 2;

    return (Math.max(0, dollarDays) * rate) / 365;
}

// The "Payment Method" box for the bank account `paymentMethod` (a bank account id) names, if it still exists.
function LoanPaymentMethod({ paymentMethod, bankAccounts }) {
    const account = bankAccounts.find((account) => account.id === paymentMethod);
    if (!account) return null;
    return (
        <PaymentMethodCard
            image={account.img}
            imageAlt={account.bank}
            name={itemName("bank-accounts", account)}
            detail={account.accountNumber ? maskLast4(account.accountNumber) : null}
        />
    );
}

function DisbursementsSection({ disbursements }) {
    // Rows left blank in the form aren't shown. The rest run oldest first, whatever order they were added in.
    const entered = disbursements
        .filter((disbursement) => disbursement.date || disbursement.amount)
        .sort((a, b) => a.date.localeCompare(b.date));
    if (entered.length === 0) return null;

    return (
        <DetailSection title="Disbursements">
            <ul className="detail-list">
                {entered.map((disbursement) => {
                    const date = parseDateString(disbursement.date);
                    return (
                        <li key={disbursement.id} className="flex items-center gap-3 border-b border-[var(--border)] py-1.5 text-sm last:border-b-0">
                            <span className="min-w-0 flex-1 truncate">
                                {date ? date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "No date"}
                            </span>
                            {disbursement.amount && <span className="tabular-nums">{formatCurrency(disbursement.amount)}</span>}
                        </li>
                    );
                })}
            </ul>
        </DetailSection>
    );
}

// A titled list of { id, name, amount, muted } rows.
function AmountsSection({ title, rows }) {
    return (
        <DetailSection title={title}>
            <ul className="detail-list">
                {rows.map((row) => (
                    <li
                        key={row.id}
                        className={`flex items-center gap-3 border-b border-[var(--border)] py-1.5 text-sm last:border-b-0 ${row.muted ? "text-muted" : ""}`}
                    >
                        <span className="min-w-0 flex-1 truncate">{row.name}</span>
                        {row.amount !== "" && <span className="tabular-nums">{formatCurrency(row.amount)}</span>}
                    </li>
                ))}
            </ul>
        </DetailSection>
    );
}

// Who pays what toward a mortgage each month.
function ContributionsSection({ loan }) {
    const { own, gap } = mortgageCoverage(loan);
    const others = (loan.contributions || []).filter((contribution) => contribution.name || contribution.amount);
    if (others.length === 0 && !loan.personalContribution) return null;

    const rows = [
        own !== null && { id: "own", name: "You", amount: own },
        ...others.map((contribution) => ({ ...contribution, name: contribution.name || "Unnamed" })),
        gap > 0 && { id: "gap", name: "Not covered", amount: gap, muted: true },
    ].filter(Boolean);

    return <AmountsSection title="Monthly Contributions" rows={rows} />;
}

// `group` is the loan group it's paid through, if any. Then it's a row inside the group's card, which shows the one
// payment and payment method that stand in for the loan's own. `bankAccounts` are the user's, to show the payment method.
function LoanInfo({ loan, group, bankAccounts = [], onEdit }) {
    const typeName = typeLabel(loan.type, loan.otherType);
    const subsidyName = isFederalStudentLoan(loan) ? SUBSIDY_LABELS[loan.subsidy] : null;
    const formatAmount = (amount) => (amount ? formatCurrency(amount) : null);
    const mortgage = isMortgage(loan);
    const schedule = mortgageSchedule(loan);
    const isEstimate = !loan.amountPaid && schedule?.principalPaid !== undefined;
    const paid = mortgage ? principalPaid(loan) : loan.amountPaid;
    const paidLabel = mortgage ? `Principal Paid${isEstimate ? " (Estimated)" : ""}` : "Amount Paid";
    const downPercent = Number(loan.purchasePrice) > 0 ? Math.round((Number(loan.downPayment) / Number(loan.purchasePrice)) * 1000) / 10 : null;
    const remaining = amountRemaining(loan);
    const share = paidShare([loan]);
    const interest = estimatedInterest(loan);
    const remainingStat = remaining !== null && {
        label: "Amount Remaining",
        value: formatCurrency(remaining),
        caption: group ? null : ["remaining", share !== null && formatPaidShare(share)].filter(Boolean).join(" · "),
        progress: group ? null : share,
        lines: [
            { label: "Amount Loaned", value: formatCurrency(amountBorrowed(loan)) },
            !mortgage && { label: "Interest Amount", value: `+ ${formatCurrency(loan.interestAmount || 0)}` },
            { label: paidLabel, value: `− ${formatCurrency(paid || 0)}` },
        ].filter(Boolean),
    };

    return (
        <InfoCard
            image={loan.img}
            imageAlt={loan.provider}
            title={itemName("loans", loan)}
            subtitle={group ? [typeName, subsidyName].filter(Boolean).join(" · ") : loan.provider}
            tags={group ? [] : [typeName, subsidyName].filter(Boolean)}
            nested={Boolean(group)}
            stat={remainingStat}
            link={loan.link}
            onEdit={onEdit}
        >
            <LoginDetailRow username={loan.loginUsername} password={loan.loginPassword} />
            {mortgage && (
                <>
                    <DetailRow label="Purchase Price" value={formatAmount(loan.purchasePrice)} />
                    <DetailRow
                        label="Down Payment"
                        value={loan.downPayment ? `${formatCurrency(loan.downPayment)}${downPercent !== null ? ` (${downPercent}%)` : ""}` : null}
                    />
                </>
            )}
            <DetailRow label="Interest Rate" value={loan.interestRate ? `${loan.interestRate}%` : null} />
            {mortgage && (
                <>
                    <DetailRow label="Loan Length" value={loan.termYears ? `${loan.termYears} ${Number(loan.termYears) === 1 ? "year" : "years"}` : null} />
                    <DetailRow
                        label="Start Date"
                        value={parseDateString(loan.startDate)?.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
                    />
                    <DetailRow label="Scheduled Payoff" value={schedule?.payoff?.toLocaleDateString(undefined, { month: "long", year: "numeric" })} />
                    <DetailRow label="Estimated Interest Paid" value={isEstimate ? `${formatCurrency(schedule.interestPaid)} so far` : null} />
                    <DetailRow label="Total Interest" value={schedule ? `${formatCurrency(schedule.totalInterest)} over the full length` : null} />
                </>
            )}
            {isSubsidized(loan) && (
                <DetailRow
                    label="Repayment Starts"
                    value={parseDateString(loan.repaymentStart)?.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
                />
            )}
            <DetailRow label="Estimated Interest" value={interest !== null ? `${formatCurrency(interest)} so far` : null} />
            {/* With no amount loaned there's no key stat to show these in. */}
            {!remainingStat && !mortgage && <DetailRow label="Interest Amount" value={formatAmount(loan.interestAmount)} />}
            {!remainingStat && <DetailRow label={paidLabel} value={formatAmount(loan.amountPaid)} />}
            {!group && (
                <>
                    <DetailRow label={mortgage ? "Monthly Mortgage" : "Monthly Payment"} value={loan.monthlyPayment ? `${formatCurrency(loan.monthlyPayment)} / mo` : null} />
                    <DetailRow label="Payments Due" value={loan.paymentDay ? `${ordinal(Number(loan.paymentDay))} of every month` : null} />
                    {mortgage && <ContributionsSection loan={loan} />}
                    <LoanPaymentMethod paymentMethod={loan.paymentMethod} bankAccounts={bankAccounts} />
                </>
            )}
            {!mortgage && <DisbursementsSection disbursements={loan.disbursements || []} />}
            <NotesSection notes={loan.notes} />
        </InfoCard>
    );
}

export default LoanInfo;
