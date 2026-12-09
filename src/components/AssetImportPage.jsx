import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, Spinner, PageTitle } from './ui';
import { ArrowLeft, CircleCheck } from 'lucide-react';
import { ActionLabel } from './ui/icons';

// The three-step Excel import (download template → upload sheet → review and import) shared by vehicles and machinery.
//
//   api          { downloadImportTemplate(), importPreview(file), importCommit(file) }
//   noun         { one: 'vehicle', many: 'vehicles' }
//   columns      preview table columns: [{ label, render(values) }]; values are the sheet's cells by field key
//   backLink     { to, label }
//   success      { to, linkText, after }: shown after an import as "{n} imported. <link> {after}"

function Step({ number, title, children }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-steel-900">{title}</h2>
        <div className="mt-1">{children}</div>
      </div>
    </div>
  );
}

function PreviewTable({ rows, columns }) {
  return (
    <div className="overflow-x-auto rounded border border-steel-200">
      <table className="min-w-full text-[0.8125rem] leading-5">
        <thead className="bg-steel-50 text-left text-[0.6875rem] leading-4 font-semibold tracking-wide text-steel-500 uppercase">
          <tr>
            <th className="px-3 py-2">Row</th>
            {columns.map((column) => (
              <th key={column.label} className="px-3 py-2">
                {column.label}
              </th>
            ))}
            <th className="px-3 py-2">Result</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-steel-100">
          {rows.map((row) => {
            const invalid = row.errors.length > 0;
            return (
              <tr key={row.rowNumber} className={invalid ? 'bg-danger-50/60 align-top' : 'align-top'}>
                <td className="px-3 py-2 text-steel-500 tabular-nums">{row.rowNumber}</td>
                {columns.map((column, index) => (
                  <td
                    key={column.label}
                    className={`px-3 py-2 ${index === 0 ? 'font-medium text-steel-900' : ''} ${column.numeric ? 'tabular-nums' : ''}`}
                  >
                    {column.render(row.values) ?? '—'}
                  </td>
                ))}
                <td className="px-3 py-2">
                  {invalid ? (
                    <ul className="list-disc space-y-0.5 pl-4 text-danger-600">
                      {row.errors.map((error, index) => (
                        <li key={`${error.field}-${index}`}>{error.message}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-success-600">
                      <CircleCheck aria-hidden="true" className="size-3.5" />
                      Ready
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function AssetImportPage({ api, noun, title, intro, templateHint, columns, backLink, success }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [errorsOnly, setErrorsOnly] = useState(false);

  async function downloadTemplate() {
    setDownloading(true);
    setError(null);
    try {
      await api.downloadImportTemplate();
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  }

  async function check(chosen) {
    setFile(chosen);
    setPreview(null);
    setResult(null);
    setError(null);
    setErrorsOnly(false);
    setChecking(true);
    try {
      const response = await api.importPreview(chosen);
      setPreview(response.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  async function handleImport() {
    setImporting(true);
    setError(null);
    try {
      const response = await api.importCommit(file);
      setResult(response.data);
      setPreview(null);
      setFile(null);
    } catch (err) {
      setError(err.message);
      // The sheet may have changed meaning since the preview (e.g. someone else added the same number): show the new check.
      if (err.data?.rows) setPreview(err.data);
    } finally {
      setImporting(false);
    }
  }

  const invalid = preview?.summary.invalid ?? 0;
  const shownRows = preview ? (errorsOnly ? preview.rows.filter((row) => row.errors.length > 0) : preview.rows) : [];
  const countLabel = (count) => `${count} ${count === 1 ? noun.one : noun.many}`;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5">
        <Link to={backLink.to} className="text-sm font-semibold text-brand-600 hover:underline">
          <ActionLabel icon={ArrowLeft}>{backLink.label}</ActionLabel>
        </Link>
        <PageTitle className="mt-1 text-xl font-semibold text-steel-900">{title}</PageTitle>
        <p className="mt-1 text-steel-500">{intro}</p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {result && (
        <Alert tone="success">
          {countLabel(result.created)} imported.{' '}
          <Link to={success.to} className="font-semibold underline">
            {success.linkText}
          </Link>{' '}
          {success.after}
        </Alert>
      )}

      <Card>
        <div className="space-y-5">
          <Step number={1} title="Download the template">
            <p className="mb-2 text-sm text-steel-500">{templateHint}</p>
            <Button variant="secondary" size="sm" loading={downloading} onClick={downloadTemplate}>
              Download template (.xlsx)
            </Button>
          </Step>

          <Step number={2} title="Upload the filled sheet">
            <p className="mb-2 text-sm text-steel-500">
              .xlsx or .csv, up to 500 {noun.many}. Columns may be in any order.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" loading={checking} onClick={() => inputRef.current?.click()}>
                {file ? 'Choose another file' : 'Choose file'}
              </Button>
              {file && <span className="truncate text-sm text-steel-600">{file.name}</span>}
              {file && !checking && (
                <Button variant="secondary" size="sm" onClick={() => check(file)}>
                  Check again
                </Button>
              )}
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="hidden"
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  event.target.value = '';
                  if (chosen) check(chosen);
                }}
              />
            </div>
            {file && <p className="mt-1 text-xs text-steel-400">Fixed the file in Excel? Choose it again to re-check.</p>}
          </Step>

          <Step number={3} title="Review and import">
            {checking && <Spinner label="Checking the sheet" />}
            {!checking && !preview && <p className="text-sm text-steel-500">Upload a sheet to see a preview here.</p>}
            {preview && (
              <div className="space-y-3">
                {preview.warnings.length > 0 && (
                  <Alert tone="warning">
                    <ul className="list-disc pl-4">
                      {preview.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Alert>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    <Badge tone="neutral">{preview.summary.total} rows</Badge>
                    <Badge tone="success">{preview.summary.valid} valid</Badge>
                    {invalid > 0 && <Badge tone="danger">{invalid} with errors</Badge>}
                  </div>
                  {invalid > 0 && (
                    <label className="flex items-center gap-1.5 text-sm text-steel-600">
                      <input type="checkbox" checked={errorsOnly} onChange={(e) => setErrorsOnly(e.target.checked)} />
                      Show only rows with errors
                    </label>
                  )}
                </div>

                <PreviewTable rows={shownRows} columns={columns} />

                <div className="flex flex-col items-end gap-1">
                  <Button disabled={invalid > 0} loading={importing} onClick={handleImport}>
                    Import {countLabel(preview.summary.total)}
                  </Button>
                  {invalid > 0 && (
                    <p className="text-sm text-steel-500">Fix the highlighted rows in your file and upload it again.</p>
                  )}
                </div>
              </div>
            )}
          </Step>
        </div>
      </Card>
    </div>
  );
}
