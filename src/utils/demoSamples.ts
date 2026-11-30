/**
 * Generates realistic synthetic camera photos of documents on angled wooden/dark desks
 * with uneven lighting/shadows so users can immediately test:
 * 1) Automatic 4-corner perspective detection & homography crop
 * 2) Shadow-removal Magic Color & Adaptive B&W filters
 * 3) Real Tesseract.js Image-to-Text OCR + Smart Entity extraction
 */

export function generateDemoInvoicePhoto(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1300;
  const ctx = canvas.getContext('2d')!;

  // Dark wooden desk background
  const deskGrad = ctx.createLinearGradient(0, 0, 1000, 1300);
  deskGrad.addColorStop(0, '#1e1b18');
  deskGrad.addColorStop(0.5, '#2b2520');
  deskGrad.addColorStop(1, '#171412');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, 1000, 1300);

  // Subtle wood grain lines
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 2;
  for (let y = 20; y < 1300; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(320, y + 12, 680, y - 10, 1000, y + 6);
    ctx.stroke();
  }

  // Draw slightly tilted paper sheet so auto-crop & perspective warp show off their magic
  ctx.save();
  ctx.translate(500, 650);
  ctx.rotate(-0.035);

  // Drop shadow
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 35;
  ctx.shadowOffsetX = 12;
  ctx.shadowOffsetY = 18;

  // Warm slightly shadowed paper surface
  const paperGrad = ctx.createLinearGradient(-370, -510, 370, 510);
  paperGrad.addColorStop(0, '#f7f6f2');
  paperGrad.addColorStop(0.6, '#eceae2');
  paperGrad.addColorStop(1, '#d8d4c8'); // realistic phone shadow in bottom right
  ctx.fillStyle = paperGrad;
  ctx.fillRect(-370, -510, 740, 1020);

  ctx.shadowColor = 'transparent';

  // Brand Header
  ctx.fillStyle = '#312e81';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('APEX CLOUD STUDIO', -310, -425);

  ctx.fillStyle = '#4f46e5';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('INVOICE #INV-2026-084', 65, -425);

  ctx.fillStyle = '#374151';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('Date: Nov 30, 2026', -310, -380);
  ctx.fillText('Billing Email: billing@apexcloud.io', -310, -352);
  ctx.fillText('Support Phone: +1 (415) 890-4321', -310, -324);
  ctx.fillText('Website: https://www.apexcloud.io', -310, -296);

  // Divider
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-310, -265);
  ctx.lineTo(310, -265);
  ctx.stroke();

  // Bill To
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('BILL TO: Horizon Ventures Ltd.', -310, -225);
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = '#374151';
  ctx.fillText('142 Victoria Island Blvd, Lagos, NG', -310, -195);

  // Table Header
  ctx.fillStyle = '#e0e7ff';
  ctx.fillRect(-310, -155, 620, 42);
  ctx.fillStyle = '#1e1b4b';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('SERVICE DESCRIPTION', -295, -128);
  ctx.fillText('AMOUNT', 195, -128);

  // Line items
  const items = [
    ['AI Document Scanner Architecture', '$1,250.00'],
    ['Mobile PWA Offline OCR Engine', '$850.00'],
    ['Zero-Server Security Audit', '$400.00'],
  ];

  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = '#1f2937';
  items.forEach(([desc, amt], idx) => {
    const y = -75 + idx * 52;
    ctx.fillText(desc, -295, y);
    ctx.fillText(amt, 195, y);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-310, y + 18);
    ctx.lineTo(310, y + 18);
    ctx.stroke();
  });

  // Total Box
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('TOTAL DUE:', 35, 135);
  ctx.fillStyle = '#047857';
  ctx.fillText('$2,500.00', 190, 135);

  // Stamp
  ctx.save();
  ctx.translate(-170, 230);
  ctx.rotate(-0.14);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.strokeRect(-110, -34, 220, 68);
  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('PAID IN FULL', -92, 10);
  ctx.restore();

  // Footer note
  ctx.fillStyle = '#374151';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('Thank you for choosing 100% private on-device AI tools.', -310, 380);
  ctx.fillText('Payment received via Instant Transfer. Ref: TX-994812.', -310, 412);

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.92);
}

