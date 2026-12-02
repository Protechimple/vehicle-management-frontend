import { vehiclesApi } from '../api/client';
import AssetImportPage from '../components/AssetImportPage';

function meterText(values) {
  if (values.currentHours != null) return `${values.currentHours} hrs`;
  if (values.currentKM != null) return `${values.currentKM} KM`;
  return '—';
}

const COLUMNS = [
  { label: 'Registration', render: (values) => values.registrationNumber },
  { label: 'Type', render: (values) => values.type },
  { label: 'Fuel', render: (values) => values.fuelType },
  { label: 'Site', render: (values) => values.site },
  { label: 'Meter', render: meterText, numeric: true },
];

export default function VehicleImportPage() {
  return (
    <AssetImportPage
      api={vehiclesApi}
      noun={{ one: 'vehicle', many: 'vehicles' }}
      title="Import vehicles from Excel"
      intro="Add many vehicles at once. Nothing is saved until every row is valid. Documents and photos are added on each vehicle’s page afterwards."
      templateHint="It lists every vehicle field, with dropdowns for Type, Fuel type and Site. Required columns are marked * and the Instructions sheet explains each one."
      columns={COLUMNS}
      backLink={{ to: '/vehicles', label: 'All vehicles' }}
      success={{ to: '/vehicles?docsMissing=true', linkText: 'Go to vehicles', after: 'to upload their RC and photos.' }}
    />
  );
}
