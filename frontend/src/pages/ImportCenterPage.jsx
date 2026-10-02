import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { 
  Upload, FileText, CheckCircle2, AlertCircle, RefreshCw, 
  FileSpreadsheet, ArrowRight, ShieldCheck, UserCheck, AlertTriangle
} from 'lucide-react';

export default function ImportCenterPage() {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(null);

  // Active Import Session Preview Data
  const [activeImport, setActiveImport] = useState(null);

  // Recent Imports History
  const [recentImports, setRecentImports] = useState([
    { id: 'imp_101', filename: 'patients_batch_september.csv', total_rows: 45, imported_rows: 42, invalid_rows: 3, created_at: '2026-09-22', status: 'completed' },
    { id: 'imp_102', filename: 'referrals_august.xlsx', total_rows: 18, imported_rows: 18, invalid_rows: 0, created_at: '2026-09-15', status: 'completed' }
  ]);

  const triggerFileBrowser = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = async (file) => {
    if (!file) return;
    const ext = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
    if (!['.csv', '.xlsx', '.xls', '.vcf', '.vcard'].includes(ext)) {
      setError('Invalid file format. Please upload a .CSV, .XLSX, .XLS, or .VCF (vCard) file.');
      return;
    }

    setUploading(true);
    setError(null);
    setActiveImport(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('filename', file.name);

      const res = await api.post('/imports/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data && res.data.success) {
        setActiveImport(res.data.data);
      } else {
        setError(res.data?.message || 'Error processing file preview');
      }
    } catch (err) {
      console.error('[Import Error]', err);
      setError(err.response?.data?.message || 'Failed to parse file. Ensure it is a valid CSV, Excel, or vCard (.vcf) file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!activeImport || !activeImport.importId) return;

    setImporting(true);
    setError(null);

    try {
      const res = await api.post(`/imports/${activeImport.importId}/confirm`, {
        mergeDuplicates: true
      });

      if (res.data && res.data.success) {
        const summary = res.data.data;
        const newRecord = {
          id: activeImport.importId,
          filename: activeImport.previewRows?.[0]?.raw_filename || 'patients_import.csv',
          total_rows: summary.totalRows,
          imported_rows: (summary.importedCount || 0) + (summary.mergedCount || 0),
          invalid_rows: activeImport.summary.invalidRows,
          created_at: new Date().toISOString().split('T')[0],
          status: 'completed'
        };

        setRecentImports([newRecord, ...recentImports]);
        setActiveImport(null);
        alert(`✅ Import Completed! Successfully imported ${newRecord.imported_rows} patient records.`);
      } else {
        setError(res.data?.message || 'Error executing patient import.');
      }
    } catch (err) {
      console.error('[Confirm Import Error]', err);
      setError(err.response?.data?.message || 'Failed to complete import.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900 tracking-tight">Patient Import Center</h1>
          <p className="text-xs text-gray-500 mt-1">
            Bulk upload patient contacts from CSV, Excel (.xlsx/.xls), or Phone Contacts (.vcf / vCard) files with automatic phone normalization.
          </p>
        </div>

        <Link
          to="/google-sheets"
          className="inline-flex items-center space-x-2 px-4 py-2 border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          <span>Sync Google Sheets</span>
        </Link>
      </div>

      {/* Hidden Native File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept=".csv, .xlsx, .xls, .vcf, .vcard"
        className="hidden"
      />

      {/* Large Interactive Drag & Drop / Upload Box */}
      <div
        onClick={triggerFileBrowser}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-3 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50 scale-[0.99]'
            : 'border-gray-300 bg-gray-50/50 hover:border-blue-400 hover:bg-white shadow-2xs'
        }`}
      >
        <div className="w-12 h-12 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-blue-600 shadow-2xs">
          {uploading ? (
            <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
          ) : (
            <Upload className="w-6 h-6 text-blue-600" />
          )}
        </div>

        <div>
          <h3 className="font-bold text-gray-900 text-sm">
            {uploading ? 'Processing File Preview...' : 'Click to Upload or Drag & Drop Contact File'}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Supports <span className="font-semibold text-gray-700">.CSV</span>, <span className="font-semibold text-gray-700">.XLSX</span>, <span className="font-semibold text-gray-700">.XLS</span>, and <span className="font-semibold text-gray-700">.VCF (vCard)</span> formats.
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Auto-detects columns: Name, Mobile / Phone Number, Age, Gender, Address.
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerFileBrowser();
          }}
          disabled={uploading}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
        >
          {uploading ? 'Analyzing...' : 'Browse Computer Files'}
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Import Preview Banner & Table */}
      {activeImport && (
        <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden space-y-4 p-5">
          {/* Summary Banner Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 text-[11px] font-bold rounded-md">
                  Import Preview Ready
                </span>
                <span className="text-xs font-bold text-gray-900">
                  {activeImport.summary.totalRows} Total Records Found
                </span>
              </div>
              <div className="flex flex-wrap gap-4 text-xs mt-2 text-gray-600">
                <span className="flex items-center space-x-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{activeImport.summary.validRows} Valid Rows</span>
                </span>
                <span className="flex items-center space-x-1 text-amber-700 font-semibold">
                  <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                  <span>{activeImport.summary.duplicateRows} Existing (Will Merge)</span>
                </span>
                {activeImport.summary.invalidRows > 0 && (
                  <span className="flex items-center space-x-1 text-rose-700 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    <span>{activeImport.summary.invalidRows} Invalid Phone Numbers</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setActiveImport(null)}
                className="px-3.5 py-2 border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                onClick={handleConfirmImport}
                disabled={importing || (activeImport.summary.validRows === 0 && activeImport.summary.duplicateRows === 0)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center space-x-1.5"
              >
                {importing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirm & Import {activeImport.summary.validRows + activeImport.summary.duplicateRows} Patients</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Parsed Preview Table */}
          <div className="overflow-x-auto border border-gray-100 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200">
                <tr>
                  <th className="p-3">Row #</th>
                  <th className="p-3">Patient Name</th>
                  <th className="p-3">Normalized Phone</th>
                  <th className="p-3">Age / Gender</th>
                  <th className="p-3">Address</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Validation Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(activeImport.previewRows || []).map((row) => {
                  const data = row.normalized_data || {};
                  return (
                    <tr key={row.id} className="hover:bg-gray-50/50">
                      <td className="p-3 text-gray-500 font-mono">#{row.row_number}</td>
                      <td className="p-3 font-semibold text-gray-900">{data.name}</td>
                      <td className="p-3 font-mono font-bold text-gray-800">{data.formattedPhone || data.phone}</td>
                      <td className="p-3 text-gray-600">
                        {data.age ? `${data.age} yrs` : 'N/A'} ({data.gender})
                      </td>
                      <td className="p-3 text-gray-500 truncate max-w-[150px]">{data.address || '-'}</td>
                      <td className="p-3">
                        {row.status === 'valid' && (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                            Valid
                          </span>
                        )}
                        {row.status === 'duplicate' && (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
                            Duplicate (Merge)
                          </span>
                        )}
                        {row.status === 'invalid' && (
                          <span className="px-2 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-bold rounded-full">
                            Invalid
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-gray-500 text-[11px]">
                        {row.error_details || 'Ready for import'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Imports History */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-5 space-y-4">
        <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-3">Recent Imports History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200">
              <tr>
                <th className="p-3">File Name</th>
                <th className="p-3">Total Rows</th>
                <th className="p-3">Imported</th>
                <th className="p-3">Invalid</th>
                <th className="p-3">Date</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recentImports.map((imp) => (
                <tr key={imp.id} className="hover:bg-gray-50/50">
                  <td className="p-3 font-semibold text-gray-900 flex items-center space-x-2">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{imp.filename}</span>
                  </td>
                  <td className="p-3 font-mono">{imp.total_rows}</td>
                  <td className="p-3 font-mono text-emerald-600 font-bold">{imp.imported_rows}</td>
                  <td className="p-3 font-mono text-gray-400">{imp.invalid_rows}</td>
                  <td className="p-3 font-mono text-gray-500">{imp.created_at}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                      {imp.status.toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
