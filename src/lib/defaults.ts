import { Category, CategoryKind, MISSING_CATEGORY_ID } from './types';

type Child = [slug: string, name: string, icon: string];
interface Group {
  slug: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  children: Child[];
}

const GROUPS: Group[] = [
  { slug: 'food', name: 'Food & Drinks', icon: '🍽️', color: '#e8743b', kind: 'expense', children: [
    ['bar', 'Bar, cafe', '☕'], ['groceries', 'Groceries', '🛒'], ['restaurant', 'Restaurant, fast-food', '🍔'],
  ] },
  { slug: 'shopping', name: 'Shopping', icon: '🛍️', color: '#d6478b', kind: 'expense', children: [
    ['clothes', 'Clothes & shoes', '👟'], ['drugstore', 'Drug-store, chemist', '💊'], ['electronics', 'Electronics, accessories', '🔌'],
    ['freetime', 'Free time', '🎲'], ['gifts', 'Gifts, joy', '🎁'], ['beauty', 'Health and beauty', '💄'],
    ['home', 'Home, garden', '🏡'], ['jewels', 'Jewels, accessories', '💍'], ['kids', 'Kids', '🧸'],
    ['pets', 'Pets, animals', '🐾'], ['stationery', 'Stationery, tools', '✏️'],
  ] },
  { slug: 'housing', name: 'Housing', icon: '🏠', color: '#8b6f47', kind: 'expense', children: [
    ['utilities', 'Energy, utilities', '💡'], ['repairs', 'Maintenance, repairs', '🔧'], ['mortgage', 'Mortgage', '🏦'],
    ['propins', 'Property insurance', '🛡️'], ['rent', 'Rent', '🔑'], ['services', 'Services', '🧰'],
  ] },
  { slug: 'transport', name: 'Transportation', icon: '🚌', color: '#3d7fd6', kind: 'expense', children: [
    ['business', 'Business trips', '💼'], ['longdistance', 'Long distance', '✈️'], ['public', 'Public transport', '🚇'], ['taxi', 'Taxi', '🚕'],
  ] },
  { slug: 'vehicle', name: 'Vehicle', icon: '🚗', color: '#4a5fc1', kind: 'expense', children: [
    ['fuel', 'Fuel', '⛽'], ['leasing', 'Leasing', '📄'], ['parking', 'Parking', '🅿️'], ['rentals', 'Rentals', '🚙'],
    ['vehins', 'Vehicle insurance', '🛡️'], ['vehmaint', 'Vehicle maintenance', '🔧'],
  ] },
  { slug: 'life', name: 'Life & Entertainment', icon: '🎭', color: '#9b59d0', kind: 'expense', children: [
    ['fitness', 'Active sport, fitness', '🏋️'], ['alcohol', 'Alcohol, tobacco', '🍷'], ['books', 'Books, audio, subscriptions', '📚'],
    ['charity', 'Charity, gifts', '❤️'], ['events', 'Culture, sport events', '🎟️'], ['education', 'Education, development', '🎓'],
    ['health', 'Health care, doctor', '🩺'], ['hobbies', 'Hobbies', '🎨'], ['holiday', 'Holiday, trips, hotels', '🏖️'],
    ['lifeevents', 'Life events', '🎉'], ['gambling', 'Lottery, gambling', '🎰'], ['tv', 'TV, streaming', '📺'], ['wellness', 'Wellness, beauty', '💆'],
  ] },
  { slug: 'comm', name: 'Communication, PC', icon: '💻', color: '#1f9aa8', kind: 'expense', children: [
    ['internet', 'Internet', '🌐'], ['phone', 'Phone, cell phone', '📱'], ['postal', 'Postal services', '📮'], ['software', 'Software, apps, games', '🎮'],
  ] },
  { slug: 'financial', name: 'Financial expenses', icon: '💳', color: '#6b7a8f', kind: 'expense', children: [
    ['advisory', 'Advisory', '🧮'], ['fees', 'Charges, fees', '🧾'], ['childsupport', 'Child support', '👶'], ['fines', 'Fines', '🚨'],
    ['insurances', 'Insurances', '🛡️'], ['loaninterest', 'Loan, interests', '📉'], ['taxes', 'Taxes', '🏛️'],
  ] },
  { slug: 'invest', name: 'Investments', icon: '📈', color: '#2e9d6a', kind: 'expense', children: [
    ['collections', 'Collections', '🖼️'], ['financialinv', 'Financial investments', '💹'], ['realty', 'Realty', '🏢'],
    ['savings', 'Savings', '🐷'], ['vehicles', 'Vehicles, chattels', '🚜'],
  ] },
  { slug: 'income', name: 'Income', icon: '💰', color: '#27a844', kind: 'income', children: [
    ['checks', 'Checks, coupons', '🎫'], ['childsupport', 'Child support', '👶'], ['grants', 'Dues & grants', '🎓'], ['gifts', 'Gifts', '🎁'],
    ['dividends', 'Interests, dividends', '📈'], ['lending', 'Lending, renting', '🏘️'], ['gambling', 'Lottery, gambling', '🎰'],
    ['refunds', 'Refunds (tax, purchase)', '↩️'], ['rental', 'Rental income', '🏠'], ['sale', 'Sale', '🏷️'], ['wage', 'Wage, invoices', '💼'],
  ] },
  { slug: 'others', name: 'Others', icon: '❓', color: '#8a8f98', kind: 'both', children: [] },
];

