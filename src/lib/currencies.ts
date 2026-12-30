export interface CurrencyInfo {
  code: string;
  name: string;
  decimals: number;
  /** Approximate default units of this currency per 1 USD. Users can edit or refresh these in Settings. */
  perUsd: number;
}

// [code, name, ISO-4217 minor-unit decimals, approximate units per USD]
const RAW: [string, string, number, number][] = [
  ['USD', 'US Dollar', 2, 1],
  ['EUR', 'Euro', 2, 0.86],
  ['GBP', 'British Pound', 2, 0.75],
  ['KWD', 'Kuwaiti Dinar', 3, 0.307],
  ['SAR', 'Saudi Riyal', 2, 3.75],
  ['AED', 'UAE Dirham', 2, 3.6725],
  ['BHD', 'Bahraini Dinar', 3, 0.376],
  ['OMR', 'Omani Rial', 3, 0.3845],
  ['QAR', 'Qatari Riyal', 2, 3.64],
  ['JOD', 'Jordanian Dinar', 3, 0.709],
  ['EGP', 'Egyptian Pound', 2, 48],
  ['IQD', 'Iraqi Dinar', 3, 1310],
  ['LBP', 'Lebanese Pound', 2, 89500],
  ['ILS', 'Israeli Shekel', 2, 3.3],
  ['TRY', 'Turkish Lira', 2, 42],
  ['INR', 'Indian Rupee', 2, 88],
  ['PKR', 'Pakistani Rupee', 2, 280],
  ['BDT', 'Bangladeshi Taka', 2, 122],
  ['LKR', 'Sri Lankan Rupee', 2, 300],
  ['NPR', 'Nepalese Rupee', 2, 140],
  ['PHP', 'Philippine Peso', 2, 58],
  ['IDR', 'Indonesian Rupiah', 2, 16500],
  ['MYR', 'Malaysian Ringgit', 2, 4.2],
  ['SGD', 'Singapore Dollar', 2, 1.3],
  ['THB', 'Thai Baht', 2, 33],
  ['VND', 'Vietnamese Dong', 0, 26000],
  ['CNY', 'Chinese Yuan', 2, 7.1],
  ['JPY', 'Japanese Yen', 0, 150],
  ['KRW', 'South Korean Won', 0, 1400],
  ['HKD', 'Hong Kong Dollar', 2, 7.8],
  ['TWD', 'New Taiwan Dollar', 2, 31],
  ['AUD', 'Australian Dollar', 2, 1.5],
  ['NZD', 'New Zealand Dollar', 2, 1.7],
  ['CAD', 'Canadian Dollar', 2, 1.38],
  ['CHF', 'Swiss Franc', 2, 0.8],
  ['SEK', 'Swedish Krona', 2, 9.5],
  ['NOK', 'Norwegian Krone', 2, 10],
  ['DKK', 'Danish Krone', 2, 6.4],
  ['PLN', 'Polish Zloty', 2, 3.65],
  ['CZK', 'Czech Koruna', 2, 21],
  ['HUF', 'Hungarian Forint', 2, 335],
  ['RON', 'Romanian Leu', 2, 4.4],
  ['RUB', 'Russian Ruble', 2, 80],
  ['UAH', 'Ukrainian Hryvnia', 2, 41],
  ['ZAR', 'South African Rand', 2, 17.5],
  ['NGN', 'Nigerian Naira', 2, 1500],
  ['KES', 'Kenyan Shilling', 2, 129],
  ['MAD', 'Moroccan Dirham', 2, 9.2],
  ['TND', 'Tunisian Dinar', 3, 2.9],
  ['BRL', 'Brazilian Real', 2, 5.4],
  ['MXN', 'Mexican Peso', 2, 18.5],
  ['ARS', 'Argentine Peso', 2, 1000],
  ['CLP', 'Chilean Peso', 0, 950],
  ['COP', 'Colombian Peso', 2, 4000],
];

export const CURRENCIES: CurrencyInfo[] = RAW.map(([code, name, decimals, perUsd]) => ({ code, name, decimals, perUsd }));
export const CURRENCY_MAP: Record<string, CurrencyInfo> = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));
export const isSupportedCurrency = (code: string) => code in CURRENCY_MAP;
