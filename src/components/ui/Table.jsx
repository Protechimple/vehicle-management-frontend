export default function Table({ columns, rows, getRowKey, sort, onSort, emptyMessage = 'No records found.' }) {
  return (
    // `relative` keeps absolutely positioned content inside the scroll box, so it can't widen the whole page.
    <div className="scroll-shadow-x relative @container overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-steel-200 text-xs font-semibold tracking-wide text-steel-500 uppercase">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`px-4 py-3 whitespace-nowrap${column.align === 'right' ? ' text-right' : ''}`}>
                {column.sortable ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-steel-900"
                    onClick={() => onSort(column.key)}
                  >
                    {column.label}
                    {sort?.field === column.key && (
                      <span aria-hidden="true">{sort.direction === 'asc' ? '▲' : '▼'}</span>
                    )}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-steel-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="p-0 text-steel-500">
                {/* As wide as the visible table and pinned left, so the message stays centred on screen while a wide
                    table scrolls sideways (on a phone it would otherwise be centred off-screen). */}
                <div className="sticky left-0 w-[100cqw] max-w-full px-4 py-10 text-center">{emptyMessage}</div>
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={getRowKey(row)} className="hover:bg-steel-50">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-3 text-steel-700 ${column.wrap ? 'whitespace-normal' : 'whitespace-nowrap'}${column.align === 'right' ? ' text-right' : ''}`}
                  >
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
