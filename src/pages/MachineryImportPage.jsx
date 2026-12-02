import { machineryApi } from '../api/client';
import AssetImportPage from '../components/AssetImportPage';

const COLUMNS = [
  { label: 'RCPL', render: (values) => values.rcpl },
  { label: 'Name', render: (values) => values.name },
  { label: 'Type', render: (values) => values.type },
  { label: 'Fuel', render: (values) => values.fuelType },
  { label: 'Site', render: (values) => values.site },
  { label: 'Hours', render: (values) => (values.currentHours != null ? `${values.currentHours} hrs` : '—'), numeric: true },
];

export default function MachineryImportPage() {
  return (
    <AssetImportPage
      api={machineryApi}
      noun={{ one: 'machine', many: 'machines' }}
      title="Import machinery from Excel"
      intro="Add many machines at once. Nothing is saved until every row is valid. Documents and photos are added on each machine’s page afterwards."
      templateHint="It lists every machinery field, with dropdowns for Fuel type and Site. Required columns are marked * and the Instructions sheet explains each one."
      columns={COLUMNS}
      backLink={{ to: '/machinery', label: 'All machinery' }}
      success={{ to: '/machinery', linkText: 'Go to machinery', after: 'to add documents and photos.' }}
    />
  );
}
