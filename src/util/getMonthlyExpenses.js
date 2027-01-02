import { allRecurringInvestments, investedInMonth, investmentName } from "@/lib/recurringInvestments";
import { itemName } from "@/lib/itemNames";
import { loanPayments } from "@/lib/loans";

// What a subscription, utility or insurance policy charging `amount` costs in `month` ("01"-"12"): monthly ones
// every month, yearly ones only in the month they're billed.
function billedCost(item, amount, month) {
    if (item.billingCycle === "year" && item.billingMonth !== month) return 0;
    return Number(amount) || 0;
}

async function getItems(category) {
    const res = await fetch(`/api/${category}`);
    if (!res.ok) throw new Error(`Couldn't load ${category}: ${res.status}`);
    return res.json();
}

// What each subscription, loan (or loan group), insurance policy, utility, recurring investment and card annual fee costs in the
// month of `date` (this month by default), as { id, name, amount } lists. Items that cost nothing that month, or
// have no cost entered, are left out, and so are paused subscriptions. `missingMonth` lists the yearly ones that are
// never counted because they have no month picked, as { id, name, href }.
export async function getMonthlyExpenses(date = new Date()) {
    const [subscriptions, loans, loanGroups, insurance, utilities, investmentAccounts, creditCards] = await Promise.all(
        ["subscriptions", "loans", "loan-groups", "insurance", "utilities", "investment-accounts", "credit-cards"].map(getItems)
    );
    const withCost = (items) => items.filter((item) => item.amount > 0);
    const activeSubscriptions = subscriptions.filter((subscription) => !subscription.paused);
    const missingMonth = (category, href, items, costField, monthField) => items
        .filter((item) => (monthField === "renewalMonth" || item.billingCycle === "year") && !item[monthField] && Number(item[costField]) > 0)
        .map((item) => ({ id: item.id, name: itemName(category, item), href }));
    const month = String(date.getMonth() + 1).padStart(2, "0");

    return {
        subscriptions: withCost(activeSubscriptions.map((subscription) => ({
            id: subscription.id,
            name: itemName("subscriptions", subscription),
            amount: billedCost(subscription, subscription.cost, month),
        }))),
        // A loan group is one item: its payment replaces its loans' own.
        loans: withCost(loanPayments(loans, loanGroups).map((payment) => ({
            id: payment.id,
            name: payment.name,
            amount: Number(payment.monthlyPayment) || 0,
        }))),
        insurance: withCost(insurance.map((policy) => ({
            id: policy.id,
            name: itemName("insurance", policy),
            amount: billedCost(policy, policy.premium, month),
        }))),
        utilities: withCost(utilities.map((utility) => ({
            id: utility.id,
            name: itemName("utilities", utility),
            amount: billedCost(utility, utility.cost, month),
        }))),
        investments: withCost(allRecurringInvestments(investmentAccounts).map(({ investment, account }) => ({
            id: investment.id,
            name: investmentName(investment, account),
            amount: investedInMonth(investment, account.type, date),
        }))),
        annualFees: withCost(creditCards.map((card) => ({
            id: card.id,
            name: itemName("credit-cards", card),
            amount: card.renewalMonth === month ? Number(card.annualFee) || 0 : 0,
        }))),
        missingMonth: [
            ...missingMonth("subscriptions", "/expenses/subscriptions", activeSubscriptions, "cost", "billingMonth"),
            ...missingMonth("insurance", "/expenses/insurance", insurance, "premium", "billingMonth"),
            ...missingMonth("utilities", "/expenses/utilities", utilities, "cost", "billingMonth"),
            ...missingMonth("credit-cards", "/expenses/credit-cards", creditCards, "annualFee", "renewalMonth"),
        ],
    };
}
