import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { FileSpreadsheet, RefreshCw, CheckCircle2, ArrowRight, ExternalLink } from 'lucide-react';

export default function GoogleSheetsPage() {
  const [conn, setConn] = useState({
    spreadsheet_id: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    sheet_name: 'Patients',
    column_mapping: { name: 'Full Name', phone: 'Phone Number', age: 'Age', gender: 'Gender' },
    auto_sync: true,
    sync_direction: 'bi_directional',
    last_sync_at: new Date().toISOString(),
    last_sync_status: 'success',
    sync_summary: { imported: 12, updated: 4, skipped: 0, errors: 0 }
  });

  const [syncing, setSyncing] = useState(false);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await api.post('/google/sync');
      if (res.data.success) {
        setConn(prev => ({
          ...prev,
          last_sync_at: res.data.data.lastSync,
          sync_summary: res.data.data.summary
        }));
        alert('Bi-directional Google Sheets sync complete!');
      }
    } catch (e) {
      alert('Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="wp-card flex justify-between items-center">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-wp-text text-base">Google Sheets Integration</h3>
            <p className="text-xs text-gray-500">Bi-directional patient data synchronization with batching</p>
          </div>
        </div>

        <button onClick={handleSyncNow} disabled={syncing} className="wp-button-primary flex items-center gap-1.5">
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>

      {/* Connection & Mapping Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="wp-card space-y-4">
          <h4 className="font-bold text-wp-text text-sm border-b border-wp-border pb-2">Connected Spreadsheet</h4>
          
          <div className="space-y-3 text-xs">
            <div>
              <span className="text-gray-500 block">Spreadsheet ID:</span>
              <code className="bg-gray-100 p-1 rounded font-mono text-wp-text text-[11px] block truncate">{conn.spreadsheet_id}</code>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-gray-500 block">Worksheet Tab:</span>
                <span className="font-bold text-wp-text">{conn.sheet_name}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Sync Direction:</span>
                <span className="font-semibold text-wp-primary capitalize">{conn.sync_direction.replace('_', ' ')}</span>
              </div>
            </div>

            <div>
              <span className="text-gray-500 block">Last Sync Status:</span>
              <div className="flex items-center space-x-2 mt-1">
                <span className="wp-badge-success">{conn.last_sync_status}</span>
                <span className="text-gray-400 text-[11px]">{new Date(conn.last_sync_at).toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="wp-card space-y-4">
          <h4 className="font-bold text-wp-text text-sm border-b border-wp-border pb-2">Last Sync Execution Summary</h4>
          
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 bg-green-50 border border-green-200 rounded">
              <span className="text-xs text-green-700 block">Imported Rows</span>
              <span className="text-lg font-bold text-green-800">{conn.sync_summary.imported || 0}</span>
            </div>
            <div className="p-3 bg-blue-50 border border-blue-200 rounded">
              <span className="text-xs text-blue-700 block">Updated Rows</span>
              <span className="text-lg font-bold text-blue-800">{conn.sync_summary.updated || 0}</span>
            </div>
            <div className="p-3 bg-gray-50 border border-wp-border rounded">
              <span className="text-xs text-gray-500 block">Skipped Rows</span>
              <span className="text-lg font-bold text-gray-700">{conn.sync_summary.skipped || 0}</span>
            </div>
            <div className="p-3 bg-red-50 border border-red-200 rounded">
              <span className="text-xs text-red-700 block">Sync Errors</span>
              <span className="text-lg font-bold text-red-800">{conn.sync_summary.errors || 0}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
