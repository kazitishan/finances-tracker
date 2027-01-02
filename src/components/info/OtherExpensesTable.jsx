"use client";

import { typeLabel } from "@/components/dropdowns/TypeDropdown";
import { ArrowUpRightIcon, PencilIcon } from "@/components/ui/icons";
import { formatCurrency, linkHref } from "@/lib/formUtils";
import { itemName } from "@/lib/itemNames";

function HeaderCell({ className = "", children }) {
    return <th scope="col" className={`field-label px-4 py-2.5 ${className}`}>{children}</th>;
}

function OtherExpensesTable({ expenses, onEdit }) {
    return (
        <div className="card overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
                <thead>
                    <tr className="border-b border-[var(--border)]">
                        <HeaderCell>Name</HeaderCell>
                        <HeaderCell className="w-[28%]">Category</HeaderCell>
                        <HeaderCell className="w-32 text-right">Price</HeaderCell>
                        <HeaderCell className="w-24">Link</HeaderCell>
                        <th scope="col" className="w-12"><span className="sr-only">Edit</span></th>
                    </tr>
                </thead>
                <tbody>
                    {expenses.map((expense) => {
                        const category = typeLabel(expense.category, expense.otherCategory);
                        const name = itemName("other-expenses", expense);
                        return (
                            <tr key={expense.id} className="border-b border-[var(--border)] transition-colors duration-100 last:border-b-0 hover:bg-[var(--surface-hover)]">
                                <td className="px-4 py-2.5">
                                    <div className="truncate font-medium" title={name}>{name}</div>
                                </td>
                                <td className="truncate px-4 py-2.5 text-muted" title={category}>{category || "—"}</td>
                                <td className="px-4 py-2.5 text-right font-medium tabular-nums">{expense.price ? formatCurrency(expense.price) : "—"}</td>
                                <td className="px-4 py-2.5">
                                    {expense.link ? (
                                        <a href={linkHref(expense.link)} target="_blank" rel="noopener noreferrer" className="link-btn" aria-label={`Open ${name}`}>
                                            Open
                                            <ArrowUpRightIcon size={12} />
                                        </a>
                                    ) : (
                                        <span className="text-muted">—</span>
                                    )}
                                </td>
                                <td className="py-2.5 pr-2 text-right">
                                    <button type="button" onClick={() => onEdit(expense)} className="icon-btn" aria-label={`Edit ${name}`}>
                                        <PencilIcon size={15} />
                                    </button>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

export default OtherExpensesTable;
