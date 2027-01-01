import { ordinal } from "@/lib/formUtils";
import { investmentTypeInfo } from "@/lib/investmentTypes";
import { itemName } from "@/lib/itemNames";

// A recurring investment is saved on its investment account as
// { id, stock, amount, frequency, dayOfWeek, dayOfMonth, startDate, bankAccount }:
// - `stock` is whatever it buys: a stock, fund or coin, depending on the account's type (investmentTypes.js),
// - `dayOfWeek` ("1"-"5", Monday-Friday, and for crypto also "0" Sunday and "6" Saturday) is used by "weekly" and "biweekly",
// - `dayOfMonth` ("1"-"28") by "monthly",
// - `startDate` ("YYYY-MM-DD") by "biweekly", to know which weeks it falls on,
// - `bankAccount` is the id of the bank account it's paid from.
// Weekends are skipped, except on the account types that trade through them (crypto), which is why the functions below
// take the account's type. Market holidays aren't accounted for.

export const investmentFrequencies = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "biweekly", label: "Biweekly" },
    { value: "monthly", label: "Monthly" },
];

export const marketWeekdays = [
    { value: "1", label: "Monday" },
    { value: "2", label: "Tuesday" },
    { value: "3", label: "Wednesday" },
    { value: "4", label: "Thursday" },
    { value: "5", label: "Friday" },
];

// The weekdays an investment in this type of account can go through on.
export function investmentWeekdays(accountType) {
    if (!investmentTypeInfo(accountType).weekends) return marketWeekdays;
    return [...marketWeekdays, { value: "6", label: "Saturday" }, { value: "0", label: "Sunday" }];
}

// Clears a weekend day the account's type doesn't allow, for when the type changes.
export function withAllowedWeekday(investment, accountType) {
    const allowed = !investment.dayOfWeek || investmentWeekdays(accountType).some((day) => day.value === investment.dayOfWeek);
    return allowed ? investment : { ...investment, dayOfWeek: "", startDate: "" };
}

const DAY_MS = 86400000;

function startOfToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function daysBetween(from, to) {
    return Math.round((to - from) / DAY_MS);
}

export function toDateString(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

export function parseDateString(value) {
    const [year, month, day] = (value || "").split("-").map(Number);
    return year && month && day ? new Date(year, month - 1, day) : null;
}

// The next `count` dates (today included) that fall on `weekday` ("0"-"6", Sunday-Saturday).
export function nextWeekdays(weekday, count = 2) {
    const today = startOfToday();
    const first = addDays(today, (Number(weekday) - today.getDay() + 7) % 7);
    return Array.from({ length: count }, (_, index) => addDays(first, index * 7));
}

// Every two weeks needs to know which week it's on. It's saved as `startDate`; this keeps it on the chosen weekday.
export function withStartDate(schedule) {
    if (schedule.frequency !== "biweekly" || !schedule.dayOfWeek) return schedule;
    const start = parseDateString(schedule.startDate);
    if (start && start.getDay() === Number(schedule.dayOfWeek)) return schedule;
    return { ...schedule, startDate: toDateString(nextWeekdays(schedule.dayOfWeek)[0]) };
}

// The next date (today included) that `matches`, looking far enough ahead for any monthly schedule, or null.
export function nextMatchingDate(matches) {
    const today = startOfToday();
    for (let offset = 0; offset < 40; offset++) {
        const date = addDays(today, offset);
        if (matches(date)) return date;
    }
    return null;
}

// How many days in the month of `date` satisfy `matches`.
export function countInMonth(matches, date) {
    const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    let times = 0;
    for (let day = 1; day <= daysInMonth; day++) {
        if (matches(new Date(date.getFullYear(), date.getMonth(), day))) times++;
    }
    return times;
}

// A monthly investment set for a weekend goes through the Monday after, unless it can go through on weekends.
function monthlyDateIn(dayOfMonth, year, month, weekends) {
    const date = new Date(year, month, Number(dayOfMonth));
    if (weekends) return date;
    if (date.getDay() === 6) return addDays(date, 2);
    if (date.getDay() === 0) return addDays(date, 1);
    return date;
}

// Whether the investment goes through on `date`.
export function isInvestmentDay(investment, date, accountType) {
    const weekday = date.getDay();
    const { weekends } = investmentTypeInfo(accountType);
    // Not picked yet is no day at all, not Sunday (0).
    const isChosenWeekday = Boolean(investment.dayOfWeek) && weekday === Number(investment.dayOfWeek);
    switch (investment.frequency) {
        case "daily":
            return weekends || (weekday >= 1 && weekday <= 5);
        case "weekly":
            return isChosenWeekday;
        case "biweekly": {
            const start = parseDateString(investment.startDate);
            return Boolean(start) && isChosenWeekday && daysBetween(start, date) % 14 === 0;
        }
        case "monthly":
            return Boolean(Number(investment.dayOfMonth))
                && daysBetween(monthlyDateIn(investment.dayOfMonth, date.getFullYear(), date.getMonth(), weekends), date) === 0;
        default:
            return false;
    }
}

// The next date (today included) the investment goes through, or null if its schedule isn't filled in.
export function nextInvestmentDate(investment, accountType) {
    return nextMatchingDate((date) => isInvestmentDay(investment, date, accountType));
}

// What the investment puts in during the month of `date`: its amount times how many times it goes through that month.
export function investedInMonth(investment, accountType, date = new Date()) {
    const amount = Number(investment.amount) || 0;
    return amount * countInMonth((day) => isInvestmentDay(investment, day, accountType), date);
}

// "Every market day" ("Every day" for crypto), "Every Monday", "Every other Friday", "15th of every month", or "" if incomplete.
export function describeSchedule(investment, accountType) {
    const weekday = investmentWeekdays(accountType).find((day) => day.value === String(investment.dayOfWeek))?.label;
    switch (investment.frequency) {
        case "daily":
            return investmentTypeInfo(accountType).weekends ? "Every day" : "Every market day";
        case "weekly":
            return weekday ? `Every ${weekday}` : "";
        case "biweekly":
            return weekday ? `Every other ${weekday}` : "";
        case "monthly":
            return investment.dayOfMonth ? `${ordinal(Number(investment.dayOfMonth))} of every month` : "";
        default:
            return "";
    }
}

// Every recurring investment across `accounts`, each with the account it's made into.
export function allRecurringInvestments(accounts) {
    return accounts.flatMap((account) =>
        (account.recurringInvestments || []).map((investment) => ({ investment, account }))
    );
}

// What the investment buys, or just "Contribution" when the account's type has nothing to name or it's left blank.
export function holdingName(investment, accountType) {
    const { holding, recurring } = investmentTypeInfo(accountType);
    if (holding && investment.stock) return investment.stock;
    return holding && recurring === "Investment" ? `Unnamed ${holding.label}` : "Contribution";
}

export function investmentName(investment, account) {
    return `${holdingName(investment, account.type)} · ${itemName("investment-accounts", account)}`;
}
