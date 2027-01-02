"use client";

import InfoCard from "@/components/ui/InfoCard";
import DetailSection, { NotesSection } from "@/components/ui/DetailSection";
import { TypeFieldRows } from "@/components/TypeFields";
import LoginDetailRow from "@/components/info/LoginDetailRow";
import { formatCurrency } from "@/lib/formUtils";
import { investmentTypeInfo } from "@/lib/investmentTypes";
import { describeSchedule, holdingName } from "@/lib/recurringInvestments";
import { itemName } from "@/lib/itemNames";

function RecurringInvestmentsSection({ investments, accountType, bankAccounts }) {
    if (investments.length === 0) return null;

    return (
        <DetailSection title={`Recurring ${investmentTypeInfo(accountType).recurring ?? "Investment"}s`}>
            <ul className="detail-list">
                {investments.map((investment) => {
                    const bankAccount = bankAccounts.find((account) => account.id === investment.bankAccount);
                    const details = [describeSchedule(investment, accountType), bankAccount && `from ${itemName("bank-accounts", bankAccount)}`];
                    return (
                        <li key={investment.id} className="flex items-center gap-3 border-b border-[var(--border)] py-1.5 text-sm last:border-b-0">
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{holdingName(investment, accountType)}</div>
                                <div className="truncate text-xs text-muted">{details.filter(Boolean).join(" · ") || "No schedule set"}</div>
                            </div>
                            {investment.amount && <span className="tabular-nums">{formatCurrency(investment.amount)}</span>}
                        </li>
                    );
                })}
            </ul>
        </DetailSection>
    );
}

function InvestmentAccountInfo({ account, bankAccounts = [], onEdit }) {
    return (
        <InfoCard
            image={account.img}
            imageAlt={account.broker}
            title={itemName("investment-accounts", account)}
            subtitle={account.broker}
            tags={[account.type].filter(Boolean)}
            link={account.link}
            onEdit={onEdit}
        >
            <LoginDetailRow username={account.loginUsername} password={account.loginPassword} />
            <TypeFieldRows fields={investmentTypeInfo(account.type).fields} values={account} />
            <RecurringInvestmentsSection investments={account.recurringInvestments || []} accountType={account.type} bankAccounts={bankAccounts} />
            <NotesSection notes={account.notes} />
        </InfoCard>
    );
}

export default InvestmentAccountInfo;
