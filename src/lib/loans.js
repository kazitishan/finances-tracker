// Which federal student loan rules apply to a loan, and how loans are grouped to be paid together. Used by the
// loan form and card, the Loans page, Home, Budgeting and the Taxes page.

import { itemName } from "@/lib/itemNames";
import { imageOf } from "@/lib/logos";
import { parseDateString } from "@/lib/recurringInvestments";

export const FEDERAL_STUDENT_AID = "Federal Student Aid";

// The subsidized/unsubsidized field only exists for federal student loans.
export function isFederalStudentLoan(loan) {
    return loan.type === "Student Loans" && loan.provider === FEDERAL_STUDENT_AID;
}

// On a subsidized federal loan the government pays the interest until repayment starts.
export function isSubsidized(loan) {
    return isFederalStudentLoan(loan) && loan.subsidy === "subsidized";
}

export function isMortgage(loan) {
    return loan.type === "Mortgage";
}

// What was borrowed, or null if it isn't known. For a mortgage that's the purchase price less the down payment.
export function amountBorrowed(loan) {
    if (!isMortgage(loan)) return loan.amountLoaned ? Number(loan.amountLoaned) : null;
    if (!loan.purchasePrice) return null;
    return Math.max(0, Number(loan.purchasePrice) - Number(loan.downPayment || 0));
}

const toCents = (amount) => Math.round(amount * 100) / 100;

// How many monthly payments have come due from `start`, the first one, through `asOf`. A payment due on a day the
// month doesn't have is due on its last day.
function paymentsDue(start, asOf) {
    const monthsApart = (asOf.getFullYear() - start.getFullYear()) * 12 + asOf.getMonth() - start.getMonth();
    const lastDay = new Date(asOf.getFullYear(), asOf.getMonth() + 1, 0).getDate();
    return Math.max(0, monthsApart + (asOf.getDate() >= Math.min(start.getDate(), lastDay) ? 1 : 0));
}

// A fixed-rate mortgage paid off on schedule with equal monthly payments: { payment, totalInterest }, and with a start
// date { principalPaid, interestPaid } through `asOf` (today by default) and the `payoff` month. Null unless the price, rate and length are known.
// It knows nothing of extra or missed payments.
export function mortgageSchedule(loan, asOf = new Date()) {
    const borrowed = isMortgage(loan) ? amountBorrowed(loan) : null;
    const count = Math.round(Number(loan.termYears) * 12);
    if (!borrowed || !loan.interestRate || !(count > 0)) return null;

    const rate = Number(loan.interestRate) / 100 / 12;
    const payment = rate ? (borrowed * rate) / (1 - (1 + rate) ** -count) : borrowed / count;
    const schedule = { payment, totalInterest: payment * count - borrowed };

    const start = parseDateString(loan.startDate);
    if (!start) return schedule;
    const made = Math.min(count, paymentsDue(start, asOf));
    const growth = (1 + rate) ** made;
    const principalPaid = rate ? (payment / rate - borrowed) * (growth - 1) : payment * made;
    return {
        ...schedule,
        principalPaid: toCents(principalPaid),
        interestPaid: toCents(payment * made - principalPaid),
        payoff: new Date(start.getFullYear(), start.getMonth() + count - 1, 1),
    };
}

// The interest in the payments due during `year`, all of it even if the year isn't over. Null if the schedule or its
// start date isn't known.
export function mortgageInterestInYear(loan, year) {
    const byYearEnd = mortgageSchedule(loan, new Date(year, 11, 31))?.interestPaid;
    if (byYearEnd === undefined) return null;
    return toCents(byYearEnd - mortgageSchedule(loan, new Date(year - 1, 11, 31)).interestPaid);
}

// Whether the principal paid that was entered covers everything borrowed.
export function isMortgagePaidOff(loan) {
    const borrowed = amountBorrowed(loan);
    return Boolean(borrowed) && Number(loan.amountPaid) >= borrowed;
}

// Who covers a mortgage's monthly payment: `own` is the user's part (what the other contributions leave, if they
// didn't enter one; null if there's nothing to go on), and `gap` is what no one covers, negative if it's over-covered.
export function mortgageCoverage(loan) {
    const payment = Number(loan.monthlyPayment) || 0;
    const others = (loan.contributions || []).reduce((sum, contribution) => sum + (Number(contribution.amount) || 0), 0);
    let own = null;
    if (loan.personalContribution) own = Number(loan.personalContribution) || 0;
    else if (payment) own = toCents(Math.max(0, payment - others));
    return { own, gap: payment ? toCents(payment - others - own) : 0 };
}

// What the user pays toward a loan each month: all of it, or just their part of a mortgage.
export function ownMonthlyPayment(loan) {
    return isMortgage(loan) ? mortgageCoverage(loan).own : loan.monthlyPayment;
}

// A loan group is several loans paid off with one monthly payment, e.g. federal student loans billed together:
// { id, name, loans: [loan ids], monthlyPayment, paymentDay, notes }. A loan is in at most one group; if a
// hand-edited file lists it in two, the first one counts. Ids of deleted loans are ignored.
// Returns each group with its loans (in the loans' own order), and the loans in no group.
export function groupLoans(loans, groups) {
    const groupIdOf = new Map();
    for (const group of groups) {
        for (const id of group.loans || []) if (!groupIdOf.has(id)) groupIdOf.set(id, group.id);
    }
    return {
        grouped: groups.map((group) => ({ group, loans: loans.filter((loan) => groupIdOf.get(loan.id) === group.id) })),
        ungrouped: loans.filter((loan) => !groupIdOf.has(loan.id)),
    };
}

// The group each loan is in, by loan id.
export function groupsByLoan(loans, groups) {
    return new Map(groupLoans(loans, groups).grouped.flatMap(({ group, loans }) => loans.map((loan) => [loan.id, group])));
}

// The groups and the loans in no group as one list, in the order the Loans page shows them: { group, loans } or { loan }.
// A group sits where its first loan is, so the loans' own order places the groups too. Groups with no loans go last.
export function loanEntries(loans, groups) {
    const { grouped } = groupLoans(loans, groups);
    const entryOf = new Map(grouped.flatMap((entry) => entry.loans.map((loan) => [loan.id, entry])));
    const entries = new Set(loans.map((loan) => entryOf.get(loan.id) ?? { loan }));
    return [...entries, ...grouped.filter((entry) => entry.loans.length === 0)];
}

// What gets paid each month: one payment per group and one per loan in no group, in loanEntries() order, as
// { id, name, img, monthlyPayment, paymentDay }. A grouped loan's own monthly payment and payment day are
// ignored, since the group's payment covers it, and a mortgage counts only the user's part. A group with no loans left has nothing to pay.
export function loanPayments(loans, groups) {
    return loanEntries(loans, groups)
        .filter((entry) => entry.loan || entry.loans.length > 0)
        .map(({ group, loans: groupedLoans, loan }) => {
            const payer = group ?? loan;
            return {
                id: payer.id,
                name: itemName(group ? "loan-groups" : "loans", payer),
                img: group ? imageOf(groupedLoans) : loan.img,
                monthlyPayment: group ? group.monthlyPayment : ownMonthlyPayment(loan),
                paymentDay: payer.paymentDay,
            };
        });
}
