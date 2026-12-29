function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPrintWindow(title, bodyHtml) {
  const win = window.open('', '_blank', 'width=900,height=760');
  if (!win) {
    alert('Popup blocked: please allow popups to download or print the PDF.');
    return;
  }
  win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — Vardan Hospital Bahraich</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 24px; background: #fff; font-size: 13px; line-height: 1.5; }
    .letterhead { border-bottom: 3px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .hosp-name { font-size: 22px; font-weight: 800; color: #1d4ed8; margin: 0; letter-spacing: -0.02em; }
    .hosp-sub { font-size: 12px; color: #374151; margin: 2px 0; }
    .doc-badge { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 6px 12px; border-radius: 6px; font-weight: 700; text-align: right; font-size: 12px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-bottom: 16px; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; }
    .val { font-size: 13px; font-weight: 600; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 18px; }
    th { background: #1e40af; color: #fff; text-align: left; padding: 8px 10px; font-size: 12px; }
    td { border: 1px solid #cbd5e1; padding: 8px 10px; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .section-title { font-size: 13px; font-weight: 800; text-transform: uppercase; color: #1e40af; border-left: 4px solid #1d4ed8; padding-left: 8px; margin: 16px 0 8px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #fff; margin-bottom: 12px; }
    .footer { margin-top: 32px; border-top: 1px solid #cbd5e1; padding-top: 14px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: #475569; }
    .sign { text-align: right; font-weight: 700; color: #0f172a; }
    .no-print { margin-bottom: 16px; display: flex; gap: 10px; }
    .btn { background: #1d4ed8; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 12px; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    <button class="btn" style="background:#475569" onclick="window.close()">Close</button>
  </div>
  <div class="letterhead">
    <div>
      <h1 class="hosp-name">VARDAN HOSPITAL BAHRAICH</h1>
      <p class="hosp-sub">24x7 Multi-Specialty, ICU, Trauma &amp; Maternity Center</p>
      <p class="hosp-sub">RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801</p>
      <p class="hosp-sub"><strong>24x7 Helpline:</strong> +91 83181 41915</p>
    </div>
    <div class="doc-badge">${escapeHtml(title)}</div>
  </div>
  ${bodyHtml}
  <div class="footer">
    <div>Generated digitally by Vardan Hospital Management System • Computer-generated clinical document</div>
    <div class="sign">
      <div style="height:28px;"></div>
      Authorized Medical Officer / Stamp
    </div>
  </div>
  <script>setTimeout(function(){ window.focus(); window.print(); }, 300);</script>
</body>
</html>`);
  win.document.close();
}

export function printPrescriptionPdf(rx) {
  const meds = Array.isArray(rx.medicines) ? rx.medicines : [];
  const rows = meds.map((m, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${escapeHtml(m.name)}</strong></td>
      <td>${escapeHtml(m.dosage)}</td>
      <td>${escapeHtml(m.frequency)}</td>
      <td>${escapeHtml(m.durationDays || 5)} days</td>
      <td>${escapeHtml(m.instructions || '-')}</td>
    </tr>
  `).join('');

  openPrintWindow(`Digital Prescription (${rx.rx_code || 'RX'})`, `
    <div class="grid">
      <div><div class="label">Patient Name</div><div class="val">${escapeHtml(rx.patient_name)}</div></div>
      <div><div class="label">Rx Code &amp; Date</div><div class="val">${escapeHtml(rx.rx_code || 'RX')} • ${escapeHtml((rx.created_at || new Date().toISOString()).slice(0, 10))}</div></div>
      <div><div class="label">Phone Number</div><div class="val">${escapeHtml(rx.patient_phone || '-')}</div></div>
      <div><div class="label">Consultant Doctor</div><div class="val">${escapeHtml(rx.doctor_name || 'Medical Officer')}</div></div>
    </div>
    ${rx.diagnosis ? `<div class="section-title">Diagnosis / Clinical Impression</div><div class="box">${escapeHtml(rx.diagnosis)}</div>` : ''}
    <div class="section-title">℞ Prescribed Medicines</div>
    <table>
      <thead>
        <tr><th>#</th><th>Medicine Name</th><th>Dosage</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="6">As advised in clinical notes</td></tr>'}</tbody>
    </table>
    ${rx.lab_tests ? `<div class="section-title">Investigations / Lab Tests Advised</div><div class="box">${escapeHtml(rx.lab_tests)}</div>` : ''}
    ${rx.advice ? `<div class="section-title">Clinical Advice &amp; Diet</div><div class="box">${escapeHtml(rx.advice)}</div>` : ''}
    ${rx.followup_date ? `<div class="box" style="background:#eff6ff;border-color:#bfdbfe;"><strong>Next Follow-up Visit Date:</strong> ${escapeHtml(rx.followup_date)}</div>` : ''}
  `);
}

export function printDischargeSummaryPdf(d) {
  const meds = Array.isArray(d.discharge_medicines) ? d.discharge_medicines : [];
  const rows = meds.map((m, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${escapeHtml(m.name)}</strong></td>
      <td>${escapeHtml(m.dosage)}</td>
      <td>${escapeHtml(m.frequency)}</td>
      <td>${escapeHtml(m.durationDays || 5)} days</td>
      <td>${escapeHtml(m.instructions || '-')}</td>
    </tr>
  `).join('');

  openPrintWindow(`IPD Discharge Summary (${d.discharge_no || 'DSC'})`, `
    <div class="grid">
      <div><div class="label">Patient Name</div><div class="val">${escapeHtml(d.patient_name)}</div></div>
      <div><div class="label">Discharge No.</div><div class="val">${escapeHtml(d.discharge_no)}</div></div>
      <div><div class="label">Phone Number</div><div class="val">${escapeHtml(d.patient_phone || '-')}</div></div>
      <div><div class="label">Ward / Bed</div><div class="val">${escapeHtml(d.ward_name || 'IPD')} • ${escapeHtml(d.bed_number || '-')}</div></div>
      <div><div class="label">Admission Date</div><div class="val">${escapeHtml((d.admitted_at || '').slice(0, 10) || '-')}</div></div>
      <div><div class="label">Discharge Date</div><div class="val">${escapeHtml((d.discharged_at || '').slice(0, 10) || '-')}</div></div>
      <div><div class="label">Attending Doctor</div><div class="val">${escapeHtml(d.doctor_name || 'Attending Physician')}</div></div>
      <div><div class="label">Condition at Discharge</div><div class="val">${escapeHtml(d.condition_at_discharge || 'Recovered')}</div></div>
    </div>
    ${d.final_diagnosis ? `<div class="section-title">Final Diagnosis</div><div class="box">${escapeHtml(d.final_diagnosis)}</div>` : ''}
    ${d.hospital_course ? `<div class="section-title">Hospital Course &amp; Treatment Given</div><div class="box">${escapeHtml(d.hospital_course)}</div>` : ''}
    <div class="section-title">Discharge Medications</div>
    <table>
      <thead>
        <tr><th>#</th><th>Medicine Name</th><th>Dosage</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="6">Continue ongoing treatment as advised</td></tr>'}</tbody>
    </table>
    ${d.advice ? `<div class="section-title">Post-Discharge Instructions &amp; Warning Signs</div><div class="box">${escapeHtml(d.advice)}</div>` : ''}
    ${d.followup_date ? `<div class="box" style="background:#dcfce7;border-color:#86efac;"><strong>Scheduled Post-Discharge Follow-up:</strong> ${escapeHtml(d.followup_date)}</div>` : ''}
  `);
}

export function printPharmacyInvoicePdf(sale) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const rows = items.map((item, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${escapeHtml(item.batch_no || '-')}</td>
      <td>${escapeHtml(item.expiry_date || '-')}</td>
      <td>${escapeHtml(item.quantity)}</td>
      <td>₹${Number(item.unit_price || 0).toFixed(2)}</td>
      <td>${escapeHtml(item.gst_percent || 0)}%</td>
      <td><strong>₹${Number(item.total || 0).toFixed(2)}</strong></td>
    </tr>
  `).join('');

  openPrintWindow(`Pharmacy Tax Invoice (${sale.sale_no || sale.bill_no})`, `
    <div class="grid">
      <div><div class="label">Patient / Customer</div><div class="val">${escapeHtml(sale.patient_name)}</div></div>
      <div><div class="label">Receipt / Bill No</div><div class="val">${escapeHtml(sale.sale_no)} ${sale.bill_no ? `(${escapeHtml(sale.bill_no)})` : ''}</div></div>
      <div><div class="label">Phone</div><div class="val">${escapeHtml(sale.patient_phone || '-')}</div></div>
      <div><div class="label">Payment Mode &amp; Date</div><div class="val">${escapeHtml(sale.payment_mode || 'Cash')} • ${escapeHtml((sale.created_at || new Date().toISOString()).slice(0, 10))}</div></div>
    </div>
    <div class="section-title">Dispensed Medicines Breakdown</div>
    <table>
      <thead>
        <tr><th>#</th><th>Item Name</th><th>Batch</th><th>Expiry</th><th>Qty</th><th>Rate</th><th>GST</th><th>Amount</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="box" style="display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div>Subtotal: <strong>₹${Number(sale.subtotal || 0).toFixed(2)}</strong></div>
        <div>GST Included: <strong>₹${Number(sale.gst_amount || 0).toFixed(2)}</strong></div>
        <div>Discount: <strong>₹${Number(sale.discount_amount || 0).toFixed(2)}</strong></div>
      </div>
      <div style="font-size:18px;font-weight:800;color:#1d4ed8;">
        Total Paid: ₹${Number(sale.total_amount || 0).toFixed(2)}
      </div>
    </div>
  `);
}

export function printConsentCompliancePdf(logs = [], optedOutPatients = []) {
  const rows = logs.slice(0, 200).map((l, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${escapeHtml(l.patient_name || 'Contact')}</td>
      <td>${escapeHtml(l.phone)}</td>
      <td><strong>${escapeHtml(l.consent_status)}</strong> (${escapeHtml(l.action)})</td>
      <td>${escapeHtml(l.source)}</td>
      <td>${escapeHtml(l.reason || '-')}</td>
      <td>${escapeHtml(l.recorded_at)}</td>
    </tr>
  `).join('');

  openPrintWindow('DPDP Act Consent & Opt-Out Compliance Report', `
    <div class="grid">
      <div><div class="label">Report Type</div><div class="val">DPDP Act 2023 WhatsApp Consent Ledger</div></div>
      <div><div class="label">Generated At</div><div class="val">${escapeHtml(new Date().toLocaleString('en-IN'))}</div></div>
      <div><div class="label">Total Logged Events</div><div class="val">${logs.length}</div></div>
      <div><div class="label">Currently Opted-Out Patients</div><div class="val">${optedOutPatients.length}</div></div>
    </div>
    <div class="section-title">Consent Audit Trail (STOP / START / Registration)</div>
    <table>
      <thead>
        <tr><th>#</th><th>Patient</th><th>Phone</th><th>Status / Action</th><th>Source</th><th>Reason</th><th>Timestamp (UTC)</th></tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="7">No consent events recorded yet.</td></tr>'}</tbody>
    </table>
  `);
}
