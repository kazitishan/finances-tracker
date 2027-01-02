export const months = [
    { value: "01", label: "January" },
    { value: "02", label: "February" },
    { value: "03", label: "March" },
    { value: "04", label: "April" },
    { value: "05", label: "May" },
    { value: "06", label: "June" },
    { value: "07", label: "July" },
    { value: "08", label: "August" },
    { value: "09", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
];

const currentYear = new Date().getFullYear();
export const years = [];
for (let year = currentYear; year <= 2099; year++) {
    years.push(year);
}

export const pastYears = [];
for (let year = currentYear; year >= currentYear - 50; year--) {
    pastYears.push(year);
}

export function accountAgeInMonths(month, year) {
    if (!month || !year) return null;
    const now = new Date();
    const openDate = new Date(Number(year), Number(month) - 1, 1);
    return Math.max(
        0,
        (now.getFullYear() - openDate.getFullYear()) * 12 + (now.getMonth() - openDate.getMonth())
    );
}

export function formatMonthsAge(totalMonths) {
    const ageYears = Math.floor(totalMonths / 12);
    const ageMonths = Math.round(totalMonths % 12);
    const parts = [];
    if (ageYears > 0) parts.push(`${ageYears} year${ageYears !== 1 ? "s" : ""}`);
    if (ageMonths > 0 || ageYears === 0) parts.push(`${ageMonths} month${ageMonths !== 1 ? "s" : ""}`);
    return `${parts.join(", ")} old`;
}

export function formatAccountAge(month, year) {
    const totalMonths = accountAgeInMonths(month, year);
    if (totalMonths === null) return "";
    return formatMonthsAge(totalMonths);
}

export function ordinal(day) {
    if (day % 10 === 1 && day % 100 !== 11) return `${day}st`;
    if (day % 10 === 2 && day % 100 !== 12) return `${day}nd`;
    if (day % 10 === 3 && day % 100 !== 13) return `${day}rd`;
    return `${day}th`;
}

// "$1,234.56", or "$1,234" with { cents: false }.
export function formatCurrency(amount, { cents = true } = {}) {
    const digits = cents ? 2 : 0;
    return `$${Number(amount).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

// "A", "A and B", "A, B and C", or "A, B and 3 others".
export function formatNames(names) {
    if (names.length <= 2) return names.join(" and ");
    if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
    return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

// Case-insensitive match of `query` against any of `fields`; an empty query matches everything.
export function matchesSearch(fields, query) {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return fields.filter(Boolean).join(" ").toLowerCase().includes(needle);
}

// "expired", "soon" (within 60 days), or null. Cards are valid through their expiry month.
export function expiryStatus(expMonth, expYear) {
    if (!expMonth || !expYear) return null;
    const lastValidDay = new Date(Number(expYear), Number(expMonth), 0);
    const daysLeft = daysUntil(lastValidDay);
    if (daysLeft < 0) return "expired";
    if (daysLeft <= 60) return "soon";
    return null;
}

export const dueDates = [];
for (let day = 1; day <= 28; day++) {
    dueDates.push({ value: day, label: `${ordinal(day)} of every month` });
}

export const inputClasses = "field";

export function onlyDigits(value) {
    return value.replace(/\D/g, "");
}

export function onlyDecimal(value) {
    const cleaned = value.replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    if (parts.length <= 2) return cleaned;
    return `${parts[0]}.${parts.slice(1).join("")}`;
}

// onlyDecimal, with at most two decimal places. A leading "." becomes "0." so the value is always a number.
export function onlyPrice(value) {
    const [whole, cents] = onlyDecimal(value).split(".");
    return cents === undefined ? whole : `${whole || "0"}.${cents.slice(0, 2)}`;
}

// A link typed by hand as a full URL: "amazon.com" without a scheme would point back into the app.
export function linkHref(link) {
    return /^https?:\/\//i.test(link) ? link : `https://${link}`;
}

export function maskLast4(value) {
    if (!value) return "";
    if (value.length <= 4) return value;
    return `•••• ${value.slice(-4)}`;
}

export function maskAll(value) {
    if (!value) return "";
    return "•".repeat(value.length);
}

export function groupFromRight(value) {
    if (!value) return "";
    const firstGroupLen = value.length % 4 || 4;
    const groups = [value.slice(0, firstGroupLen)];
    for (let i = firstGroupLen; i < value.length; i += 4) {
        groups.push(value.slice(i, i + 4));
    }
    return groups.join(" ");
}

export function stripSpacesOnCopy(e) {
    const { selectionStart, selectionEnd, value } = e.target;
    const selected = value.slice(selectionStart, selectionEnd);
    e.clipboardData.setData("text/plain", selected.replace(/\s/g, ""));
    e.preventDefault();
}

function startOfToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Next date (today included) that falls on `day`, optionally in a specific month ("01"-"12").
export function nextOccurrence(day, month) {
    const today = startOfToday();
    const dayNumber = Number(day);
    if (!dayNumber) return null;

    if (month) {
        const monthIndex = Number(month) - 1;
        const thisYear = new Date(today.getFullYear(), monthIndex, dayNumber);
        return thisYear >= today ? thisYear : new Date(today.getFullYear() + 1, monthIndex, dayNumber);
    }

    const thisMonth = new Date(today.getFullYear(), today.getMonth(), dayNumber);
    return thisMonth >= today ? thisMonth : new Date(today.getFullYear(), today.getMonth() + 1, dayNumber);
}

// Next date a subscription, utility or insurance policy is billed. Null for a yearly one with no month picked, since
// there's no telling when that is.
export function nextBillingDate(item) {
    if (item.billingCycle !== "year") return nextOccurrence(item.billingDay);
    return item.billingMonth ? nextOccurrence(item.billingDay, item.billingMonth) : null;
}

// `date` moved forward `count` business days (Monday-Friday), so the result is always a weekday. Holidays aren't accounted for.
export function addBusinessDays(date, count) {
    const result = new Date(date);
    let added = 0;
    while (added < count) {
        result.setDate(result.getDate() + 1);
        const weekday = result.getDay();
        if (weekday !== 0 && weekday !== 6) added++;
    }
    return result;
}

// Next date (today included) that's `businessDays` business days after a monthly `day`. Last month's `day` is checked
// too, since counting forward from it can still land on today or later.
export function nextBusinessDaysAfter(day, businessDays) {
    const dayNumber = Number(day);
    const count = Number(businessDays);
    if (!dayNumber || !count) return null;

    const today = startOfToday();
    for (let monthOffset = -1; monthOffset <= 1; monthOffset++) {
        const date = addBusinessDays(new Date(today.getFullYear(), today.getMonth() + monthOffset, dayNumber), count);
        if (date >= today) return date;
    }
    return null;
}

export function daysUntil(date) {
    return Math.round((date - startOfToday()) / 86400000);
}

export function formatDaysUntil(days) {
    if (days === 0) return "today";
    if (days === 1) return "tomorrow";
    return `in ${days} days`;
}

export const interestPaymentOptions = [
    { value: "first", label: "First day of the month" },
    { value: "last", label: "Last day of the month" },
];

// Next first/last day of a month (today included).
export function nextInterestDate(kind) {
    const today = startOfToday();
    if (kind === "first") {
        const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        return thisMonth >= today ? thisMonth : new Date(today.getFullYear(), today.getMonth() + 1, 1);
    }
    if (kind === "last") {
        const thisMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        return thisMonth >= today ? thisMonth : new Date(today.getFullYear(), today.getMonth() + 2, 0);
    }
    return null;
}
