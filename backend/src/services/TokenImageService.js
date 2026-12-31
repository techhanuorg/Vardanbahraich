const { Resvg } = require('@resvg/resvg-js');
const QRCode = require('qrcode');
const path = require('path');

let BUNDLED_FONT_FILES = [];
try {
  BUNDLED_FONT_FILES = [
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'),
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'),
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf'),
    require.resolve('dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf')
  ];
} catch (e) {
  BUNDLED_FONT_FILES = [
    path.resolve(__dirname, '../../node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf'),
    path.resolve(__dirname, '../../node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf')
  ];
}

function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toTitleCase(name = '') {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
    .join(' ');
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

function formatReadableDate(dateStr = '') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) {
    return dateStr || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[(m - 1 + 12) % 12]} ${y}`;
}

function formatPhonePretty(phone = '') {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return 'Walk-in Patient';
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function truncateText(str = '', maxLen = 28) {
  const s = String(str || '').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(1, maxLen - 3)).trim() + '...';
}

class TokenImageService {
  /**
   * Generate a crisp, branded Vardan Hospital OPD Token Pass PNG buffer
   * using bundled DejaVu TTF fonts + @resvg/resvg-js (100% OS-font independent on Linux/Render).
   */
  async generateTokenSlipPng({
    tokenNumber,
    appointmentCode = '',
    patientName = 'Valued Patient',
    relation = 'Self',
    age = null,
    gender = '',
    phone = '',
    doctorName = 'Consultant Doctor',
    department = 'General Medicine',
    appointmentDate = '',
    appointmentTime = ''
  } = {}) {
    const numericToken = String(tokenNumber ?? '1').replace(/^[^\d]*/, '') || '1';
    const cleanPatient = toTitleCase(patientName || 'Valued Patient');
    const hasRelation = relation && String(relation).trim().toLowerCase() !== 'self';
    const displayPatient = hasRelation
      ? `${cleanPatient} (${toTitleCase(relation)})`
      : cleanPatient;

    const metaBits = [];
    if (age && Number(age) > 0) metaBits.push(`${age} Yrs`);
    if (gender && String(gender).toLowerCase() !== 'unknown') metaBits.push(toTitleCase(gender));
    const ageGenderLine = metaBits.length > 0 ? metaBits.join(' • ') : 'OPD Consultation';

    const displayPhone = formatPhonePretty(phone);
    const displayDoctor = truncateText(doctorName || 'Consultant Doctor', 28);
    const displayDept = truncateText(department || 'General Medicine', 34);
    const rawDate = appointmentDate || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const displayDate = formatReadableDate(rawDate);
    const displayTime = formatTime12h(appointmentTime || '10:00');
    const displayCode = appointmentCode || 'OPD-TOKEN';

    const tokenLabel = `TOKEN #${numericToken}`;
    const tokenFontSize = tokenLabel.length > 9 ? 28 : tokenLabel.length > 8 ? 33 : 38;
    const patientFontSize = displayPatient.length > 24 ? 22 : 26;

    // Build real scannable QR verification SVG embedded natively
    let qrInnerSvg = '';
    try {
      const qrPayload = `VARDAN HOSPITAL BAHRAICH|${tokenLabel}|REF:${displayCode}|PATIENT:${cleanPatient}|DOCTOR:${doctorName}|DATE:${rawDate}|TIME:${displayTime}`;
      const rawQrSvg = await QRCode.toString(qrPayload, {
        type: 'svg',
        margin: 1,
        width: 102,
        color: { dark: '#0f172a', light: '#ffffff' }
      });
      const vbMatch = rawQrSvg.match(/viewBox="([^"]+)"/i);
      const innerMatch = rawQrSvg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
      if (innerMatch) {
        const vb = vbMatch ? vbMatch[1] : '0 0 41 41';
        qrInnerSvg = `<svg x="633" y="294" width="96" height="96" viewBox="${escapeXml(vb)}">${innerMatch[1]}</svg>`;
      }
    } catch (qrErr) {
      qrInnerSvg = '';
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <defs>
    <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#092c4c"/>
      <stop offset="65%" stop-color="#0f4c81"/>
      <stop offset="100%" stop-color="#115e73"/>
    </linearGradient>
    <linearGradient id="tokenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ecfdf5"/>
      <stop offset="100%" stop-color="#d1fae5"/>
    </linearGradient>
  </defs>

  <!-- Outer Canvas Background -->
  <rect width="800" height="520" fill="#e8eef5"/>

  <!-- Card Drop Frame -->
  <rect x="22" y="20" width="756" height="480" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>

  <!-- Top Branded Header Banner -->
  <path d="M 22 38 Q 22 20 40 20 L 760 20 Q 778 20 778 38 L 778 118 L 22 118 Z" fill="url(#headerGrad)"/>
  <rect x="22" y="114" width="756" height="4" fill="#14b8a6"/>

  <!-- Brand Emblem (Medical Cross inside Shield) -->
  <rect x="44" y="39" width="54" height="54" rx="12" fill="#ffffff"/>
  <rect x="65" y="49" width="12" height="34" rx="3" fill="#0f4c81"/>
  <rect x="54" y="60" width="34" height="12" rx="3" fill="#0f4c81"/>

  <!-- Hospital Name & Address -->
  <text x="114" y="65" font-family="DejaVu Sans" font-size="25" font-weight="bold" fill="#ffffff">VARDAN HOSPITAL</text>
  <rect x="394" y="44" width="142" height="24" rx="12" fill="#14b8a6"/>
  <text x="465" y="60" text-anchor="middle" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#ffffff">BAHRAICH • 24x7</text>
  <text x="114" y="92" font-family="DejaVu Sans" font-size="12" fill="#dbeafe">RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich • +91 83181 41915</text>

  <!-- Verified Confirmed Pill Top Right -->
  <rect x="610" y="41" width="146" height="28" rx="14" fill="#065f46" stroke="#34d399" stroke-width="1.2"/>
  <circle cx="627" cy="55" r="4.5" fill="#34d399"/>
  <text x="690" y="59" text-anchor="middle" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#ecfdf5">CONFIRMED OPD</text>

  <!-- Patient Info Block (Left Side) -->
  <text x="48" y="150" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#64748b">PATIENT NAME</text>
  <text x="48" y="182" font-family="DejaVu Sans" font-size="${patientFontSize}" font-weight="bold" fill="#0f172a">${escapeXml(truncateText(displayPatient, 28))}</text>

  <!-- Patient Details Pills Row -->
  <rect x="48" y="198" width="160" height="26" rx="6" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1"/>
  <text x="128" y="215" text-anchor="middle" font-family="DejaVu Sans" font-size="11.5" font-weight="bold" fill="#334155">${escapeXml(ageGenderLine)}</text>

  <rect x="218" y="198" width="142" height="26" rx="6" fill="#eff6ff" stroke="#bfdbfe" stroke-width="1"/>
  <text x="289" y="215" text-anchor="middle" font-family="DejaVu Sans Mono" font-size="11.5" font-weight="bold" fill="#0f4c81">REF: ${escapeXml(displayCode)}</text>

  <text x="48" y="248" font-family="DejaVu Sans" font-size="13.5" font-weight="bold" fill="#334155">WhatsApp / Mobile: ${escapeXml(displayPhone)}</text>

  <!-- Highlighted Token Number Card (Right Side) -->
  <rect x="484" y="136" width="268" height="122" rx="14" fill="url(#tokenGrad)" stroke="#059669" stroke-width="2.5"/>
  <path d="M 484 150 Q 484 136 498 136 L 738 136 Q 752 136 752 150 L 752 164 L 484 164 Z" fill="#059669"/>
  <text x="618" y="154" text-anchor="middle" font-family="DejaVu Sans" font-size="11.5" font-weight="bold" fill="#ffffff">OPD APPOINTMENT TOKEN</text>
  <text x="618" y="218" text-anchor="middle" font-family="DejaVu Sans" font-size="${tokenFontSize}" font-weight="bold" fill="#064e3b">${escapeXml(tokenLabel)}</text>
  <text x="618" y="244" text-anchor="middle" font-family="DejaVu Sans" font-size="10.5" font-weight="bold" fill="#047857">IST VERIFIED QUEUE PASS</text>

  <!-- Ticket Perforation Divider + Side Notches -->
  <line x1="46" y1="274" x2="754" y2="274" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="7,6"/>
  <circle cx="22" cy="274" r="10" fill="#e8eef5"/>
  <circle cx="778" cy="274" r="10" fill="#e8eef5"/>

  <!-- Lower Section Box 1: Doctor & Department -->
  <rect x="48" y="290" width="322" height="132" rx="12" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
  <text x="66" y="314" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#64748b">CONSULTING DOCTOR</text>
  <text x="66" y="344" font-family="DejaVu Sans" font-size="20" font-weight="bold" fill="#0b3b66">${escapeXml(displayDoctor)}</text>
  <text x="66" y="368" font-family="DejaVu Sans" font-size="13" fill="#475569">${escapeXml(displayDept)}</text>
  <rect x="66" y="384" width="218" height="24" rx="5" fill="#e0f2fe" stroke="#bae6fd" stroke-width="1"/>
  <text x="175" y="400" text-anchor="middle" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#0369a1">Vardan OPD Desk • Priority Pass</text>

  <!-- Lower Section Box 2: Date & Time -->
  <rect x="384" y="290" width="214" height="132" rx="12" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
  <text x="402" y="314" font-family="DejaVu Sans" font-size="11" font-weight="bold" fill="#64748b">DATE &amp; REPORTING TIME</text>
  <text x="402" y="346" font-family="DejaVu Sans" font-size="19" font-weight="bold" fill="#0f172a">${escapeXml(displayDate)}</text>
  <text x="402" y="378" font-family="DejaVu Sans" font-size="20" font-weight="bold" fill="#059669">${escapeXml(displayTime)}</text>
  <text x="402" y="404" font-family="DejaVu Sans" font-size="11" fill="#64748b">Timezone: Asia/Kolkata (IST)</text>

  <!-- Lower Section Box 3: QR Verification Stamp -->
  <rect x="612" y="290" width="140" height="132" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  ${qrInnerSvg}
  <text x="682" y="410" text-anchor="middle" font-family="DejaVu Sans" font-size="10" font-weight="bold" fill="#475569">SCAN AT RECEPTION</text>

  <!-- Branded Footer Strip -->
  <path d="M 22 440 L 778 440 L 778 482 Q 778 500 760 500 L 40 500 Q 22 500 22 482 Z" fill="#eff6ff"/>
  <line x1="22" y1="440" x2="778" y2="440" stroke="#bfdbfe" stroke-width="1.5"/>
  <text x="400" y="475" text-anchor="middle" font-family="DejaVu Sans" font-size="13.5" font-weight="bold" fill="#1e3a8a">Kripya samay se 15 minute pehle hospital pahunchein  •  24x7 Emergency Available</text>
</svg>`;

    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 800 },
      font: {
        fontFiles: BUNDLED_FONT_FILES,
        loadSystemFonts: false,
        defaultFontFamily: 'DejaVu Sans'
      }
    });
    return resvg.render().asPng();
  }
}

module.exports = new TokenImageService();
