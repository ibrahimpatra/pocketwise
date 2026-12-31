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
  { slug: 'food', name: 'Food & Drinks', icon: 'utensils', color: '#e8743b', kind: 'expense', children: [
    ['bar', 'Bar, cafe', 'coffee'], ['groceries', 'Groceries', 'shopping-cart'], ['restaurant', 'Restaurant, fast-food', 'pizza'],
  ] },
  { slug: 'shopping', name: 'Shopping', icon: 'shopping-bag', color: '#d6478b', kind: 'expense', children: [
    ['clothes', 'Clothes & shoes', 'shirt'], ['drugstore', 'Drug-store, chemist', 'pill'], ['electronics', 'Electronics, accessories', 'plug'],
    ['freetime', 'Free time', 'dices'], ['gifts', 'Gifts, joy', 'gift'], ['beauty', 'Health and beauty', 'sparkles'],
    ['home', 'Home, garden', 'house'], ['jewels', 'Jewels, accessories', 'gem'], ['kids', 'Kids', 'baby'],
    ['pets', 'Pets, animals', 'paw-print'], ['stationery', 'Stationery, tools', 'pencil'],
  ] },
  { slug: 'housing', name: 'Housing', icon: 'house', color: '#8b6f47', kind: 'expense', children: [
    ['utilities', 'Energy, utilities', 'zap'], ['repairs', 'Maintenance, repairs', 'wrench'], ['mortgage', 'Mortgage', 'landmark'],
    ['propins', 'Property insurance', 'shield'], ['rent', 'Rent', 'key'], ['services', 'Services', 'hammer'],
  ] },
  { slug: 'transport', name: 'Transportation', icon: 'bus', color: '#3d7fd6', kind: 'expense', children: [
    ['business', 'Business trips', 'briefcase'], ['longdistance', 'Long distance', 'plane'], ['public', 'Public transport', 'train-front'], ['taxi', 'Taxi', 'car'],
  ] },
  { slug: 'vehicle', name: 'Vehicle', icon: 'car', color: '#4a5fc1', kind: 'expense', children: [
    ['fuel', 'Fuel', 'fuel'], ['leasing', 'Leasing', 'receipt'], ['parking', 'Parking', 'circle-parking'], ['rentals', 'Rentals', 'car'],
    ['vehins', 'Vehicle insurance', 'shield'], ['vehmaint', 'Vehicle maintenance', 'wrench'],
  ] },
  { slug: 'life', name: 'Life & Entertainment', icon: 'party-popper', color: '#9b59d0', kind: 'expense', children: [
    ['fitness', 'Active sport, fitness', 'dumbbell'], ['alcohol', 'Alcohol, tobacco', 'wine'], ['books', 'Books, audio, subscriptions', 'book'],
    ['charity', 'Charity, gifts', 'heart'], ['events', 'Culture, sport events', 'ticket'], ['education', 'Education, development', 'graduation-cap'],
    ['health', 'Health care, doctor', 'stethoscope'], ['hobbies', 'Hobbies', 'palette'], ['holiday', 'Holiday, trips, hotels', 'tree-palm'],
    ['lifeevents', 'Life events', 'party-popper'], ['gambling', 'Lottery, gambling', 'dices'], ['tv', 'TV, streaming', 'tv'], ['wellness', 'Wellness, beauty', 'sparkles'],
  ] },
  { slug: 'comm', name: 'Communication, PC', icon: 'laptop', color: '#1f9aa8', kind: 'expense', children: [
    ['internet', 'Internet', 'wifi'], ['phone', 'Phone, cell phone', 'smartphone'], ['postal', 'Postal services', 'mail'], ['software', 'Software, apps, games', 'gamepad'],
  ] },
  { slug: 'financial', name: 'Financial expenses', icon: 'credit-card', color: '#6b7a8f', kind: 'expense', children: [
    ['advisory', 'Advisory', 'calculator'], ['fees', 'Charges, fees', 'receipt'], ['childsupport', 'Child support', 'baby'], ['fines', 'Fines', 'siren'],
    ['insurances', 'Insurances', 'shield'], ['loaninterest', 'Loan, interests', 'trending-down'], ['taxes', 'Taxes', 'landmark'],
  ] },
  { slug: 'invest', name: 'Investments', icon: 'trending-up', color: '#2e9d6a', kind: 'expense', children: [
    ['collections', 'Collections', 'palette'], ['financialinv', 'Financial investments', 'trending-up'], ['realty', 'Realty', 'building'],
    ['savings', 'Savings', 'piggy-bank'], ['vehicles', 'Vehicles, chattels', 'truck'],
  ] },
  { slug: 'income', name: 'Income', icon: 'coins', color: '#27a844', kind: 'income', children: [
    ['checks', 'Checks, coupons', 'ticket'], ['childsupport', 'Child support', 'baby'], ['grants', 'Dues & grants', 'graduation-cap'], ['gifts', 'Gifts', 'gift'],
    ['dividends', 'Interests, dividends', 'trending-up'], ['lending', 'Lending, renting', 'house'], ['gambling', 'Lottery, gambling', 'dices'],
    ['refunds', 'Refunds (tax, purchase)', 'archive'], ['rental', 'Rental income', 'house'], ['sale', 'Sale', 'tag'], ['wage', 'Wage, invoices', 'briefcase'],
  ] },
  { slug: 'others', name: 'Others', icon: 'help', color: '#8a8f98', kind: 'both', children: [] },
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
    color: '#8a8f98', icon: 'help', order: order++, system: true,
  });
  return out;
}

export const ACCOUNT_TYPES: { value: import('./types').AccountType; label: string; icon: string }[] = [
  { value: 'general', label: 'General', icon: 'wallet' },
  { value: 'cash', label: 'Cash', icon: 'banknote' },
  { value: 'current', label: 'Current account', icon: 'landmark' },
  { value: 'credit', label: 'Credit card', icon: 'credit-card' },
  { value: 'savings', label: 'Savings account', icon: 'piggy-bank' },
  { value: 'bonus', label: 'Bonus account', icon: 'gift' },
  { value: 'insurance', label: 'Insurance', icon: 'shield' },
  { value: 'investment', label: 'Investment', icon: 'trending-up' },
  { value: 'loan', label: 'Loan', icon: 'trending-down' },
  { value: 'mortgage', label: 'Mortgage', icon: 'house' },
  { value: 'overdraft', label: 'Account with overdraft', icon: 'triangle-alert' },
  { value: 'other', label: 'Other', icon: 'package' },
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

