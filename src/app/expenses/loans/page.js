"use client";

import { Suspense, useEffect, useState } from "react";
import AddLoanModal from "@/components/modals/AddLoanModal";
import AddLoanGroupModal from "@/components/modals/AddLoanGroupModal";
import LoanInfo, { amountRemaining } from "@/components/info/LoanInfo";
import LoanGroupInfo from "@/components/info/LoanGroupInfo";
import RearrangeModal from "@/components/modals/RearrangeModal";
import PageHeader from "@/components/ui/PageHeader";
import { typeLabel } from "@/components/dropdowns/TypeDropdown";
import { useUrlFilters } from "@/components/useUrlFilters";
import EmptyState from "@/components/ui/EmptyState";
import { NoMatches } from "@/components/ui/SearchInput";
import { formatCurrency, matchesSearch } from "@/lib/formUtils";
import { imageOf } from "@/lib/logos";
import { itemName } from "@/lib/itemNames";
import { groupLoans, groupsByLoan, loanPayments } from "@/lib/loans";
import { PlusIcon } from "@/components/ui/icons";

function Loans() {
  const [loans, setLoans] = useState([]);
  const [groups, setGroups] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null);
  const [isRearrangeOpen, setIsRearrangeOpen] = useState(false);
  const [addModalKey, setAddModalKey] = useState(0);
  const [rearrangeModalKey, setRearrangeModalKey] = useState(0);
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupModalKey, setGroupModalKey] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch("/api/loans").then((res) => res.json()),
      fetch("/api/loan-groups").then((res) => res.json()),
    ]).then(([loanData, groupData]) => {
      setLoans(loanData);
      setGroups(groupData);
      setLoaded(true);
    });
    fetch("/api/bank-accounts")
      .then((res) => res.json())
      .then(setBankAccounts);
  }, []);

  function handleSaved(item) {
    setLoans((prev) => {
      const exists = prev.some((loan) => loan.id === item.id);
      return exists
        ? prev.map((loan) => (loan.id === item.id ? item : loan))
        : [...prev, item];
    });
  }

  function handleAddClick() {
    setEditingLoan(null);
    setAddModalKey((key) => key + 1);
    setIsAddOpen(true);
  }

  function handleEdit(loan) {
    setEditingLoan(loan);
    setAddModalKey((key) => key + 1);
    setIsAddOpen(true);
  }

  async function handleDelete(id) {
    const res = await fetch(`/api/loans/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
    setLoans((prev) => prev.filter((loan) => loan.id !== id));
  }

  function handleGroupSaved(item) {
    setGroups((prev) => {
      const exists = prev.some((group) => group.id === item.id);
      return exists
        ? prev.map((group) => (group.id === item.id ? item : group))
        : [...prev, item];
    });
  }

  function handleEditGroup(group) {
    setEditingGroup(group);
    setGroupModalKey((key) => key + 1);
    setIsGroupOpen(true);
  }

  // Deleting a group only ungroups its loans: membership is stored on the group, so they're left as they were.
  async function handleDeleteGroup(id) {
    const res = await fetch(`/api/loan-groups/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
    setGroups((prev) => prev.filter((group) => group.id !== id));
  }

  async function handleReorder(orderedIds) {
    const res = await fetch("/api/loans", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: orderedIds }),
    });
    setLoans(await res.json());
  }

  // A group's payment counts once, in place of its loans' own.
  const monthlyTotal = loanPayments(loans, groups)
    .reduce((sum, payment) => sum + (Number(payment.monthlyPayment) || 0), 0);
  const yearlyTotal = monthlyTotal * 12;
  const totalDebt = loans.reduce((sum, loan) => sum + (amountRemaining(loan) ?? 0), 0);
  const formatMoney = (amount) => (amount > 0 ? formatCurrency(amount) : null);

  // A grouped loan is paid from its group's account, so that's the one it's filtered by.
  const groupOf = groupsByLoan(loans, groups);
  function paymentMethodName(loan) {
    const paymentMethod = (groupOf.get(loan.id) ?? loan).paymentMethod;
    const account = bankAccounts.find((account) => account.id === paymentMethod);
    return account ? itemName("bank-accounts", account) : null;
  }

  const filters = useUrlFilters(loans, [
    { key: "provider", label: "Provider", getValue: (loan) => loan.provider, getImage: (name, items) => imageOf(items) },
    { key: "type", label: "Type", getValue: (loan) => typeLabel(loan.type, loan.otherType) },
    { key: "paymentMethod", label: "Payment Method", getValue: paymentMethodName },
  ]);

  // Searching a group's name finds its loans. A group shows with whichever of its loans match; one with no loans
  // shows only while no filter is on and the search (if any) matches its name.
  const filteredLoans = loans.filter((loan) =>
    filters.matches(loan)
    && matchesSearch([loan.name, loan.provider, typeLabel(loan.type, loan.otherType), groupOf.get(loan.id)?.name], search)
  );
  const allGroupLoans = new Map(groupLoans(loans, groups).grouped.map(({ group, loans }) => [group.id, loans]));
  const { grouped, ungrouped } = groupLoans(filteredLoans, groups);
  const visibleGroups = grouped.filter(({ group, loans: shown }) =>
    shown.length > 0 || (allGroupLoans.get(group.id).length === 0 && filters.activeCount === 0 && matchesSearch([group.name], search))
  );

  return (
    <div>
      <PageHeader
        title="Loans"
        count={loaded ? loans.length : null}
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        stats={[
          { label: "Monthly Total", value: formatMoney(monthlyTotal) },
          { label: "Yearly Total", value: formatMoney(yearlyTotal) },
          { label: "Total Debt", value: formatMoney(totalDebt) },
        ]}
        onRearrange={() => {
          setRearrangeModalKey((key) => key + 1);
          setIsRearrangeOpen(true);
        }}
        actions={(loans.length > 0 || groups.length > 0) && (
          <button type="button" onClick={() => handleEditGroup(null)} className="btn btn-secondary">
            <PlusIcon size={14} />
            New Group
          </button>
        )}
        onAdd={handleAddClick}
      />

      {/* All loans */}
      {loaded && loans.length === 0 && groups.length === 0 && <EmptyState noun="loans" onAdd={handleAddClick} />}
      {loans.length > 0 && filteredLoans.length === 0 && visibleGroups.length === 0 && <NoMatches query={search} />}

      <div className="flex flex-col gap-3">
        {/* Each group's card, with its loans indented under it */}
        {visibleGroups.map(({ group, loans: shown }) => (
          <div key={group.id} className="flex flex-col gap-2">
            <LoanGroupInfo
              group={group}
              loans={allGroupLoans.get(group.id)}
              bankAccounts={bankAccounts}
              onEdit={() => handleEditGroup(group)}
            />
            {shown.length > 0 && (
              <div className="ml-5 flex flex-col gap-2 border-l-2 border-[var(--border)] pl-3">
                {shown.map((loan) => (
                  <LoanInfo key={loan.id} loan={loan} group={group} bankAccounts={bankAccounts} onEdit={() => handleEdit(loan)} />
                ))}
              </div>
            )}
          </div>
        ))}

        {ungrouped.map((loan) => (
          <LoanInfo
            key={loan.id}
            loan={loan}
            bankAccounts={bankAccounts}
            onEdit={() => handleEdit(loan)}
          />
        ))}
      </div>

      <AddLoanModal
        key={`add-${addModalKey}`}
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        itemId={editingLoan?.id}
        initialData={editingLoan}
        group={editingLoan ? groupOf.get(editingLoan.id) : null}
        onSaved={handleSaved}
        onDelete={handleDelete}
      />

      <AddLoanGroupModal
        key={`group-${groupModalKey}`}
        isOpen={isGroupOpen}
        onClose={() => setIsGroupOpen(false)}
        itemId={editingGroup?.id}
        initialData={editingGroup}
        loans={loans}
        groups={groups}
        onSaved={handleGroupSaved}
        onDelete={handleDeleteGroup}
      />

      <RearrangeModal
        key={`rearrange-${rearrangeModalKey}`}
        isOpen={isRearrangeOpen}
        onClose={() => setIsRearrangeOpen(false)}
        items={loans}
        getLabel={(loan) => itemName("loans", loan)}
        onReorder={handleReorder}
        onDelete={handleDelete}
      />
    </div>
  );
}

export default function LoansPage() {
  // useUrlFilters reads the URL's search params, which needs a Suspense boundary.
  return (
    <Suspense>
      <Loans />
    </Suspense>
  );
}
