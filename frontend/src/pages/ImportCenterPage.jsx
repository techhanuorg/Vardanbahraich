import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, FileText, CheckCircle2 } from 'lucide-react';

export default function ImportCenterPage() {
  const [recentImports, setRecentImports] = useState([
    { id: 1, file: 'patients_batch_september.csv', rows: 45, imported: 42, skipped: 3, date: '2026-09-22', status: 'Completed' },
    { id: 2, file: 'cardiology_referrals_aug.xlsx', rows: 18, imported: 18, skipped: 0, date: '2026-09-15', status: 'Completed' }
  ]);

  const [previewing, setPreviewing] = useState(false);

  const handleSimulateUpload = () => {
    setPreviewing(true);
  };

  const handleConfirmImport = () => {
    setRecentImports([
      { id: Date.now(), file: 'new_patients_sample.csv', rows: 20, imported: 19, skipped: 1, date: new Date().toISOString().split('T')[0], status: 'Completed' },
      ...recentImports
    ]);
    setPreviewing(false);
    alert('Import completed successfully!');
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl font-bold text-slate-800">Import Patients</h2>
        <p className="text-xs text-slate-500">Bulk upload patient records from CSV, Excel, or Google Sheets.</p>
      </div>

      {/* Large Drag-and-Drop Area */}
      <div className="wp-card border-2 border-dashed border-slate-300 bg-slate-50 text-center py-10 px-4 space-y-3 rounded-md">
        <div className="w-12 h-12 bg-white border border-slate-300 rounded-md mx-auto flex items-center justify-center text-slate-600">
          <Upload className="w-6 h-6" />
        </div>

        <div>
          <h3 className="font-bold text-slate-800 text-sm">Drop CSV / XLSX here</h3>
          <p className="text-xs text-slate-500 mt-0.5">Supports standard columns: Name, Phone, Age, Gender, Address</p>
        </div>

        <div>
          <button onClick={handleSimulateUpload} className="wp-button-primary">
            Browse Files
          </button>
        </div>
      </div>

      {/* Import Preview Banner when file is selected */}
      {previewing && (
        <div className="wp-card space-y-3 bg-blue-50/50 border-blue-200">
          <div className="flex justify-between items-center border-b border-blue-200 pb-2">
            <div>
              <h4 className="font-bold text-slate-800 text-xs">File Selected: new_patients_sample.csv</h4>
              <p className="text-[11px] text-slate-500">20 rows found (19 valid, 1 duplicate)</p>
            </div>
            <div className="space-x-2">
              <button onClick={() => setPreviewing(false)} className="wp-button-secondary">Cancel</button>
              <button onClick={handleConfirmImport} className="wp-button-primary">Import 19 Patients</button>
            </div>
          </div>
        </div>
      )}

      {/* Import from Google Sheets */}
      <div className="wp-card flex justify-between items-center bg-white">
        <div>
          <h4 className="font-bold text-slate-800 text-xs">Import from Google Sheets</h4>
          <p className="text-[11px] text-slate-500">Synchronize patient database directly with a live Google Spreadsheet.</p>
        </div>
        <Link to="/google-sheets" className="wp-button-secondary">
          Connect Google Sheets
        </Link>
      </div>

      {/* Recent Imports Table */}
      <div className="wp-card space-y-3">
        <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Recent Imports</h3>
        <div className="overflow-x-auto">
          <table className="wp-table">
            <thead>
              <tr>
                <th>File</th>
                <th>Rows</th>
                <th>Imported</th>
                <th>Skipped</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentImports.map(imp => (
                <tr key={imp.id}>
                  <td className="font-mono text-slate-800 font-bold">{imp.file}</td>
                  <td className="font-mono">{imp.rows}</td>
                  <td className="font-mono text-emerald-700 font-bold">{imp.imported}</td>
                  <td className="font-mono text-slate-500">{imp.skipped}</td>
                  <td className="font-mono text-[11px]">{imp.date}</td>
                  <td><span className="wp-badge-success">{imp.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
