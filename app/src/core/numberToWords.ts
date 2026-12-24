const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen',
  'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
];

function chunkUnderThousand(n: number): string {
  if (n <= 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` and ${chunkUnderThousand(n % 100)}` : ''}`;
}

function indianIntToWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crores = Math.floor(n / 10000000);
  const lakhs = Math.floor((n % 10000000) / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const rem = n % 1000;

  if (crores > 0) parts.push(`${indianIntToWords(crores)} Crore`);
  if (lakhs > 0) parts.push(`${chunkUnderThousand(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${chunkUnderThousand(thousands)} Thousand`);
  if (rem > 0) parts.push(chunkUnderThousand(rem));
  return parts.join(' ');
}

export function amountToWords(amount: number, currencyCode = 'INR'): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const [wholeStr, decStr] = safe.toFixed(2).split('.');
  const whole = parseInt(wholeStr, 10) || 0;
  const sub = parseInt(decStr, 10) || 0;

  const majorName = currencyCode === 'USD' ? 'Dollars' : 'Rupees';
  const minorName = currencyCode === 'USD' ? 'Cents' : 'Paise';

  let out = `${indianIntToWords(whole)} ${majorName}`;
  if (sub > 0) {
    out += ` and ${indianIntToWords(sub)} ${minorName}`;
  }
  return `${out} Only`;
}

export function formatMoney(amount: number, symbol = '₹'): string {
  const n = Number(amount) || 0;
  return `${symbol}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
