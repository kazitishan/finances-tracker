import { ArrowUpDownIcon, PlusIcon } from "@/components/ui/icons";
import SearchInput from "@/components/ui/SearchInput";
import FilterMenu from "@/components/ui/FilterMenu";

// The top of every page. Rearrange and Add show only when their handlers are passed, after any extra `actions`
// (buttons a page adds, like Loans' New Group); the search and filter row shows once there's something to search
// (`searchable`, for a page whose `count` leaves some items out), with the total count below it:
// `shownCount`, how many match the search and filters, or `count` for a page that doesn't pass it.
function PageHeader({
    title,
    count,
    shownCount = count,
    searchable = count > 0,
    stats = [],
    description,
    search,
    onSearchChange,
    searchPlaceholder = `Search ${title.toLowerCase()}...`,
    filters,
    actions,
    onRearrange,
    onAdd,
}) {
    const visibleStats = stats.filter((stat) => stat.value);
    const hasCount = count !== null && count !== undefined;

    return (
        // With a count, the gap below it matches the gap above it and the gap between cards.
        <div className={hasCount ? "mb-3" : "mb-6"}>
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
                    {(visibleStats.length > 0 || description) && (
                        <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-1 text-sm text-muted">
                            {visibleStats.map((stat) => (
                                <span key={stat.label}>
                                    {stat.label}: <span className="font-medium text-foreground">{stat.value}</span>
                                </span>
                            ))}
                            {description && <span>{description}</span>}
                        </div>
                    )}
                </div>
                {(actions || onRearrange || onAdd) && (
                    <div className="flex gap-2">
                        {actions}
                        {onRearrange && (
                            <button type="button" onClick={onRearrange} className="btn btn-secondary">
                                <ArrowUpDownIcon size={14} />
                                Rearrange
                            </button>
                        )}
                        {onAdd && (
                            <button type="button" onClick={onAdd} className="btn btn-primary">
                                <PlusIcon size={14} />
                                Add
                            </button>
                        )}
                    </div>
                )}
            </div>
            {onSearchChange && searchable && (
                <div className="mt-4 flex gap-2">
                    <SearchInput
                        value={search}
                        onChange={onSearchChange}
                        placeholder={searchPlaceholder}
                        className="flex-1 min-w-0"
                    />
                    {filters && <FilterMenu filters={filters} />}
                </div>
            )}
            {hasCount && <p className="mt-3 text-sm text-muted">{shownCount} total</p>}
        </div>
    );
}

export default PageHeader;
