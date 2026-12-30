const sharp = require('sharp');

function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatTime12h(timeStr = '10:00') {
  const parts = String(timeStr || '10:00').split(':');
  const hour24 = parseInt(parts[0], 10);
  const mins = (parts[1] || '00').padStart(2, '0');
  if (Number.isNaN(hour24)) return String(timeStr || '');
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${mins} ${period}`;
}

function maskOrFormatPhone(phone = '') {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return 'N/A';
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return `+${digits}`;
}

class TokenImageService {
  /**
   * Generate a clean high-contrast PNG Token Slip buffer for WhatsApp delivery
   */
  async generateTokenSlipPng({
    tokenNumber,
    appointmentCode = '',
    patientName = 'Valued Patient',
    relation = 'Self',
    phone = '',
    doctorName = 'Consultant Doctor',
    department = 'General Medicine',
    appointmentDate = '',
    appointmentTime = ''
  } = {}) {
    const numericToken = String(tokenNumber ?? '1').replace(/^[^\d]*/, '') || '1';
    const relationSuffix =
      relation && String(relation).toLowerCase() !== 'self'
        ? ` (${String(relation).trim()})`
        : '';
    const displayPatient = `${patientName || 'Valued Patient'}${relationSuffix}`;
    const displayPhone = maskOrFormatPhone(phone);
    const displayDoctor = doctorName || 'Consultant Doctor';
    const displayDept = department || 'General Medicine';
    const displayDate = appointmentDate || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const displayTime = formatTime12h(appointmentTime || '10:00');
    const displayCode = appointmentCode || 'OPD-TOKEN';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="480" viewBox="0 0 800 480">
  <defs>
    <rect id="cardBg" width="800" height="480" rx="18" fill="#ffffff"/>
  </defs>
  <rect width="800" height="480" fill="#f1f5f9"/>
  <rect x="20" y="20" width="760" height="440" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>

  <!-- Top Hospital Header Band -->
  <path d="M 20 36 Q 20 20 36 20 L 764 20 Q 780 20 780 36 L 780 112 L 20 112 Z" fill="#0f4c81"/>
  <text x="52" y="62" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="bold" fill="#ffffff">VARDAN HOSPITAL, BAHRAICH</text>
  <text x="52" y="90" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#dbeafe">RTO Office Road, Nazir Pura, Bahraich • Helpline: +91 83181 41915</text>

  <!-- Official Token Slip Label -->
  <rect x="52" y="136" width="230" height="32" rx="6" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="1"/>
  <text x="68" y="157" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="bold" fill="#0369a1">CONFIRMED OPD TOKEN SLIP</text>

  <!-- Huge Highlighted Token Badge -->
  <rect x="500" y="132" width="248" height="114" rx="14" fill="#ecfdf5" stroke="#059669" stroke-width="3"/>
  <text x="624" y="164" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="bold" fill="#047857">APPOINTMENT TOKEN</text>
  <text x="624" y="224" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" font-weight="bold" fill="#065f46">TOKEN #${escapeXml(numericToken)}</text>

  <!-- Patient Section -->
  <text x="52" y="198" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="bold" fill="#64748b">PATIENT NAME</text>
  <text x="52" y="226" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="bold" fill="#0f172a">${escapeXml(displayPatient.slice(0, 32))}</text>
  <text x="52" y="254" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="bold" fill="#334155">Phone: ${escapeXml(displayPhone)}   •   Ref: ${escapeXml(displayCode)}</text>

  <!-- Divider Line -->
  <line x1="52" y1="278" x2="748" y2="278" stroke="#e2e8f0" stroke-width="2" stroke-dasharray="6,5"/>

  <!-- Doctor & Date Grid -->
  <text x="52" y="310" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="bold" fill="#64748b">CONSULTING DOCTOR</text>
  <text x="52" y="338" font-family="DejaVu Sans, Arial, sans-serif" font-size="21" font-weight="bold" fill="#0f4c81">${escapeXml(displayDoctor.slice(0, 34))}</text>
  <text x="52" y="364" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#475569">${escapeXml(displayDept.slice(0, 44))}</text>

  <rect x="480" y="294" width="268" height="84" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="500" y="319" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="bold" fill="#64748b">DATE (IST) &amp; TIME SLOT</text>
  <text x="500" y="348" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="bold" fill="#0f172a">${escapeXml(displayDate)} (IST)</text>
  <text x="500" y="370" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="bold" fill="#0f766e">Slot: ${escapeXml(displayTime)}</text>

  <!-- Footer Instruction Band -->
  <path d="M 20 404 L 780 404 L 780 444 Q 780 460 764 460 L 36 460 Q 20 460 20 444 Z" fill="#eff6ff"/>
  <line x1="20" y1="404" x2="780" y2="404" stroke="#bfdbfe" stroke-width="1.5"/>
  <text x="400" y="438" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="bold" fill="#1e3a8a">Kripya samay se 15 minute pehle hospital pahunchein.</text>
</svg>`;

    return await sharp(Buffer.from(svg)).png().toBuffer();
  }
}

module.exports = new TokenImageService();