export function generateDemoResearchNotePhoto(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;

  // Dark slate surface
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1000, 1280);

  ctx.save();
  ctx.translate(500, 640);
  ctx.rotate(0.025);

  const paperGrad = ctx.createLinearGradient(-380, -500, 380, 500);
  paperGrad.addColorStop(0, '#fafaf9');
  paperGrad.addColorStop(1, '#dedbd2');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(-380, -500, 760, 1000);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('EXECUTIVE BRIEF: EDGE AI IN 2026', -320, -410);

  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('Published: Nov 30, 2026  |  Author: Dr. Amara Okafor', -320, -368);

  const paragraphs = [
    'Modern WebAssembly and browser compute engines allow complex',
    'computer vision and optical character recognition to run directly',
    'inside smartphones and laptops without cloud API subscriptions.',
    '',
    'Key Advantages of On-Device Document Scanning:',
    '1. Zero recurring server costs ($0.00 monthly budget forever).',
    '2. Complete data privacy for sensitive legal and medical records.',
    '3. Instant offline reliability even with low network connectivity.',
    '',
    'Organizations adopting local PWA scanners reduce SaaS licensing',
    'expenses by $4,800.00 annually per team while keeping 100% control',
    'over customer documents. Contact research@edgevision.org or visit',
    'https://edgevision.org for the complete benchmark report.',
  ];

  ctx.fillStyle = '#1e293b';
  ctx.font = '21px Georgia, serif';
  paragraphs.forEach((line, i) => {
    ctx.fillText(line, -320, -305 + i * 44);
  });

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.92);
}

export function generateDemoReceiptPhoto(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1250;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 900, 1250);

  ctx.save();
  ctx.translate(450, 625);
  ctx.rotate(-0.02);

  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(-290, -500, 580, 1000);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px Courier New, monospace';
  ctx.fillText('FRESH MART GROCERY', -165, -420);

  ctx.font = '19px Courier New, monospace';
  ctx.fillText('24 Admiralty Way, Lekki', -145, -380);
  ctx.fillText('Tel: +234 803 555 0199', -140, -350);
  ctx.fillText('Date: 30/11/2026  14:22', -145, -315);

  ctx.fillText('--------------------------------', -230, -275);

  const rows = [
    ['ROASTED ARABICA COFFEE', '$14.50'],
    ['ORGANIC ALMOND MILK', '$5.25'],
    ['ARTISAN SOURDOUGH LOAF', '$6.75'],
    ['FRESH AVOCADO PACK (4)', '$8.00'],
    ['DARK CHOCOLATE 85%', '$4.50'],
  ];

  rows.forEach(([item, price], idx) => {
    const y = -225 + idx * 54;
    ctx.fillText(item, -230, y);
    ctx.fillText(price, 135, y);
  });

  ctx.fillText('--------------------------------', -230, 55);
  ctx.font = 'bold 23px Courier New, monospace';
  ctx.fillText('SUBTOTAL', -230, 105);
  ctx.fillText('$39.00', 125, 105);
  ctx.fillText('TAX (5%)', -230, 145);
  ctx.fillText('$1.95', 138, 145);
  ctx.fillText('TOTAL PAID', -230, 200);
  ctx.fillText('$40.95', 125, 200);

  ctx.font = '18px Courier New, monospace';
  ctx.fillText('CARD: VISA **** 4821 APPROVED', -210, 275);
  ctx.fillText('Receipt: https://freshmart.shop', -210, 315);
  ctx.fillText('THANK YOU FOR SHOPPING WITH US!', -215, 385);

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.92);
}