export const SAVINGS_CATEGORY_ID = 'cat_invest_savings';

/** Deterministic ids make seeding idempotent: re-running never duplicates categories. */
export function defaultCategories(): Category[] {
  const out: Category[] = [];
  let order = 0;
  for (const g of GROUPS) {
    const parentId = `cat_${g.slug}`;
    out.push({ id: parentId, name: g.name, parentId: null, kind: g.kind, color: g.color, icon: g.icon, order: order++ });
    g.children.forEach(([slug, name, icon]) => {
      out.push({ id: `cat_${g.slug}_${slug}`, name, parentId, kind: g.kind, color: g.color, icon, order: order++ });
    });
  }
  out.push({
    id: MISSING_CATEGORY_ID, name: 'Missing category', parentId: 'cat_others', kind: 'both',
    color: '#8a8f98', icon: '❔', order: order++, system: true,
  });
  return out;
}

export const ACCOUNT_TYPES: { value: import('./types').AccountType; label: string; icon: string }[] = [
  { value: 'general', label: 'General', icon: '👛' },
  { value: 'cash', label: 'Cash', icon: '💵' },
  { value: 'current', label: 'Current account', icon: '🏦' },
  { value: 'credit', label: 'Credit card', icon: '💳' },
  { value: 'savings', label: 'Savings account', icon: '🐷' },
  { value: 'bonus', label: 'Bonus account', icon: '🎁' },
  { value: 'insurance', label: 'Insurance', icon: '🛡️' },
  { value: 'investment', label: 'Investment', icon: '📈' },
  { value: 'loan', label: 'Loan', icon: '📉' },
  { value: 'mortgage', label: 'Mortgage', icon: '🏠' },
  { value: 'overdraft', label: 'Account with overdraft', icon: '⚠️' },
  { value: 'other', label: 'Other', icon: '📦' },
];

export const PAYMENT_TYPES: { value: import('./types').PaymentType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'transfer', label: 'Bank transfer' },
  { value: 'voucher', label: 'Voucher' },
  { value: 'mobile', label: 'Mobile payment' },
  { value: 'web', label: 'Web payment' },
  { value: 'other', label: 'Other' },
];

export const PALETTE = [
  '#e8743b', '#d6478b', '#9b59d0', '#4a5fc1', '#3d7fd6', '#1f9aa8', '#2e9d6a', '#27a844',
  '#8bb33a', '#e0a82e', '#c0392b', '#8b6f47', '#6b7a8f', '#34495e', '#e84393', '#00b894',
];

export const EMOJIS = [
  '💵', '💳', '🏦', '👛', '🐷', '📈', '📉', '🎁', '🛡️', '🏠', '🚗', '✈️', '🎓', '💼', '🛒', '🍔',
  '☕', '🍷', '🎮', '📱', '💻', '🎬', '🎵', '🏋️', '💊', '🩺', '👶', '🐾', '🧾', '🔧', '💡', '🌐',
  '🏖️', '🎉', '💍', '👟', '📚', '🎯', '🏆', '🚀', '⭐', '❤️', '🔑', '🧸', '🌱', '⛽', '🚌', '🚕',
];
