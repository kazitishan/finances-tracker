"use client";

import { formatCurrency, ordinal } from "@/lib/formUtils";
import InfoCard from "@/components/ui/InfoCard";
import DetailRow from "@/components/ui/DetailRow";
import { NotesSection } from "@/components/ui/DetailSection";
import { amountRemaining, estimatedInterest, LoanPaymentMethod } from "@/components/info/LoanInfo";
import { itemName } from "@/lib/itemNames";
import { imageOf } from "@/lib/logos";

// A loan group's card: its loans' amounts remaining added up, and the one payment that goes toward all of them.
// `loans` are the group's loans; the Loans page shows their own cards under this one. `bankAccounts` are the
// user's, to show the payment method.
function LoanGroupInfo({ group, loans, bankAccounts = [], onEdit }) {
    const providers = [...new Set(loans.map((loan) => loan.provider).filter(Boolean))];
    const subtitle = [`${loans.length} ${loans.length === 1 ? "loan" : "loans"}`, ...providers].join(" · ");

    // Loans with no amount loaned have no amount remaining, so they're left out of the total.
    const withRemaining = loans
        .map((loan) => ({ loan, remaining: amountRemaining(loan) }))
        .filter(({ remaining }) => remaining !== null);
    const remainingStat = withRemaining.length > 0 && {
        label: "Amount Remaining",
        value: formatCurrency(withRemaining.reduce((sum, { remaining }) => sum + remaining, 0)),
        caption: "remaining",
        lines: withRemaining.map(({ loan, remaining }) => ({ label: itemName("loans", loan), value: formatCurrency(remaining) })),
    };

    const interests = loans.map(estimatedInterest).filter((interest) => interest !== null);
    const interest = interests.length > 0 ? interests.reduce((sum, value) => sum + value, 0) : null;

    return (
        <InfoCard
            image={imageOf(loans)}
            imageAlt={providers[0]}
            title={itemName("loan-groups", group)}
            subtitle={subtitle}
            tags={["Group"]}
            stat={remainingStat}
            onEdit={onEdit}
        >
            <DetailRow label="Monthly Payment" value={group.monthlyPayment ? `${formatCurrency(group.monthlyPayment)} / mo` : null} />
            <DetailRow label="Payments Due" value={group.paymentDay ? `${ordinal(Number(group.paymentDay))} of every month` : null} />
            <DetailRow label="Estimated Interest" value={interest !== null ? `${formatCurrency(interest)} so far` : null} />
            <LoanPaymentMethod paymentMethod={group.paymentMethod} bankAccounts={bankAccounts} />
            <NotesSection notes={group.notes} />
        </InfoCard>
    );
}

export default LoanGroupInfo;
