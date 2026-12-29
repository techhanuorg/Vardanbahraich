const { run, get, all, syncMemoryCache } = require('../db');
const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
const GoogleSheetsService = require('./GoogleSheetsService');
const PrescriptionService = require('./PrescriptionService');

class PharmacyService {
  async listItems(hospitalId, { search = '', filter = 'all' } = {}) {
    let sql = 'SELECT * FROM pharmacy_items WHERE hospital_id = ?';
    const params = [hospitalId];

    if (search) {
      sql += ' AND (LOWER(name) LIKE ? OR LOWER(generic_name) LIKE ? OR LOWER(batch_no) LIKE ? OR LOWER(sku) LIKE ?)';
      const q = `%${search.toLowerCase()}%`;
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY name ASC';
    const items = await all(sql, params);
    const today = new Date();
    const in30Days = new Date(Date.now() + 30 * 86400000);

    const enriched = items.map((item) => {
      const exp = item.expiry_date ? new Date(item.expiry_date) : null;
      const isExpired = Boolean(exp && !isNaN(exp) && exp < today);
      const isExpiringSoon = Boolean(exp && !isNaN(exp) && exp >= today && exp <= in30Days);
      const isLowStock = Number(item.stock_qty || 0) <= Number(item.reorder_level || 10);
      return {
        ...item,
        isExpired,
        isExpiringSoon,
        isLowStock
      };
    });

    if (filter === 'low_stock') return enriched.filter((i) => i.isLowStock);
    if (filter === 'expiring') return enriched.filter((i) => i.isExpiringSoon || i.isExpired);
    return enriched;
  }

  async getAlerts(hospitalId) {
    const items = await this.listItems(hospitalId);
    return {
      lowStock: items.filter((i) => i.isLowStock),
      expiringSoon: items.filter((i) => i.isExpiringSoon),
      expired: items.filter((i) => i.isExpired),
      totalItems: items.length
    };
  }

  async upsertItem(hospitalId, data) {
    if (!data.name || !String(data.name).trim()) {
      throw new Error('Medicine name is required');
    }
    const id = data.id || ('med_' + Date.now() + Math.floor(Math.random() * 100));
    const sku = data.sku || ('SKU-' + Math.floor(1000 + Math.random() * 9000));

    if (data.id) {
      await run(
        `UPDATE pharmacy_items
         SET name = ?, generic_name = ?, category = ?, batch_no = ?, expiry_date = ?, stock_qty = ?, reorder_level = ?, mrp = ?, sale_price = ?, gst_percent = ?, manufacturer = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND hospital_id = ?`,
        [
          String(data.name).trim(),
          data.generic_name || '',
          data.category || 'Tablet',
          data.batch_no || '',
          data.expiry_date || '',
          parseInt(data.stock_qty || 0, 10),
          parseInt(data.reorder_level || 10, 10),
          parseFloat(data.mrp || 0),
          parseFloat(data.sale_price || data.mrp || 0),
          parseFloat(data.gst_percent ?? 5),
          data.manufacturer || '',
          data.id,
          hospitalId
        ]
      );
    } else {
      await run(
        `INSERT INTO pharmacy_items (id, hospital_id, sku, name, generic_name, category, batch_no, expiry_date, stock_qty, reorder_level, mrp, sale_price, gst_percent, manufacturer, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          id,
          hospitalId,
          sku,
          String(data.name).trim(),
          data.generic_name || '',
          data.category || 'Tablet',
          data.batch_no || 'BATCH-01',
          data.expiry_date || '',
          parseInt(data.stock_qty || 0, 10),
          parseInt(data.reorder_level || 10, 10),
          parseFloat(data.mrp || 0),
          parseFloat(data.sale_price || data.mrp || 0),
          parseFloat(data.gst_percent ?? 5),
          data.manufacturer || ''
        ]
      );
    }

    syncMemoryCache('pharmacy_items');
    scheduleSavePersistentBackup();
    return get('SELECT * FROM pharmacy_items WHERE id = ?', [id]);
  }

  async deleteItem(hospitalId, id) {
    await run('DELETE FROM pharmacy_items WHERE id = ? AND hospital_id = ?', [id, hospitalId]);
    syncMemoryCache('pharmacy_items');
    scheduleSavePersistentBackup();
    return { deleted: true };
  }

  async listSales(hospitalId) {
    const rows = await all('SELECT * FROM pharmacy_sales WHERE hospital_id = ? ORDER BY created_at DESC LIMIT 200', [hospitalId]);
    return rows.map((r) => ({
      ...r,
      items: typeof r.items_json === 'string' ? JSON.parse(r.items_json || '[]') : []
    }));
  }

  async createSale(hospitalId, { prescriptionId = null, patientId = null, patientName = 'Walk-in Patient', patientPhone = '', items = [], discountAmount = 0, paymentMode = 'Cash', soldBy = 'Pharmacy Desk' }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('At least one medicine item is required for pharmacy bill');
    }

    let subtotal = 0;
    let gstAmount = 0;
    const finalizedItems = [];

    for (const line of items) {
      const qty = Math.max(1, parseInt(line.quantity || line.qty || 1, 10));
      let dbItem = null;
      if (line.itemId || line.id) {
        dbItem = await get('SELECT * FROM pharmacy_items WHERE id = ? AND hospital_id = ?', [line.itemId || line.id, hospitalId]);
      }
      if (!dbItem && line.name) {
        dbItem = await get('SELECT * FROM pharmacy_items WHERE LOWER(name) = LOWER(?) AND hospital_id = ? LIMIT 1', [String(line.name).trim(), hospitalId]);
      }

      const unitPrice = dbItem ? Number(dbItem.sale_price || dbItem.mrp || 0) : Number(line.unitPrice || line.price || 0);
      const gstRate = dbItem ? Number(dbItem.gst_percent || 0) : Number(line.gstPercent || 0);
      const lineTotal = unitPrice * qty;
      const lineGst = Math.round((lineTotal * gstRate) / 100 * 100) / 100;

      subtotal += lineTotal;
      gstAmount += lineGst;

      if (dbItem) {
        const nextQty = Math.max(0, Number(dbItem.stock_qty || 0) - qty);
        await run('UPDATE pharmacy_items SET stock_qty = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nextQty, dbItem.id]);
      }

      finalizedItems.push({
        itemId: dbItem?.id || null,
        name: dbItem?.name || line.name || 'Medicine',
        batch_no: dbItem?.batch_no || line.batch_no || '',
        expiry_date: dbItem?.expiry_date || '',
        quantity: qty,
        unit_price: unitPrice,
        gst_percent: gstRate,
        total: lineTotal
      });
    }

    const discount = Math.max(0, Number(discountAmount || 0));
    const totalAmount = Math.max(0, Math.round((subtotal + gstAmount - discount) * 100) / 100);
    const saleId = 'psale_' + Date.now();
    const saleNo = 'PHM-' + Math.floor(10000 + Math.random() * 90000);
    const billId = 'bill_' + Date.now();
    const billNo = 'INV-' + Math.floor(10000 + Math.random() * 90000);

    await run(
      `INSERT INTO bills (id, hospital_id, bill_no, patient_id, patient_name, patient_phone, bill_type, total_amount, discount_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json)
       VALUES (?, ?, ?, ?, ?, ?, 'Pharmacy Medicine', ?, ?, ?, 0, 'paid', ?, ?)`,
      [billId, hospitalId, billNo, patientId || null, patientName, patientPhone, totalAmount + discount, discount, totalAmount, paymentMode, JSON.stringify(finalizedItems)]
    );

    if (totalAmount > 0) {
      await run(
        `INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ['pay_' + Date.now(), hospitalId, billId, totalAmount, paymentMode, saleNo, 'Pharmacy POS Settlement']
      );
    }

    await run(
      `INSERT INTO pharmacy_sales (id, hospital_id, sale_no, bill_id, prescription_id, patient_id, patient_name, patient_phone, items_json, subtotal, discount_amount, gst_amount, total_amount, payment_mode, sold_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [saleId, hospitalId, saleNo, billId, prescriptionId || null, patientId || null, patientName, patientPhone, JSON.stringify(finalizedItems), subtotal, discount, gstAmount, totalAmount, paymentMode, soldBy]
    );

    syncMemoryCache();
    scheduleSavePersistentBackup();
    GoogleSheetsService.syncBill({
      id: billId,
      bill_no: billNo,
      patient_name: patientName,
      patient_phone: patientPhone,
      bill_type: 'Pharmacy Medicine',
      total_amount: totalAmount,
      discount_amount: discount,
      paid_amount: totalAmount,
      balance_amount: 0,
      payment_status: 'paid',
      payment_mode: paymentMode
    }).catch(() => {});

    const created = await get('SELECT * FROM pharmacy_sales WHERE id = ?', [saleId]);
    return {
      ...created,
      bill_no: billNo,
      items: finalizedItems
    };
  }

  async createSaleFromPrescription(hospitalId, rxId, { paymentMode = 'Cash', discountAmount = 0, soldBy = 'Pharmacy Desk' } = {}) {
    const rx = await PrescriptionService.getById(hospitalId, rxId);
    if (!rx) throw new Error('Prescription not found');
    const stockItems = await this.listItems(hospitalId);

    const matchedLines = [];
    const unmatchedMedicines = [];

    for (const med of rx.medicines || []) {
      const medKey = String(med.name || '').toLowerCase();
      const match = stockItems.find(
        (s) => s.stock_qty > 0 && (s.name.toLowerCase().includes(medKey) || medKey.includes(s.name.toLowerCase()) || (s.generic_name && medKey.includes(s.generic_name.toLowerCase())))
      );
      if (match) {
        const estQty = Math.max(1, parseInt(med.durationDays || 5, 10));
        matchedLines.push({
          itemId: match.id,
          name: match.name,
          quantity: Math.min(estQty, match.stock_qty)
        });
      } else {
        unmatchedMedicines.push(med.name);
      }
    }

    if (matchedLines.length === 0) {
      throw new Error('None of the prescribed medicines are currently in stock in Pharmacy inventory');
    }

    const sale = await this.createSale(hospitalId, {
      prescriptionId: rx.id,
      patientId: rx.patient_id,
      patientName: rx.patient_name,
      patientPhone: rx.patient_phone,
      items: matchedLines,
      discountAmount,
      paymentMode,
      soldBy
    });

    return {
      sale,
      unmatchedMedicines
    };
  }
}

module.exports = new PharmacyService();
