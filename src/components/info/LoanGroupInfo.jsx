"use client";

import { useState } from "react";
import Image from "next/image";
import { formatCurrency, maskLast4, ordinal } from "@/lib/formUtils";
import { NotesSection } from "@/components/ui/DetailSection";
import { ChevronDownIcon, PencilIcon } from "@/components/ui/icons";
import ProgressBar from "@/components/ui/ProgressBar";
import LoanInfo, { amountRemaining, estimatedInterest, formatPaidShare, paidShare } from "@/components/info/LoanInfo";
import { itemName } from "@/lib/itemNames";
import { imageOf } from "@/lib/logos";

// Adds up `amounts`, leaving out nulls (loans the figure isn't known for). Null if none are known.
function totalOf(amounts) {
    const known = amounts.filter((amount) => amount !== null);
    return known.length > 0 ? known.reduce((sum, amount) => sum + amount, 0) : null;
}

// `image` is an optional logo shown before the value.
function Fact({ label, value, detail, image, imageAlt }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="flex items-center gap-1.5 text-sm font-medium tabular-nums" title={value}>
                {image && (
                    <span className="logo-tile shrink-0" style={{ width: "1.25rem", height: "1.25rem", borderRadius: "0.25rem" }}>
                        <Image src={image} alt={imageAlt || ""} width={20} height={20} className="h-full w-full object-cover" />
                    </span>
                )}
                <span className="min-w-0 truncate">
                    {value}
                    {detail && <span className="font-normal text-muted"> {detail}</span>}
                </span>
            </dd>
        </div>
    );
}

// A loan group as one card: its loans' total remaining, the one payment that goes toward all of them, and each loan
// as a row that opens for its details. The header hides and shows the rows, and Edit with them. `loans` are all the group's loans and
// `shownLoans` the ones the page's search and filters leave. `bankAccounts` are the user's, to show the payment method.
function LoanGroupInfo({ group, loans, shownLoans, bankAccounts = [], onEdit, onEditLoan }) {
    const [expanded, setExpanded] = useState(true);

    const name = itemName("loan-groups", group);
    const providers = [...new Set(loans.map((loan) => loan.provider).filter(Boolean))];
    const image = imageOf(loans);
    const remaining = totalOf(loans.map(amountRemaining));
    const share = paidShare(loans);
    const interest = totalOf(loans.map(estimatedInterest));
    const account = bankAccounts.find((account) => account.id === group.paymentMethod);
    const hiddenCount = loans.length - shownLoans.length;

    const facts = [
        group.monthlyPayment && { label: "Monthly Payment", value: formatCurrency(group.monthlyPayment) },
        group.paymentDay && { label: "Payments Due", value: `${ordinal(Number(group.paymentDay))} of every month` },
        account && {
            label: "Payment Method",
            value: itemName("bank-accounts", account),
            detail: account.accountNumber && maskLast4(account.accountNumber),
            image: account.img,
            imageAlt: account.bank,
        },
        interest !== null && { label: "Estimated Interest", value: formatCurrency(interest), detail: "so far" },
    ].filter(Boolean);

    return (
        <section className="card overflow-hidden" aria-label={name}>
            <div className="flex cursor-pointer items-center gap-3 p-4" onClick={() => setExpanded((prev) => !prev)}>
                <div className="logo-tile">
                    {image && <Image src={image} alt={providers[0] || ""} width={40} height={40} className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{name}</h2>
                    <div className="truncate text-sm text-muted">
                        {[`${loans.length} ${loans.length === 1 ? "loan" : "loans"}`, ...providers].join(" · ")}
                    </div>
                </div>
                {remaining !== null && (
                    <div className="key-stat">
                        <div className="key-stat-value text-lg">{formatCurrency(remaining)}</div>
                        <div className="key-stat-label">
                            {["total remaining", share !== null && formatPaidShare(share)].filter(Boolean).join(" · ")}
                        </div>
                        {share !== null && <ProgressBar share={share} className="mt-1.5" />}
                    </div>
                )}
                {expanded && (
                    <div className="card-actions">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onEdit();
                            }}
                            className="icon-btn shrink-0"
                            aria-label={`Edit ${name}`}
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
                    className="icon-btn shrink-0"
                    aria-label={`Toggle loans in ${name}`}
                    aria-expanded={expanded}
                >
                    <span
                        className="block transition-transform duration-200"
                        style={{ transform: expanded ? "rotate(180deg)" : "none" }}
                    >
                        <ChevronDownIcon />
                    </span>
                </button>
            </div>

            {facts.length > 0 && (
                <dl className="mx-4 mb-4 flex justify-between gap-4 rounded-xl bg-[var(--surface-hover)] px-3 py-2.5">
                    {facts.map((fact) => (
                        <Fact key={fact.label} {...fact} />
                    ))}
                </dl>
            )}

            <div className="expand" data-open={expanded}>
                <div inert={!expanded}>
                    {shownLoans.map((loan) => (
                        <LoanInfo key={loan.id} loan={loan} group={group} onEdit={() => onEditLoan(loan)} />
                    ))}
                    {(loans.length === 0 || hiddenCount > 0) && (
                        <p className="border-t border-[var(--border)] px-4 py-3 text-sm text-muted">
                            {loans.length === 0
                                ? "No loans in this group yet. Edit it to add some."
                                : `${hiddenCount} more ${hiddenCount === 1 ? "loan doesn't" : "loans don't"} match`}
                        </p>
                    )}
                    {group.notes && (
                        <div className="border-t border-[var(--border)] p-4">
                            <NotesSection notes={group.notes} />
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

export default LoanGroupInfo;
